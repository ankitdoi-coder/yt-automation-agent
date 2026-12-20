package com.examiq.studio.core.contracts

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class ServiceContractBoundaryTest {

    private fun resolveAppMainJavaDir(): File {
        val sysProp = System.getProperty("examiq.appMainJavaDir")
        val candidates = listOfNotNull(
            sysProp?.let { File(it) },
            File("src/main/java"),
            File("app/src/main/java")
        )
        return candidates.firstOrNull { it.isDirectory }
            ?: error("Could not locate app/src/main/java from candidates: $candidates")
    }

    @Test
    fun coreContractsAndModels_haveZeroForbiddenImports() {
        val mainJava = resolveAppMainJavaDir()
        val coreDirs = listOf(
            File(mainJava, "com/examiq/studio/core/contracts"),
            File(mainJava, "com/examiq/studio/core/model")
        )

        val ktFiles = coreDirs.flatMap { dir ->
            dir.walkTopDown().filter { it.isFile && it.extension == "kt" }.toList()
        }
        assertTrue("Expected Kotlin files in core/contracts and core/model", ktFiles.isNotEmpty())

        val forbiddenImport = Regex(
            """^\s*import\s+(com\.examiq\.studio\.(ui|data|network|engine|di)|androidx\.compose|androidx\.room|okhttp3|retrofit2|android\.content\.Context|android\.app\.|android\.webkit\.)"""
        )

        val violations = mutableListOf<String>()
        for (file in ktFiles) {
            file.readLines().forEachIndexed { idx, line ->
                if (forbiddenImport.containsMatchIn(line)) {
                    violations += "${file.name}:${idx + 1}: $line"
                }
            }
        }
        assertTrue("Forbidden boundary imports found:\n${violations.joinToString("\n")}", violations.isEmpty())
    }

    @Test
    fun allServiceContracts_areInterfaces_andExecutionModesMatchSpec() {
        val contractInterfaces = listOf(
            ExecutionModeProvider::class,
            CredentialStore::class,
            AiTextService::class,
            QuizGeneratorService::class,
            TtsService::class,
            ImageGenerationService::class,
            VideoClipService::class,
            SlideRenderer::class,
            AudioMixer::class,
            VideoComposer::class,
            TechnicalQaGate::class,
            MediaExportService::class,
            SocialPublisher::class,
            OAuthSessionManager::class,
            ProjectRepository::class
        )
        for (kClass in contractInterfaces) {
            assertTrue("${kClass.simpleName} must be an interface", kClass.java.isInterface)
        }
        assertNotNull(SecretRedactor::class.objectInstance)
        assertEquals(
            listOf(ExecutionMode.LOCAL_SERVERLESS, ExecutionMode.REMOTE_SERVER),
            ExecutionMode.entries
        )
    }

    @Test
    fun appMainDirectory_containsZeroHardcodedSecrets() {
        val mainDir = resolveAppMainJavaDir().parentFile
        assertTrue("Missing src/main dir", mainDir.isDirectory)

        val secretPatterns = listOf(
            Regex("""sk-[A-Za-z0-9]{16,}"""),
            Regex("""AIza[A-Za-z0-9_-]{20,}"""),
            Regex("""EAA[A-Za-z0-9]{20,}"""),
            Regex("""ft_live_[A-Za-z0-9]{16,}"""),
            Regex("""129618e7-84f8-468a-8b9b-e735751a741e"""),
            Regex("""4590515007900625"""),
            Regex("""1289712677569663"""),
            Regex("""\d{9,}:[A-Za-z0-9_-]{30,}""")
        )

        val scannableExtensions = setOf("kt", "xml", "json", "properties")
        val findings = mutableListOf<String>()

        mainDir.walkTopDown()
            .filter { it.isFile && it.extension.lowercase() in scannableExtensions }
            .forEach { file ->
                val text = file.readText()
                for (pattern in secretPatterns) {
                    val match = pattern.find(text)
                    if (match != null) {
                        findings += "${file.name} matched ${pattern.pattern}"
                    }
                }
            }

        assertTrue("Hardcoded secret pattern(s) found:\n${findings.joinToString("\n")}", findings.isEmpty())
    }

    @Test
    fun secretRedactor_masksSyntheticTokensAndLast4() {
        val syntheticSecrets = listOf(
            "sk-test1234567890",
            "sk-or-v1-test123456",
            "AIzaTestKey1234567890",
            "EAATestToken1234567890",
            "ft_live_TestKey12345678",
            "123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345",
            "mySecretToken123",
            "myOAuthToken123",
            "secret123"
        )
        val input = "Authorization: Bearer mySecretToken123 | OAuth myOAuthToken123 | " +
            "access_token=secret123 | keys: sk-test1234567890, sk-or-v1-test123456, " +
            "AIzaTestKey1234567890, EAATestToken1234567890, ft_live_TestKey12345678, " +
            "https://api.telegram.org/bot123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345/sendMessage"

        val redacted = SecretRedactor.redact(input)
        for (secret in syntheticSecrets) {
            assertFalse("Secret was not redacted: $secret in $redacted", redacted.contains(secret))
        }

        assertEquals("••••1234", SecretRedactor.maskLast4("abcdef1234"))
        assertEquals("••••", SecretRedactor.maskLast4("abcd"))
        assertEquals("", SecretRedactor.maskLast4("   "))
    }
}

package com.examiq.studio.core.contracts

import com.examiq.studio.core.model.CredentialKey
import com.examiq.studio.core.model.ImportFormat
import com.examiq.studio.core.model.ImportReport

interface CredentialStore {
    suspend fun getSecret(key: CredentialKey): String?
    suspend fun setSecret(key: CredentialKey, value: String)
    suspend fun deleteSecret(key: CredentialKey)
    suspend fun getMaskedSummary(): Map<CredentialKey, String>
    suspend fun importFromJsonOrEnv(raw: String, format: ImportFormat = ImportFormat.AUTO_DETECT): ImportReport
    suspend fun clearAll()
}

object SecretRedactor {
    private val patterns: List<Pair<Regex, String>> = listOf(
        Regex("""sk-(?:or-v1-|proj-)?[A-Za-z0-9_-]{8,}""") to "[REDACTED_KEY]",
        Regex("""AIza[A-Za-z0-9_-]{10,}""") to "[REDACTED_GOOGLE_KEY]",
        Regex("""EAA[A-Za-z0-9_-]{10,}""") to "[REDACTED_META_TOKEN]",
        Regex("""ft_live_[A-Za-z0-9_-]{8,}""") to "[REDACTED_FREETTS_KEY]",
        Regex("""hf_[A-Za-z0-9]{10,}""") to "[REDACTED_HF_TOKEN]",
        Regex("""r8_[A-Za-z0-9]{10,}""") to "[REDACTED_REPLICATE_TOKEN]",
        Regex("""ya29\.[A-Za-z0-9._-]+""") to "[REDACTED_OAUTH_ACCESS]",
        Regex("""1//[A-Za-z0-9_-]{16,}""") to "[REDACTED_OAUTH_REFRESH]",
        Regex("""(/bot)?\b\d{8,12}:[A-Za-z0-9_-]{25,}\b""") to "$1[REDACTED_BOT_TOKEN]",
        Regex("""https://hooks\.slack\.com/services/[^\s"']+""") to "https://hooks.slack.com/services/[REDACTED]",
        Regex("""https://discord(?:app)?\.com/api/webhooks/[^\s"']+""") to "https://discord.com/api/webhooks/[REDACTED]",
        Regex("""(?i)\b(Bearer|OAuth)\s+[A-Za-z0-9._~+/=-]{6,}""") to "$1 [REDACTED]",
        Regex("""(?i)(access_token|refresh_token|client_secret|api[_-]?key|xi-api-key|secret|token)=([^\s&"']+)""") to "$1=[REDACTED]",
        Regex("""(?i)"(access_token|refresh_token|client_secret|apiKey|secretKey|pageAccessToken|botToken|api_key)"\s*:\s*"[^"]+"""") to "\"$1\":\"[REDACTED]\""
    )

    fun redact(input: String): String {
        var sanitized = input
        for ((regex, replacement) in patterns) {
            sanitized = regex.replace(sanitized, replacement)
        }
        return sanitized
    }

    fun maskLast4(secret: String?): String {
        if (secret.isNullOrBlank()) return ""
        val trimmed = secret.trim()
        return if (trimmed.length <= 4) "••••" else "••••${trimmed.takeLast(4)}"
    }
}

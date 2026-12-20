[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.IO.Compression.FileSystem

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$auditScript = Join-Path $PSScriptRoot "audit_static_security.ps1"
if (-not (Test-Path -LiteralPath $auditScript -PathType Leaf)) {
    Write-Error "Missing audit script at $auditScript"
    exit 1
}

function Write-Utf8File {
    param([string]$Path, [string]$Content)
    $dir = [System.IO.Path]::GetDirectoryName($Path)
    if (-not [string]::IsNullOrWhiteSpace($dir) -and -not (Test-Path -LiteralPath $dir)) {
        [void][System.IO.Directory]::CreateDirectory($dir)
    }
    [System.IO.File]::WriteAllText($Path, $Content, $utf8NoBom)
}

function New-MinimalDexBytes {
    param(
        [string[]]$Strings,
        [byte[]]$ExtraTailBytes = @()
    )
    $headerSize = 112
    $count = $Strings.Count
    $stringIdsOff = $headerSize
    $dataStart = $stringIdsOff + ($count * 4)

    $dataBuffer = [System.Collections.Generic.List[byte]]::new()
    $offsets = New-Object uint32[] $count

    for ($i = 0; $i -lt $count; $i++) {
        $offsets[$i] = [uint32]($dataStart + $dataBuffer.Count)
        $strBytes = [System.Text.Encoding]::UTF8.GetBytes($Strings[$i])
        $len = $Strings[$i].Length
        # Encode ULEB128 length
        $v = $len
        while ($true) {
            $b = $v -band 0x7F
            $v = $v -shr 7
            if ($v -ne 0) {
                $dataBuffer.Add([byte]($b -bor 0x80))
            } else {
                $dataBuffer.Add([byte]$b)
                break
            }
        }
        foreach ($sb in $strBytes) { $dataBuffer.Add($sb) }
        $dataBuffer.Add([byte]0)
    }

    $totalLen = $dataStart + $dataBuffer.Count + $ExtraTailBytes.Length
    $dex = New-Object byte[] $totalLen

    # "dex\n035\0"
    $magic = [System.Text.Encoding]::ASCII.GetBytes("dex`n035`0")
    [System.Array]::Copy($magic, 0, $dex, 0, 8)
    # file_size at 32
    [System.Array]::Copy([System.BitConverter]::GetBytes([uint32]$totalLen), 0, $dex, 32, 4)
    # header_size at 36
    [System.Array]::Copy([System.BitConverter]::GetBytes([uint32]$headerSize), 0, $dex, 36, 4)
    # endian_tag at 40
    [System.Array]::Copy([System.BitConverter]::GetBytes([uint32]0x12345678), 0, $dex, 40, 4)
    # string_ids_size at 56
    [System.Array]::Copy([System.BitConverter]::GetBytes([uint32]$count), 0, $dex, 56, 4)
    # string_ids_off at 60
    [System.Array]::Copy([System.BitConverter]::GetBytes([uint32]$stringIdsOff), 0, $dex, 60, 4)

    for ($i = 0; $i -lt $count; $i++) {
        [System.Array]::Copy([System.BitConverter]::GetBytes($offsets[$i]), 0, $dex, $stringIdsOff + ($i * 4), 4)
    }

    if ($dataBuffer.Count -gt 0) {
        [System.Array]::Copy($dataBuffer.ToArray(), 0, $dex, $dataStart, $dataBuffer.Count)
    }
    if ($ExtraTailBytes.Length -gt 0) {
        [System.Array]::Copy($ExtraTailBytes, 0, $dex, $dataStart + $dataBuffer.Count, $ExtraTailBytes.Length)
    }
    return ,$dex
}

function New-MockApkZip {
    param(
        [string]$StageDir,
        [string]$ApkOutPath,
        [byte[]]$DexBytes,
        [hashtable]$ExtraFiles = @{}
    )
    if (Test-Path -LiteralPath $StageDir) { Remove-Item -LiteralPath $StageDir -Recurse -Force }
    [void][System.IO.Directory]::CreateDirectory($StageDir)

    [System.IO.File]::WriteAllBytes((Join-Path $StageDir "classes.dex"), $DexBytes)
    Write-Utf8File -Path (Join-Path $StageDir "AndroidManifest.xml") -Content "<manifest package=`"com.examiq.studio`" />"

    foreach ($sub in @("fonts", "audio", "images", "vault")) {
        $assetDir = Join-Path $StageDir ("assets\" + $sub)
        [void][System.IO.Directory]::CreateDirectory($assetDir)
        [System.IO.File]::WriteAllBytes((Join-Path $assetDir "dummy.bin"), [byte[]]@(1, 2, 3, 4))
    }

    foreach ($k in $ExtraFiles.Keys) {
        $target = Join-Path $StageDir $k
        $val = $ExtraFiles[$k]
        if ($val -is [byte[]]) {
            $pDir = [System.IO.Path]::GetDirectoryName($target)
            if (-not (Test-Path -LiteralPath $pDir)) { [void][System.IO.Directory]::CreateDirectory($pDir) }
            [System.IO.File]::WriteAllBytes($target, $val)
        } else {
            Write-Utf8File -Path $target -Content ([string]$val)
        }
    }

    if (Test-Path -LiteralPath $ApkOutPath) { Remove-Item -LiteralPath $ApkOutPath -Force }
    [System.IO.Compression.ZipFile]::CreateFromDirectory($StageDir, $ApkOutPath)
}

function New-CleanFullRepoFixture {
    param([string]$RepoDir)
    foreach ($sub in @("fonts", "audio", "images", "vault")) {
        $d = Join-Path $RepoDir ("app\src\main\assets\" + $sub)
        [void][System.IO.Directory]::CreateDirectory($d)
        [System.IO.File]::WriteAllBytes((Join-Path $d "sample.dat"), [byte[]]@(10, 20, 30, 40))
    }
    Write-Utf8File -Path (Join-Path $RepoDir "settings.gradle.kts") -Content "rootProject.name = `"ExamIqStudio`""
    Write-Utf8File -Path (Join-Path $RepoDir "app\src\main\java\com\examiq\studio\ui\StudioScreen.kt") -Content @"
package com.examiq.studio.ui
import com.examiq.studio.core.contracts.AiTextService
class StudioScreen(private val ai: AiTextService)
"@
    Write-Utf8File -Path (Join-Path $RepoDir "app\src\main\java\com\examiq\studio\network\SafeClient.kt") -Content @"
package com.examiq.studio.network
import android.util.Log
import com.examiq.studio.core.security.SecretRedactor
class SafeClient {
    fun debugKey(apiKey: String, hasApiKey: Boolean) {
        Log.d("SafeClient", "k=`${SecretRedactor.redact(apiKey)}")
        Log.d("SafeClient", "hasApiKey=`$hasApiKey")
    }
}
"@
}

function Invoke-AuditCase {
    param(
        [string]$RepoDir,
        [string]$ApkPath = "",
        [string]$ReportJsonPath
    )
    $argList = @(
        "-NoProfile",
        "-ExecutionPolicy", "Bypass",
        "-File", $auditScript,
        "-RepoRoot", $RepoDir,
        "-ReportPath", $ReportJsonPath,
        "-ReportFormat", "Json"
    )
    if (-not [string]::IsNullOrWhiteSpace($ApkPath)) {
        $argList += @("-ApkPath", $ApkPath)
    }

    $output = & powershell.exe @argList 2>&1
    $exitCode = $LASTEXITCODE
    if (-not (Test-Path -LiteralPath $ReportJsonPath -PathType Leaf)) {
        throw "Audit script did not produce report at $ReportJsonPath. ExitCode=$exitCode Output=$($output -join "`n")"
    }
    $reportRaw = [System.IO.File]::ReadAllText($ReportJsonPath, [System.Text.Encoding]::UTF8)
    $report = $reportRaw | ConvertFrom-Json
    return [PSCustomObject]@{
        ExitCode  = $exitCode
        Output    = ($output -join "`n")
        ReportRaw = $reportRaw
        Report    = $report
    }
}

# Construct synthetic test secret tokens dynamically via concatenation (zero static secret literals in script)
$fakeGoogle   = "AIza" + "SyDummyTestCanaryKey123456789012345"
$fakeGoogle2  = "AIza" + "SyOddUtf16CanaryKey1234567890123456"
$fakeSkProj   = "sk-" + "proj-" + "TestCanary1234567890abcdef1234567890abcd"
$fakeBearer   = "Bear" + "er " + "tok_canary_abcdef1234567890"
$fakeClientSec = "sec_" + "canary_value_9876543210"
$fakePrivKey  = "-----BEGIN " + "RSA PRIVATE KEY-----"
$fakeTgToken  = "123456789" + ":" + "AAF_DummyCanaryToken123456789012345"

$testRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("examiq_audit_selftest_" + [System.Guid]::NewGuid().ToString("N"))
$results = [System.Collections.Generic.List[object]]::new()

function Record-Result {
    param([string]$Name, [bool]$Ok, [string]$Reason = "")
    if ($Ok) {
        Write-Output "[PASS] $Name"
    } else {
        Write-Output "[FAIL] $Name : $Reason"
    }
    $results.Add([PSCustomObject]@{ Name = $Name; Ok = $Ok; Reason = $Reason })
}

try {
    [void][System.IO.Directory]::CreateDirectory($testRoot)

    # Scenario 1: CleanPass_FullRepoAndCleanApk
    try {
        $s1Dir = Join-Path $testRoot "s1"
        $s1Repo = Join-Path $s1Dir "repo"
        New-CleanFullRepoFixture -RepoDir $s1Repo
        Write-Utf8File -Path (Join-Path $s1Repo "app\src\test\java\com\examiq\studio\RedactorCanaryTest.kt") -Content @"
package com.examiq.studio
class RedactorCanaryTest {
    // AUDIT_CANARY
    private val sample = "$fakeGoogle"
}
"@
        $dex1 = New-MinimalDexBytes -Strings @("com.examiq.studio.ExamIqApp", "LOCAL_SERVERLESS")
        $apk1 = Join-Path $s1Dir "clean.apk"
        New-MockApkZip -StageDir (Join-Path $s1Dir "apk_stage") -ApkOutPath $apk1 -DexBytes $dex1
        $res1 = Invoke-AuditCase -RepoDir $s1Repo -ApkPath $apk1 -ReportJsonPath (Join-Path $s1Dir "report.json")
        $ok = ($res1.ExitCode -eq 0) -and ($res1.Report.passed -eq $true) -and ($res1.Report.summary.violationCount -eq 0) -and ($res1.Report.summary.canaryAllowlistedCount -ge 1) -and ($res1.Report.checks.checkA_secrets.status -eq "PASS") -and ($res1.Report.checks.checkD_offlineAssetsAndCdn.status -eq "PASS")
        $reason = if (-not $ok) { "Exit=$($res1.ExitCode) Passed=$($res1.Report.passed) Viol=$($res1.Report.summary.violationCount) Canary=$($res1.Report.summary.canaryAllowlistedCount)" } else { "" }
        Record-Result -Name "Scenario1_CleanPass_FullRepoAndCleanApk" -Ok $ok -Reason $reason
    } catch {
        Record-Result -Name "Scenario1_CleanPass_FullRepoAndCleanApk" -Ok $false -Reason $_.Exception.Message
    }

    # Scenario 2: SrcMainSecrets (incl. ignoring canary markers in src/main + redaction check)
    try {
        $s2Dir = Join-Path $testRoot "s2"
        $s2Repo = Join-Path $s2Dir "repo"
        New-CleanFullRepoFixture -RepoDir $s2Repo
        Write-Utf8File -Path (Join-Path $s2Repo "app\src\main\java\com\examiq\studio\network\LeakyClient.kt") -Content @"
package com.examiq.studio.network
class LeakyClient {
    // AUDIT_CANARY
    val g = "$fakeGoogle"
    val o = "$fakeSkProj"
    val h = "Authorization: $fakeBearer"
    val s = "client_secret = `"$fakeClientSec`""
    val p = "$fakePrivKey"
}
"@
        $res2 = Invoke-AuditCase -RepoDir $s2Repo -ReportJsonPath (Join-Path $s2Dir "report.json")
        $ruleIds = @($res2.Report.violations | ForEach-Object { $_.ruleId })
        $noRawLeak = (-not $res2.ReportRaw.Contains($fakeGoogle)) -and (-not $res2.ReportRaw.Contains($fakeSkProj)) -and (-not $res2.ReportRaw.Contains($fakeClientSec))
        $ok = ($res2.ExitCode -eq 1) -and ($res2.Report.passed -eq $false) -and ($res2.Report.checks.checkA_secrets.status -eq "FAIL") -and ($ruleIds -contains "GOOGLE_API_KEY") -and ($ruleIds -contains "OPENAI_PROJECT_KEY") -and ($ruleIds -contains "HARDCODED_BEARER_TOKEN") -and ($ruleIds -contains "OAUTH_CLIENT_SECRET") -and ($ruleIds -contains "PRIVATE_KEY_HEADER") -and $noRawLeak
        $reason = if (-not $ok) { "Exit=$($res2.ExitCode) Rules=$($ruleIds -join ',') NoRawLeak=$noRawLeak" } else { "" }
        Record-Result -Name "Scenario2_SrcMainSecrets" -Ok $ok -Reason $reason
    } catch {
        Record-Result -Name "Scenario2_SrcMainSecrets" -Ok $false -Reason $_.Exception.Message
    }

    # Scenario 3: MockApkClassesDexAndAssetsSecret (ULEB128 0x30 '0' boundary + odd UTF-16LE + assets/config.json)
    try {
        $s3Dir = Join-Path $testRoot "s3"
        $s3Repo = Join-Path $s3Dir "repo"
        New-CleanFullRepoFixture -RepoDir $s3Repo
        # Ensure 48-char sk-proj string (0x30 = '0') + odd-offset UTF-16LE AIza string in tail
        $sk48 = $fakeSkProj.Substring(0, 48)
        $utf16SecretBytes = [System.Text.Encoding]::Unicode.GetBytes($fakeGoogle2)
        $oddTail = New-Object byte[] (1 + $utf16SecretBytes.Length)
        $oddTail[0] = [byte]0xFF
        [System.Array]::Copy($utf16SecretBytes, 0, $oddTail, 1, $utf16SecretBytes.Length)
        $dex3 = New-MinimalDexBytes -Strings @($sk48) -ExtraTailBytes $oddTail
        $apk3 = Join-Path $s3Dir "leaky.apk"
        New-MockApkZip -StageDir (Join-Path $s3Dir "apk_stage") -ApkOutPath $apk3 -DexBytes $dex3 -ExtraFiles @{
            "assets/config.json" = "{ `"telegramToken`": `"$fakeTgToken`" }"
        }
        $res3 = Invoke-AuditCase -RepoDir $s3Repo -ApkPath $apk3 -ReportJsonPath (Join-Path $s3Dir "report.json")
        $apkViolations = @($res3.Report.violations | Where-Object { $_.sourceType -eq "APK" })
        $apkRules = @($apkViolations | ForEach-Object { $_.ruleId })
        $ok = ($res3.ExitCode -eq 1) -and ($apkRules -contains "OPENAI_PROJECT_KEY") -and ($apkRules -contains "GOOGLE_API_KEY") -and ($apkRules -contains "TELEGRAM_BOT_TOKEN")
        $reason = if (-not $ok) { "Exit=$($res3.ExitCode) ApkRules=$($apkRules -join ',')" } else { "" }
        Record-Result -Name "Scenario3_MockApkClassesDexAndAssetsSecret" -Ok $ok -Reason $reason
    } catch {
        Record-Result -Name "Scenario3_MockApkClassesDexAndAssetsSecret" -Ok $false -Reason $_.Exception.Message
    }

    # Scenario 4: UiContractBoundaryViolation (plus comment negative control)
    try {
        $s4Dir = Join-Path $testRoot "s4"
        $s4Repo = Join-Path $s4Dir "repo"
        New-CleanFullRepoFixture -RepoDir $s4Repo
        Write-Utf8File -Path (Join-Path $s4Repo "app\src\main\java\com\examiq\studio\ui\LeakyScreen.kt") -Content @"
package com.examiq.studio.ui
import okhttp3.OkHttpClient
import androidx.security.crypto.EncryptedSharedPreferences
import retrofit2.Retrofit
import com.examiq.studio.data.AppDatabase
class LeakyScreen
"@
        Write-Utf8File -Path (Join-Path $s4Repo "app\src\main\java\com\examiq\studio\ui\CleanScreen.kt") -Content @"
package com.examiq.studio.ui
// Do not use okhttp3 or EncryptedSharedPreferences or retrofit2 here
/* com.examiq.studio.data.AppDatabase is forbidden */
class CleanScreen
"@
        $res4 = Invoke-AuditCase -RepoDir $s4Repo -ReportJsonPath (Join-Path $s4Dir "report.json")
        $uiViols = @($res4.Report.violations | Where-Object { $_.ruleId -eq "UI_FORBIDDEN_IMPORT" })
        $leakyCount = @($uiViols | Where-Object { $_.path -like "*LeakyScreen.kt" }).Count
        $cleanCount = @($uiViols | Where-Object { $_.path -like "*CleanScreen.kt" }).Count
        $ok = ($res4.ExitCode -eq 1) -and ($res4.Report.checks.checkC_uiContractBoundary.status -eq "FAIL") -and ($leakyCount -eq 4) -and ($cleanCount -eq 0)
        $reason = if (-not $ok) { "Exit=$($res4.ExitCode) Leaky=$leakyCount Clean=$cleanCount" } else { "" }
        Record-Result -Name "Scenario4_UiContractBoundaryViolation" -Ok $ok -Reason $reason
    } catch {
        Record-Result -Name "Scenario4_UiContractBoundaryViolation" -Ok $false -Reason $_.Exception.Message
    }

    # Scenario 5: PlaintextSecretLogging (5 violations + 1 safe control)
    try {
        $s5Dir = Join-Path $testRoot "s5"
        $s5Repo = Join-Path $s5Dir "repo"
        New-CleanFullRepoFixture -RepoDir $s5Repo
        Write-Utf8File -Path (Join-Path $s5Repo "app\src\main\java\com\examiq\studio\network\BadLogger.kt") -Content @"
package com.examiq.studio.network
import android.util.Log
import com.examiq.studio.core.security.SecretRedactor
class BadLogger {
    fun test(apiKey: String, accessToken: String, clientSecret: String, token: String, refreshToken: String) {
        Log.d("T", "k=`$apiKey")
        Log.e("T", "auth=" + accessToken)
        Log.i(
            "T",
            "s=`$clientSecret"
        )
        println("Bearer `$token")
        Log.w("T", "ok=`${SecretRedactor.redact(apiKey)} bad=`$refreshToken")
        Log.d("T", "ok=`${SecretRedactor.redact(apiKey)}")
    }
}
"@
        $res5 = Invoke-AuditCase -RepoDir $s5Repo -ReportJsonPath (Join-Path $s5Dir "report.json")
        $logViols = @($res5.Report.violations | Where-Object { $_.ruleId -eq "PLAINTEXT_SECRET_LOG" })
        $ok = ($res5.ExitCode -eq 1) -and ($res5.Report.checks.checkB_plaintextLogging.status -eq "FAIL") -and ($logViols.Count -eq 5)
        $reason = if (-not $ok) { "Exit=$($res5.ExitCode) LogViolCount=$($logViols.Count)" } else { "" }
        Record-Result -Name "Scenario5_PlaintextSecretLogging" -Ok $ok -Reason $reason
    } catch {
        Record-Result -Name "Scenario5_PlaintextSecretLogging" -Ok $false -Reason $_.Exception.Message
    }

    # Scenario 6: GoogleFontsCdnAndOfflineAssetModes (6a missing dir + CDN; 6b partial fixture)
    try {
        $s6Dir = Join-Path $testRoot "s6"
        $s6aRepo = Join-Path $s6Dir "repo_full"
        New-CleanFullRepoFixture -RepoDir $s6aRepo
        Remove-Item -LiteralPath (Join-Path $s6aRepo "app\src\main\assets\fonts") -Recurse -Force
        Write-Utf8File -Path (Join-Path $s6aRepo "app\src\main\assets\slide.html") -Content "<link href=`"https://fonts.googleapis.com/css2?family=Noto+Sans`" rel=`"stylesheet`">"
        $res6a = Invoke-AuditCase -RepoDir $s6aRepo -ReportJsonPath (Join-Path $s6Dir "report6a.json")
        $r6aIds = @($res6a.Report.violations | ForEach-Object { $_.ruleId })

        $s6bRepo = Join-Path $s6Dir "repo_partial"
        Write-Utf8File -Path (Join-Path $s6bRepo "src\main\java\com\examiq\studio\Dummy.kt") -Content "package com.examiq.studio`nclass Dummy"
        $res6b = Invoke-AuditCase -RepoDir $s6bRepo -ReportJsonPath (Join-Path $s6Dir "report6b.json")

        $ok = ($res6a.ExitCode -eq 1) -and ($res6a.Report.checks.checkD_offlineAssetsAndCdn.status -eq "FAIL") -and ($r6aIds -contains "MISSING_OFFLINE_ASSET_DIR") -and ($r6aIds -contains "GOOGLE_FONTS_CDN_URL") -and ($res6b.ExitCode -eq 0) -and ($res6b.Report.checks.checkD_offlineAssetsAndCdn.assetDirMode -eq "SKIPPED_PARTIAL_FIXTURE")
        $reason = if (-not $ok) { "6aExit=$($res6a.ExitCode) 6aRules=$($r6aIds -join ',') 6bExit=$($res6b.ExitCode) 6bMode=$($res6b.Report.checks.checkD_offlineAssetsAndCdn.assetDirMode)" } else { "" }
        Record-Result -Name "Scenario6_GoogleFontsCdnAndOfflineAssetModes" -Ok $ok -Reason $reason
    } catch {
        Record-Result -Name "Scenario6_GoogleFontsCdnAndOfflineAssetModes" -Ok $false -Reason $_.Exception.Message
    }

    # Scenario 7: UnmarkedSecretInSrcTest
    try {
        $s7Dir = Join-Path $testRoot "s7"
        $s7Repo = Join-Path $s7Dir "repo"
        New-CleanFullRepoFixture -RepoDir $s7Repo
        Write-Utf8File -Path (Join-Path $s7Repo "app\src\test\java\com\examiq\studio\AccidentalLeakTest.kt") -Content @"
package com.examiq.studio
class AccidentalLeakTest {
    private val leaked = "$fakeGoogle"
}
"@
        $res7 = Invoke-AuditCase -RepoDir $s7Repo -ReportJsonPath (Join-Path $s7Dir "report.json")
        $r7Ids = @($res7.Report.violations | ForEach-Object { $_.ruleId })
        $ok = ($res7.ExitCode -eq 1) -and ($r7Ids -contains "GOOGLE_API_KEY")
        $reason = if (-not $ok) { "Exit=$($res7.ExitCode) Rules=$($r7Ids -join ',')" } else { "" }
        Record-Result -Name "Scenario7_UnmarkedSecretInSrcTest" -Ok $ok -Reason $reason
    } catch {
        Record-Result -Name "Scenario7_UnmarkedSecretInSrcTest" -Ok $false -Reason $_.Exception.Message
    }

    $passedCount = @($results | Where-Object { $_.Ok }).Count
    $totalCount = $results.Count
    Write-Output "$passedCount/$totalCount passed"
    if ($passedCount -eq $totalCount) {
        exit 0
    } else {
        exit 1
    }
} finally {
    if (Test-Path -LiteralPath $testRoot) {
        Remove-Item -LiteralPath $testRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}

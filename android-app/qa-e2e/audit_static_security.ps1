[CmdletBinding()]
param(
    [string]$RepoRoot = "d:\youtube-automation-agent\android-app",
    [string]$ApkPath = "",
    [string]$ReportPath = "",
    [ValidateSet("Auto", "Json", "Markdown")]
    [string]$ReportFormat = "Auto"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.IO.Compression.FileSystem

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$latin1Encoding = [System.Text.Encoding]::GetEncoding(28591)

$excludedDirNames = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
foreach ($d in @(".git", ".gradle", "build", ".idea", ".kotlin", "out", "node_modules")) {
    [void]$excludedDirNames.Add($d)
}

$binarySkipExtensions = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
foreach ($ext in @(
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".bmp",
    ".woff", ".woff2", ".ttf", ".otf",
    ".wav", ".mp3", ".mp4", ".aac", ".ogg",
    ".jar", ".aar", ".so", ".apk", ".zip", ".class", ".keystore", ".jks", ".exe", ".dll"
)) {
    [void]$binarySkipExtensions.Add($ext)
}

$apkTextExtensions = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
foreach ($ext in @(".json", ".txt", ".xml", ".html", ".css", ".js", ".properties", ".svg", ".srt", ".csv", ".yaml", ".yml")) {
    [void]$apkTextExtensions.Add($ext)
}

$regexOptions = [System.Text.RegularExpressions.RegexOptions]::CultureInvariant
$regexOptionsIgnoreCase = [System.Text.RegularExpressions.RegexOptions]::CultureInvariant -bor [System.Text.RegularExpressions.RegexOptions]::IgnoreCase

$secretRules = @(
    @{ RuleId = "GOOGLE_API_KEY";             ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('(?<![A-Za-z])AIza[0-9A-Za-z\-_]{35}', $regexOptions) },
    @{ RuleId = "OPENAI_PROJECT_KEY";         ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('(?<![A-Za-z])sk-proj-[A-Za-z0-9\-_]{20,}', $regexOptions) },
    @{ RuleId = "OPENAI_OR_STRIPE_KEY";       ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('(?<![A-Za-z])sk-(?!proj-)[A-Za-z0-9\-_]{20,}', $regexOptions) },
    @{ RuleId = "META_ACCESS_TOKEN";          ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('(?<![A-Za-z])EAA[0-9A-Za-z]{20,}', $regexOptions) },
    @{ RuleId = "LIVE_KEY_FT";                ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('(?<![A-Za-z])ft_live_[0-9A-Za-z\-_]{10,}', $regexOptions) },
    @{ RuleId = "GITHUB_PAT";                 ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('(?<![A-Za-z])ghp_[0-9A-Za-z]{20,}', $regexOptions) },
    @{ RuleId = "TELEGRAM_BOT_TOKEN";         ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('\b\d{8,10}:[A-Za-z0-9_-]{35}\b', $regexOptions) },
    @{ RuleId = "PRIVATE_KEY_HEADER";         ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('-----BEGIN [A-Z ]*PRIVATE KEY-----', $regexOptions) },
    @{ RuleId = "GOOGLE_OAUTH_CLIENT_SECRET"; ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('(?<![A-Za-z])GOCSPX-[A-Za-z0-9_-]{20,}', $regexOptions) },
    @{ RuleId = "OAUTH_CLIENT_SECRET";        ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('["'']?client_secret["'']?\s*[:=]\s*["''](?!\$\{)(?!\$[A-Za-z_])([^"'']{8,})["'']', $regexOptions) },
    @{ RuleId = "HARDCODED_BEARER_TOKEN";     ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('(?:["'']?Authorization["'']?\s*[:=]\s*["'']Bearer\s+|["'']Authorization\s*:\s*Bearer\s+)(?!.*\$)([A-Za-z0-9\-_\.]{16,})["'']', $regexOptions) },
    @{ RuleId = "HARDCODED_BEARER_TOKEN_DEX"; ApkOnly = $true;  Regex = [System.Text.RegularExpressions.Regex]::new('Authorization\s*:\s*Bearer\s+(?!\$)([A-Za-z0-9\-_\.]{16,})', $regexOptions) }
)

$googleFontsRegex = [System.Text.RegularExpressions.Regex]::new('fonts\.(googleapis|gstatic)\.com', $regexOptionsIgnoreCase)
$canaryLineRegex = [System.Text.RegularExpressions.Regex]::new('(?:@audit-canary|AUDIT_CANARY|TEST_CANARY_FIXTURE)', $regexOptions)
$canaryHeaderRegex = [System.Text.RegularExpressions.Regex]::new('AUDIT_CANARY_FIXTURE', $regexOptions)
$canaryTokenValueRegex = [System.Text.RegularExpressions.Regex]::new('(?:CANARY|FAKE|DUMMY|00000000)', $regexOptionsIgnoreCase)

$sensitiveTokenRegex = [System.Text.RegularExpressions.Regex]::new('(?<![A-Za-z0-9_])[A-Za-z0-9_]*(?:api_?key|secret|access_?token|refresh_?token|client_?secret|oauth_?token|bearer|password|credential|private_?key|bot_?token|id_?token|auth_?token)[A-Za-z0-9_]*(?![A-Za-z0-9_])', $regexOptionsIgnoreCase)
$benignIdentRegex = [System.Text.RegularExpressions.Regex]::new('^(?:has|is|can|should|masked|redacted)[A-Z_]|(?:Configured|Exists|Valid|Present|Length|Count|Status|State|_configured|_exists|_valid|_present|_length|_count|_status|_state)$', $regexOptions)
$bearerInterpolationRegex = [System.Text.RegularExpressions.Regex]::new('Bearer\s+\$\{?[A-Za-z_][A-Za-z0-9_]*', $regexOptionsIgnoreCase)

$uiForbiddenTargets = @(
    @{ Name = "okhttp3";                    Regex = [System.Text.RegularExpressions.Regex]::new('(?:^\s*import\s+okhttp3(?:\.|;|\s|$)|\bokhttp3\.[A-Za-z_])', $regexOptions -bor [System.Text.RegularExpressions.RegexOptions]::Multiline) },
    @{ Name = "EncryptedSharedPreferences"; Regex = [System.Text.RegularExpressions.Regex]::new('(?:^\s*import\s+.*\bEncryptedSharedPreferences(?:\.|;|\s|$)|\bEncryptedSharedPreferences\b)', $regexOptions -bor [System.Text.RegularExpressions.RegexOptions]::Multiline) },
    @{ Name = "MasterKey";                  Regex = [System.Text.RegularExpressions.Regex]::new('(?:^\s*import\s+.*\bMasterKey(?:\.|;|\s|$)|\bandroidx\.security\.crypto\.MasterKey\b)', $regexOptions -bor [System.Text.RegularExpressions.RegexOptions]::Multiline) },
    @{ Name = "retrofit2";                  Regex = [System.Text.RegularExpressions.Regex]::new('(?:^\s*import\s+retrofit2(?:\.|;|\s|$)|\bretrofit2\.[A-Za-z_])', $regexOptions -bor [System.Text.RegularExpressions.RegexOptions]::Multiline) },
    @{ Name = "com.examiq.studio.network";  Regex = [System.Text.RegularExpressions.Regex]::new('(?:^\s*import\s+com\.examiq\.studio\.network\.|\bcom\.examiq\.studio\.network\.[A-Za-z_])', $regexOptions -bor [System.Text.RegularExpressions.RegexOptions]::Multiline) },
    @{ Name = "com.examiq.studio.data";     ApkOnly = $false; Regex = [System.Text.RegularExpressions.Regex]::new('(?:^\s*import\s+com\.examiq\.studio\.data\.|\bcom\.examiq\.studio\.data\.[A-Za-z_])', $regexOptions -bor [System.Text.RegularExpressions.RegexOptions]::Multiline) }
)

function Format-RedactedMatch {
    param([string]$Raw)
    if ([string]::IsNullOrEmpty($Raw) -or $Raw.Length -le 10) {
        return "****"
    }
    return ($Raw.Substring(0, 4) + "****" + $Raw.Substring($Raw.Length - 4))
}

function Add-Violation {
    param(
        [System.Collections.Generic.List[object]]$List,
        [string]$Check,
        [string]$RuleId,
        [string]$SourceType,
        [string]$Path,
        [int]$Line,
        [string]$RedactedMatch,
        [string]$Detail
    )
    $List.Add([PSCustomObject]@{
        check         = $Check
        ruleId        = $RuleId
        sourceType    = $SourceType
        path          = $Path
        line          = $Line
        redactedMatch = $RedactedMatch
        detail        = $Detail
    })
}

function Get-ScopedRepoFiles {
    param([string]$Root)
    $resolved = (Resolve-Path -LiteralPath $Root).Path
    $results = [System.Collections.Generic.List[object]]::new()
    $stack = [System.Collections.Generic.Stack[string]]::new()
    $stack.Push($resolved)

    while ($stack.Count -gt 0) {
        $currentDir = $stack.Pop()
        foreach ($subDir in [System.IO.Directory]::EnumerateDirectories($currentDir)) {
            $dirName = [System.IO.Path]::GetFileName($subDir)
            if (-not $excludedDirNames.Contains($dirName)) {
                $stack.Push($subDir)
            }
        }
        foreach ($filePath in [System.IO.Directory]::EnumerateFiles($currentDir)) {
            $relPath = $filePath.Substring($resolved.Length).TrimStart('\', '/') -replace '\\', '/'
            $results.Add([PSCustomObject]@{
                FullPath = $filePath
                RelPath  = $relPath
                Ext      = [System.IO.Path]::GetExtension($filePath)
            })
        }
    }
    return ,$results
}

function Test-HasNullByteInPrefix {
    param([byte[]]$Bytes)
    $limit = [Math]::Min($Bytes.Length, 4096)
    for ($i = 0; $i -lt $limit; $i++) {
        if ($Bytes[$i] -eq 0) { return $true }
    }
    return $false
}

function Extract-BinaryPrintableStrings {
    param([byte[]]$Bytes)
    $strings = [System.Collections.Generic.List[string]]::new()
    if ($null -eq $Bytes -or $Bytes.Length -eq 0) { return ,$strings }

    $latin1 = $latin1Encoding.GetString($Bytes)
    $asciiMatches = [System.Text.RegularExpressions.Regex]::Matches($latin1, '[\x20-\x7E]{8,}', $regexOptions)
    foreach ($m in $asciiMatches) {
        $strings.Add($m.Value)
    }

    $utf16Matches = [System.Text.RegularExpressions.Regex]::Matches($latin1, '(?:[\x20-\x7E]\x00){8,}', $regexOptions)
    foreach ($m in $utf16Matches) {
        $decoded = $m.Value -replace "`0", ""
        if ($decoded.Length -ge 8) {
            $strings.Add($decoded)
        }
    }
    return ,$strings
}

function Extract-DexStrings {
    param([byte[]]$Bytes)
    $strings = [System.Collections.Generic.List[string]]::new()
    if ($null -eq $Bytes -or $Bytes.Length -lt 112) { return ,$strings }

    # Magic: "dex\n"
    if ($Bytes[0] -ne 0x64 -or $Bytes[1] -ne 0x65 -or $Bytes[2] -ne 0x78 -or $Bytes[3] -ne 0x0A) {
        return ,$strings
    }

    $stringIdsSize = [System.BitConverter]::ToUInt32($Bytes, 56)
    $stringIdsOff  = [System.BitConverter]::ToUInt32($Bytes, 60)

    if ($stringIdsSize -eq 0 -or $stringIdsOff -lt 112) { return ,$strings }
    $tableEnd = [uint64]$stringIdsOff + ([uint64]$stringIdsSize * 4)
    if ($tableEnd -gt [uint64]$Bytes.Length) { return ,$strings }

    for ([uint32]$i = 0; $i -lt $stringIdsSize; $i++) {
        $entryPos = [int]($stringIdsOff + ($i * 4))
        $strDataOff = [System.BitConverter]::ToUInt32($Bytes, $entryPos)
        if ([uint64]$strDataOff -ge [uint64]$Bytes.Length) { continue }

        $pos = [int]$strDataOff
        # Skip ULEB128 UTF-16 code unit count (1..5 bytes)
        $ulebCount = 0
        while ($pos -lt $Bytes.Length -and $ulebCount -lt 5) {
            $b = $Bytes[$pos]
            $pos++
            $ulebCount++
            if (($b -band 0x80) -eq 0) { break }
        }
        if ($pos -ge $Bytes.Length) { continue }

        $start = $pos
        while ($pos -lt $Bytes.Length -and $Bytes[$pos] -ne 0) {
            $pos++
        }
        $len = $pos - $start
        if ($len -ge 8) {
            $s = [System.Text.Encoding]::UTF8.GetString($Bytes, $start, $len)
            $strings.Add($s)
        }
    }
    return ,$strings
}

function Remove-KotlinCommentsPreservingLines {
    param([string]$Text)
    if ([string]::IsNullOrEmpty($Text)) { return "" }
    $sb = New-Object System.Text.StringBuilder($Text.Length)
    $n = $Text.Length
    $i = 0
    $inLineComment = $false
    $inBlockComment = $false
    $inString = $false
    $inTripleString = $false

    while ($i -lt $n) {
        $c = $Text[$i]
        $next = if ($i + 1 -lt $n) { $Text[$i + 1] } else { [char]0 }

        if ($inLineComment) {
            if ($c -eq "`n") {
                $inLineComment = $false
                [void]$sb.Append("`n")
            } elseif ($c -eq "`r") {
                [void]$sb.Append("`r")
            } else {
                [void]$sb.Append(' ')
            }
            $i++
            continue
        }

        if ($inBlockComment) {
            if ($c -eq '*' -and $next -eq '/') {
                $inBlockComment = $false
                [void]$sb.Append("  ")
                $i += 2
            } elseif ($c -eq "`n" -or $c -eq "`r") {
                [void]$sb.Append($c)
                $i++
            } else {
                [void]$sb.Append(' ')
                $i++
            }
            continue
        }

        if ($inTripleString) {
            if ($c -eq '"' -and $i + 2 -lt $n -and $Text[$i + 1] -eq '"' -and $Text[$i + 2] -eq '"') {
                $inTripleString = $false
                [void]$sb.Append('"""')
                $i += 3
            } else {
                [void]$sb.Append($c)
                $i++
            }
            continue
        }

        if ($inString) {
            if ($c -eq '\' -and $i + 1 -lt $n) {
                [void]$sb.Append($c)
                [void]$sb.Append($next)
                $i += 2
                continue
            }
            if ($c -eq '"') {
                $inString = $false
            }
            [void]$sb.Append($c)
            $i++
            continue
        }

        # Code context
        if ($c -eq '/' -and $next -eq '/') {
            $inLineComment = $true
            [void]$sb.Append("  ")
            $i += 2
            continue
        }
        if ($c -eq '/' -and $next -eq '*') {
            $inBlockComment = $true
            [void]$sb.Append("  ")
            $i += 2
            continue
        }
        if ($c -eq '"' -and $i + 2 -lt $n -and $Text[$i + 1] -eq '"' -and $Text[$i + 2] -eq '"') {
            $inTripleString = $true
            [void]$sb.Append('"""')
            $i += 3
            continue
        }
        if ($c -eq '"') {
            $inString = $true
            [void]$sb.Append($c)
            $i++
            continue
        }

        [void]$sb.Append($c)
        $i++
    }
    return $sb.ToString()
}

function Find-BalancedParenEnd {
    param(
        [string]$Text,
        [int]$OpenParenIndex
    )
    $n = $Text.Length
    $depth = 0
    $i = $OpenParenIndex
    $inString = $false
    $inTripleString = $false

    while ($i -lt $n) {
        $c = $Text[$i]
        $next = if ($i + 1 -lt $n) { $Text[$i + 1] } else { [char]0 }

        if ($inTripleString) {
            if ($c -eq '"' -and $i + 2 -lt $n -and $Text[$i + 1] -eq '"' -and $Text[$i + 2] -eq '"') {
                $inTripleString = $false
                $i += 3
            } else {
                $i++
            }
            continue
        }

        if ($inString) {
            if ($c -eq '\' -and $i + 1 -lt $n) {
                $i += 2
                continue
            }
            if ($c -eq '"') {
                $inString = $false
            }
            $i++
            continue
        }

        if ($c -eq '"' -and $i + 2 -lt $n -and $Text[$i + 1] -eq '"' -and $Text[$i + 2] -eq '"') {
            $inTripleString = $true
            $i += 3
            continue
        }
        if ($c -eq '"') {
            $inString = $true
            $i++
            continue
        }
        if ($c -eq '(') {
            $depth++
        } elseif ($c -eq ')') {
            $depth--
            if ($depth -eq 0) {
                return $i
            }
        }
        $i++
    }
    return ($n - 1)
}

function Strip-BalancedRedactionWrappers {
    param([string]$CallArgs)
    $wrapperRegex = [System.Text.RegularExpressions.Regex]::new('(?:SecretRedactor\s*\.\s*redact\s*\(|(?:mask|redact)(?:Secret|Token|Key|Credential|Value|Bearer)?\s*\(|\b[A-Za-z_][A-Za-z0-9_]*\s*\.\s*takeLast\s*\()', $regexOptions)
    $current = $CallArgs
    while ($true) {
        $m = $wrapperRegex.Match($current)
        if (-not $m.Success) { break }
        $openIdx = $m.Index + $m.Length - 1
        $closeIdx = Find-BalancedParenEnd -Text $current -OpenParenIndex $openIdx
        $before = $current.Substring(0, $m.Index)
        $after = if ($closeIdx + 1 -lt $current.Length) { $current.Substring($closeIdx + 1) } else { "" }
        $current = $before + " __REDACTED__ " + $after
    }
    return $current
}

function Test-SensitiveIdentifier {
    param([string]$Ident)
    if ([string]::IsNullOrEmpty($Ident)) { return $false }
    if ($benignIdentRegex.IsMatch($Ident)) { return $false }
    return $sensitiveTokenRegex.IsMatch($Ident)
}

function Get-LineNumberAtOffset {
    param([string]$Text, [int]$Offset)
    if ($Offset -le 0) { return 1 }
    $limit = [Math]::Min($Offset, $Text.Length)
    $count = 1
    for ($i = 0; $i -lt $limit; $i++) {
        if ($Text[$i] -eq "`n") { $count++ }
    }
    return $count
}

function Test-LogCallLeaksSecret {
    param([string]$CallArgs)
    $stripped = Strip-BalancedRedactionWrappers -CallArgs $CallArgs

    # 1. Inspect string literals for interpolations ($var, ${expr}) and Bearer $token
    $n = $stripped.Length
    $i = 0
    $outsideBuilder = New-Object System.Text.StringBuilder($n)
    $inString = $false
    $inTripleString = $false
    $litBuilder = New-Object System.Text.StringBuilder

    while ($i -lt $n) {
        $c = $stripped[$i]
        if ($inTripleString) {
            if ($c -eq '"' -and $i + 2 -lt $n -and $stripped[$i + 1] -eq '"' -and $stripped[$i + 2] -eq '"') {
                $inTripleString = $false
                $lit = $litBuilder.ToString()
                $litBuilder.Clear() | Out-Null
                if (Test-StringLiteralInterpolationLeak -Literal $lit) { return $true }
                [void]$outsideBuilder.Append(" __STR__ ")
                $i += 3
            } else {
                [void]$litBuilder.Append($c)
                $i++
            }
            continue
        }
        if ($inString) {
            if ($c -eq '\' -and $i + 1 -lt $n) {
                [void]$litBuilder.Append($c)
                [void]$litBuilder.Append($stripped[$i + 1])
                $i += 2
                continue
            }
            if ($c -eq '"') {
                $inString = $false
                $lit = $litBuilder.ToString()
                $litBuilder.Clear() | Out-Null
                if (Test-StringLiteralInterpolationLeak -Literal $lit) { return $true }
                [void]$outsideBuilder.Append(" __STR__ ")
                $i++
            } else {
                [void]$litBuilder.Append($c)
                $i++
            }
            continue
        }
        if ($c -eq '"' -and $i + 2 -lt $n -and $stripped[$i + 1] -eq '"' -and $stripped[$i + 2] -eq '"') {
            $inTripleString = $true
            $i += 3
            continue
        }
        if ($c -eq '"') {
            $inString = $true
            $i++
            continue
        }
        [void]$outsideBuilder.Append($c)
        $i++
    }

    # 2. Check outside-quote code expressions (concatenation / direct args)
    $outside = $outsideBuilder.ToString()
    foreach ($m in $sensitiveTokenRegex.Matches($outside)) {
        if (Test-SensitiveIdentifier -Ident $m.Value) {
            return $true
        }
    }
    return $false
}

function Test-StringLiteralInterpolationLeak {
    param([string]$Literal)
    if ([string]::IsNullOrEmpty($Literal)) { return $false }
    if ($bearerInterpolationRegex.IsMatch($Literal)) { return $true }

    # ${...}
    foreach ($m in [System.Text.RegularExpressions.Regex]::Matches($Literal, '\$\{([^}]+)\}', $regexOptions)) {
        $expr = $m.Groups[1].Value
        foreach ($tok in $sensitiveTokenRegex.Matches($expr)) {
            if (Test-SensitiveIdentifier -Ident $tok.Value) {
                return $true
            }
        }
    }
    # $ident
    foreach ($m in [System.Text.RegularExpressions.Regex]::Matches($Literal, '\$([A-Za-z_][A-Za-z0-9_]*)', $regexOptions)) {
        $ident = $m.Groups[1].Value
        if (Test-SensitiveIdentifier -Ident $ident) {
            return $true
        }
    }
    return $false
}

$violations = [System.Collections.Generic.List[object]]::new()
$scannedRepoFiles = 0
$scannedApkEntries = 0
$canaryAllowlistedCount = 0
$assetDirMode = "SKIPPED_PARTIAL_FIXTURE"

$resolvedRepoRoot = $RepoRoot
$resolvedApkPath = $ApkPath

try {
    # Validate RepoRoot
    if (-not (Test-Path -LiteralPath $RepoRoot -PathType Container)) {
        Add-Violation -List $violations -Check "checkA_secrets" -RuleId "REPO_ROOT_NOT_FOUND" -SourceType "REPO" -Path $RepoRoot -Line 0 -RedactedMatch "N/A" -Detail "Repository root directory does not exist"
    } else {
        $resolvedRepoRoot = (Resolve-Path -LiteralPath $RepoRoot).Path
    }

    # Validate ApkPath if supplied
    $hasApk = -not [string]::IsNullOrWhiteSpace($ApkPath)
    $apkExists = $false
    if ($hasApk) {
        if (-not (Test-Path -LiteralPath $ApkPath -PathType Leaf)) {
            Add-Violation -List $violations -Check "checkA_secrets" -RuleId "APK_NOT_FOUND" -SourceType "APK" -Path $ApkPath -Line 0 -RedactedMatch "N/A" -Detail "APK file does not exist"
        } else {
            $resolvedApkPath = (Resolve-Path -LiteralPath $ApkPath).Path
            $apkExists = $true
        }
    }

    # Repo Scans (when RepoRoot exists)
    if (Test-Path -LiteralPath $resolvedRepoRoot -PathType Container) {
        $repoFiles = Get-ScopedRepoFiles -Root $resolvedRepoRoot

        # Determine Check (d) Repo layout mode
        $appSrcMain = Join-Path $resolvedRepoRoot "app\src\main"
        $directSrcMain = Join-Path $resolvedRepoRoot "src\main"
        $directBuildGradle = Join-Path $resolvedRepoRoot "build.gradle.kts"
        $assetBaseDir = ""
        if (Test-Path -LiteralPath $appSrcMain -PathType Container) {
            $assetDirMode = "FULL_REPO"
            $assetBaseDir = Join-Path $appSrcMain "assets"
        } elseif ((Test-Path -LiteralPath $directSrcMain -PathType Container) -and (Test-Path -LiteralPath $directBuildGradle -PathType Leaf)) {
            $assetDirMode = "FULL_REPO"
            $assetBaseDir = Join-Path $directSrcMain "assets"
        }

        if ($assetDirMode -eq "FULL_REPO") {
            foreach ($reqSub in @("fonts", "audio", "images", "vault")) {
                $subPath = Join-Path $assetBaseDir $reqSub
                $relSub = $subPath.Substring($resolvedRepoRoot.Length).TrimStart('\', '/') -replace '\\', '/'
                if (-not (Test-Path -LiteralPath $subPath -PathType Container)) {
                    Add-Violation -List $violations -Check "checkD_offlineAssetsAndCdn" -RuleId "MISSING_OFFLINE_ASSET_DIR" -SourceType "REPO" -Path $relSub -Line 0 -RedactedMatch "N/A" -Detail "Required offline asset directory '$reqSub' is missing"
                } else {
                    $nonEmpty = @([System.IO.Directory]::EnumerateFiles($subPath, "*", [System.IO.SearchOption]::AllDirectories) | Where-Object { ([System.IO.FileInfo]::new($_)).Length -gt 0 })
                    if ($nonEmpty.Count -eq 0) {
                        Add-Violation -List $violations -Check "checkD_offlineAssetsAndCdn" -RuleId "EMPTY_OFFLINE_ASSET_DIR" -SourceType "REPO" -Path $relSub -Line 0 -RedactedMatch "N/A" -Detail "Required offline asset directory '$reqSub' contains no non-empty files"
                    }
                }
            }
        }

        foreach ($f in $repoFiles) {
            $relPath = $f.RelPath
            if ($relPath -ieq "qa-e2e/audit_static_security.ps1") { continue }

            $scannedRepoFiles++
            $isTestPath = $relPath -match '(^|/)src/(test|androidTest)/'
            $isSelfTestFile = $relPath -ieq "qa-e2e/test_audit_static_security.ps1"
            $isSrcMain = $relPath -match '(^|/)src/main/'
            $isKotlinOrJava = ($f.Ext -ieq ".kt") -or ($f.Ext -ieq ".java")

            if ($binarySkipExtensions.Contains($f.Ext)) {
                continue
            }

            $bytes = [System.IO.File]::ReadAllBytes($f.FullPath)
            if ($bytes.Length -eq 0) { continue }

            $hasNull = Test-HasNullByteInPrefix -Bytes $bytes
            if ($hasNull) {
                $binStrings = Extract-BinaryPrintableStrings -Bytes $bytes
                $seenBin = [System.Collections.Generic.HashSet[string]]::new()
                foreach ($bs in $binStrings) {
                    foreach ($rule in $secretRules) {
                        foreach ($m in $rule.Regex.Matches($bs)) {
                            $redacted = Format-RedactedMatch -Raw $m.Value
                            $dedupKey = $rule.RuleId + "|" + $redacted
                            if ($seenBin.Add($dedupKey)) {
                                Add-Violation -List $violations -Check "checkA_secrets" -RuleId $rule.RuleId -SourceType "REPO" -Path $relPath -Line 0 -RedactedMatch $redacted -Detail "Secret pattern matched in binary repo file"
                            }
                        }
                    }
                    if ($isSrcMain -and $googleFontsRegex.IsMatch($bs)) {
                        $dedupKey = "GOOGLE_FONTS_CDN_URL|cdn"
                        if ($seenBin.Add($dedupKey)) {
                            Add-Violation -List $violations -Check "checkD_offlineAssetsAndCdn" -RuleId "GOOGLE_FONTS_CDN_URL" -SourceType "REPO" -Path $relPath -Line 0 -RedactedMatch "fonts.googleapis/gstatic" -Detail "Google Fonts CDN URL found in binary repo file"
                        }
                    }
                }
                continue
            }

            $text = [System.IO.File]::ReadAllText($f.FullPath, [System.Text.Encoding]::UTF8)
            if ([string]::IsNullOrEmpty($text)) { continue }

            $lines = $text -split "\r?\n"
            $headerWindow = ($lines[0..([Math]::Min(19, $lines.Count - 1))] -join "`n")
            $hasFileCanaryHeader = $canaryHeaderRegex.IsMatch($headerWindow)

            # Check (a) Secret scanning line-by-line for accurate line numbers & canary checks
            if (-not $isSelfTestFile) {
                for ($li = 0; $li -lt $lines.Count; $li++) {
                    $lineText = $lines[$li]
                    if ([string]::IsNullOrEmpty($lineText)) { continue }
                    $prevLine = if ($li -gt 0) { $lines[$li - 1] } else { "" }

                    foreach ($rule in $secretRules) {
                        if ($rule.ApkOnly) { continue }
                        foreach ($m in $rule.Regex.Matches($lineText)) {
                            $rawVal = $m.Value
                            $secretPart = if ($m.Groups.Count -gt 1 -and -not [string]::IsNullOrEmpty($m.Groups[1].Value)) { $m.Groups[1].Value } else { $rawVal }
                            $redacted = Format-RedactedMatch -Raw $secretPart

                            $allowlisted = $false
                            if ($isTestPath) {
                                if ($canaryLineRegex.IsMatch($lineText) -or $canaryLineRegex.IsMatch($prevLine)) {
                                    $allowlisted = $true
                                } elseif ($hasFileCanaryHeader -and $canaryTokenValueRegex.IsMatch($rawVal)) {
                                    $allowlisted = $true
                                }
                            }

                            if ($allowlisted) {
                                $canaryAllowlistedCount++
                            } else {
                                Add-Violation -List $violations -Check "checkA_secrets" -RuleId $rule.RuleId -SourceType "REPO" -Path $relPath -Line ($li + 1) -RedactedMatch $redacted -Detail "Hardcoded secret pattern matched in non-exempt path"
                            }
                        }
                    }

                    # Check (d) Google Fonts CDN URL across src/main (and non-test repo files)
                    if (($isSrcMain -or -not $isTestPath) -and $googleFontsRegex.IsMatch($lineText)) {
                        Add-Violation -List $violations -Check "checkD_offlineAssetsAndCdn" -RuleId "GOOGLE_FONTS_CDN_URL" -SourceType "REPO" -Path $relPath -Line ($li + 1) -RedactedMatch "fonts.googleapis/gstatic" -Detail "Forbidden Google Fonts CDN URL in repo file (offline fonts required)"
                    }
                }
            }

            # Check (b) Plaintext secret logging in src/main (*.kt, *.java)
            if ($isSrcMain -and $isKotlinOrJava) {
                $cleanCode = Remove-KotlinCommentsPreservingLines -Text $text
                $logStartRegex = [System.Text.RegularExpressions.Regex]::new('(?<![A-Za-z0-9_])(?:(?:android\.util\.)?Log\.(?:v|d|i|w|e|wtf)|println)\s*\(', $regexOptions)
                foreach ($lm in $logStartRegex.Matches($cleanCode)) {
                    $openParenIdx = $lm.Index + $lm.Length - 1
                    $closeParenIdx = Find-BalancedParenEnd -Text $cleanCode -OpenParenIndex $openParenIdx
                    $innerArgs = $cleanCode.Substring($openParenIdx + 1, [Math]::Max(0, $closeParenIdx - $openParenIdx - 1))
                    if (Test-LogCallLeaksSecret -CallArgs $innerArgs) {
                        $lineNum = Get-LineNumberAtOffset -Text $cleanCode -Offset $lm.Index
                        Add-Violation -List $violations -Check "checkB_plaintextLogging" -RuleId "PLAINTEXT_SECRET_LOG" -SourceType "REPO" -Path $relPath -Line $lineNum -RedactedMatch "Log/println" -Detail "Potential unredacted secret identifier passed to Log/println"
                    }
                }
            }

            # Check (c) Clean contract-boundary check in ui/ (non-test)
            if (-not $isTestPath -and $isKotlinOrJava -and ($relPath -match '((^|/)src/main/.*/ui/|(^|/)java/.*/ui/|^ui/).*\.(kt|java)$')) {
                $cleanUiCode = Remove-KotlinCommentsPreservingLines -Text $text
                $uiLines = $cleanUiCode -split "\r?\n"
                for ($uiLi = 0; $uiLi -lt $uiLines.Count; $uiLi++) {
                    $uiLine = $uiLines[$uiLi]
                    if ([string]::IsNullOrWhiteSpace($uiLine)) { continue }
                    foreach ($target in $uiForbiddenTargets) {
                        if ($target.Regex.IsMatch($uiLine)) {
                            Add-Violation -List $violations -Check "checkC_uiContractBoundary" -RuleId "UI_FORBIDDEN_IMPORT" -SourceType "REPO" -Path $relPath -Line ($uiLi + 1) -RedactedMatch $target.Name -Detail ("UI layer references forbidden dependency: " + $target.Name)
                        }
                    }
                }
            }
        }
    }

    # APK Scan (when -ApkPath exists)
    if ($apkExists) {
        $tempApkDir = Join-Path ([System.IO.Path]::GetTempPath()) ("examiq_apk_" + [System.Guid]::NewGuid().ToString("N"))
        try {
            [System.IO.Compression.ZipFile]::ExtractToDirectory($resolvedApkPath, $tempApkDir)

            # Check (d) APK offline asset dirs
            foreach ($reqSub in @("fonts", "audio", "images", "vault")) {
                $apkAssetSub = Join-Path $tempApkDir ("assets\" + $reqSub)
                if (-not (Test-Path -LiteralPath $apkAssetSub -PathType Container)) {
                    Add-Violation -List $violations -Check "checkD_offlineAssetsAndCdn" -RuleId "APK_MISSING_OFFLINE_ASSET_DIR" -SourceType "APK" -Path ("assets/" + $reqSub) -Line 0 -RedactedMatch "N/A" -Detail "APK missing required offline asset directory 'assets/$reqSub'"
                } else {
                    $nonEmpty = @([System.IO.Directory]::EnumerateFiles($apkAssetSub, "*", [System.IO.SearchOption]::AllDirectories) | Where-Object { ([System.IO.FileInfo]::new($_)).Length -gt 0 })
                    if ($nonEmpty.Count -eq 0) {
                        Add-Violation -List $violations -Check "checkD_offlineAssetsAndCdn" -RuleId "APK_EMPTY_OFFLINE_ASSET_DIR" -SourceType "APK" -Path ("assets/" + $reqSub) -Line 0 -RedactedMatch "N/A" -Detail "APK offline asset directory 'assets/$reqSub' has no non-empty files"
                    }
                }
            }

            $apkFiles = [System.IO.Directory]::EnumerateFiles($tempApkDir, "*", [System.IO.SearchOption]::AllDirectories)
            foreach ($apkFile in $apkFiles) {
                $entryRel = $apkFile.Substring($tempApkDir.Length).TrimStart('\', '/') -replace '\\', '/'
                $entryName = [System.IO.Path]::GetFileName($apkFile)
                $entryExt = [System.IO.Path]::GetExtension($apkFile)

                $isDex = $entryName -match '^classes\d*\.dex$'
                $isManifestOrArsc = ($entryRel -ieq "AndroidManifest.xml") -or ($entryRel -ieq "resources.arsc")
                $isAssetsOrRes = ($entryRel -match '^(assets|res)/')

                if (-not ($isDex -or $isManifestOrArsc -or $isAssetsOrRes)) { continue }
                if (-not $isDex -and -not $isManifestOrArsc -and $binarySkipExtensions.Contains($entryExt)) { continue }

                $scannedApkEntries++
                $bytes = [System.IO.File]::ReadAllBytes($apkFile)
                if ($bytes.Length -eq 0) { continue }

                if ($isDex) {
                    $seenDex = [System.Collections.Generic.HashSet[string]]::new()
                    $candidateStrings = [System.Collections.Generic.List[string]]::new()
                    foreach ($ds in (Extract-DexStrings -Bytes $bytes)) { $candidateStrings.Add($ds) }
                    foreach ($bs in (Extract-BinaryPrintableStrings -Bytes $bytes)) { $candidateStrings.Add($bs) }

                    foreach ($cs in $candidateStrings) {
                        foreach ($rule in $secretRules) {
                            foreach ($m in $rule.Regex.Matches($cs)) {
                                $secretPart = if ($m.Groups.Count -gt 1 -and -not [string]::IsNullOrEmpty($m.Groups[1].Value)) { $m.Groups[1].Value } else { $m.Value }
                                $redacted = Format-RedactedMatch -Raw $secretPart
                                $dedup = $rule.RuleId + "|" + $redacted
                                if ($seenDex.Add($dedup)) {
                                    Add-Violation -List $violations -Check "checkA_secrets" -RuleId $rule.RuleId -SourceType "APK" -Path $entryRel -Line 0 -RedactedMatch $redacted -Detail "Secret pattern detected in APK DEX bytecode/strings"
                                }
                            }
                        }
                        if ($googleFontsRegex.IsMatch($cs)) {
                            if ($seenDex.Add("GOOGLE_FONTS_CDN_URL|cdn")) {
                                Add-Violation -List $violations -Check "checkD_offlineAssetsAndCdn" -RuleId "GOOGLE_FONTS_CDN_URL" -SourceType "APK" -Path $entryRel -Line 0 -RedactedMatch "fonts.googleapis/gstatic" -Detail "Forbidden Google Fonts CDN URL in APK DEX"
                            }
                        }
                    }
                    continue
                }

                # AndroidManifest.xml, resources.arsc, assets/**, res/**
                $isPlainTextApkEntry = $apkTextExtensions.Contains($entryExt) -and (-not (Test-HasNullByteInPrefix -Bytes $bytes))
                if ($isPlainTextApkEntry) {
                    $entryText = [System.Text.Encoding]::UTF8.GetString($bytes)
                    $entryLines = $entryText -split "\r?\n"
                    for ($li = 0; $li -lt $entryLines.Count; $li++) {
                        $ln = $entryLines[$li]
                        if ([string]::IsNullOrEmpty($ln)) { continue }
                        foreach ($rule in $secretRules) {
                            if ($rule.ApkOnly) { continue }
                            foreach ($m in $rule.Regex.Matches($ln)) {
                                $secretPart = if ($m.Groups.Count -gt 1 -and -not [string]::IsNullOrEmpty($m.Groups[1].Value)) { $m.Groups[1].Value } else { $m.Value }
                                $redacted = Format-RedactedMatch -Raw $secretPart
                                Add-Violation -List $violations -Check "checkA_secrets" -RuleId $rule.RuleId -SourceType "APK" -Path $entryRel -Line ($li + 1) -RedactedMatch $redacted -Detail "Secret pattern detected in APK text asset/resource"
                            }
                        }
                        if ($googleFontsRegex.IsMatch($ln)) {
                            Add-Violation -List $violations -Check "checkD_offlineAssetsAndCdn" -RuleId "GOOGLE_FONTS_CDN_URL" -SourceType "APK" -Path $entryRel -Line ($li + 1) -RedactedMatch "fonts.googleapis/gstatic" -Detail "Forbidden Google Fonts CDN URL in APK text asset/resource"
                        }
                    }
                } else {
                    $seenBinApk = [System.Collections.Generic.HashSet[string]]::new()
                    foreach ($bs in (Extract-BinaryPrintableStrings -Bytes $bytes)) {
                        foreach ($rule in $secretRules) {
                            foreach ($m in $rule.Regex.Matches($bs)) {
                                $secretPart = if ($m.Groups.Count -gt 1 -and -not [string]::IsNullOrEmpty($m.Groups[1].Value)) { $m.Groups[1].Value } else { $m.Value }
                                $redacted = Format-RedactedMatch -Raw $secretPart
                                $dedup = $rule.RuleId + "|" + $redacted
                                if ($seenBinApk.Add($dedup)) {
                                    Add-Violation -List $violations -Check "checkA_secrets" -RuleId $rule.RuleId -SourceType "APK" -Path $entryRel -Line 0 -RedactedMatch $redacted -Detail "Secret pattern detected in compiled APK binary resource"
                                }
                            }
                        }
                        if ($googleFontsRegex.IsMatch($bs)) {
                            if ($seenBinApk.Add("GOOGLE_FONTS_CDN_URL|cdn")) {
                                Add-Violation -List $violations -Check "checkD_offlineAssetsAndCdn" -RuleId "GOOGLE_FONTS_CDN_URL" -SourceType "APK" -Path $entryRel -Line 0 -RedactedMatch "fonts.googleapis/gstatic" -Detail "Forbidden Google Fonts CDN URL in compiled APK binary resource"
                            }
                        }
                    }
                }
            }
        } finally {
            if (Test-Path -LiteralPath $tempApkDir) {
                Remove-Item -LiteralPath $tempApkDir -Recurse -Force -ErrorAction SilentlyContinue
            }
        }
    }

    $cA = @($violations | Where-Object { $_.check -eq "checkA_secrets" }).Count
    $cB = @($violations | Where-Object { $_.check -eq "checkB_plaintextLogging" }).Count
    $cC = @($violations | Where-Object { $_.check -eq "checkC_uiContractBoundary" }).Count
    $cD = @($violations | Where-Object { $_.check -eq "checkD_offlineAssetsAndCdn" }).Count

    $passed = ($violations.Count -eq 0)
    $exitCode = if ($passed) { 0 } else { 1 }

    $reportObj = [ordered]@{
        schemaVersion = "1.0"
        timestampUtc  = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
        repoRoot      = $resolvedRepoRoot
        apkPath       = $resolvedApkPath
        passed        = $passed
        exitCode      = $exitCode
        summary       = [ordered]@{
            scannedRepoFiles       = $scannedRepoFiles
            scannedApkEntries      = $scannedApkEntries
            canaryAllowlistedCount = $canaryAllowlistedCount
            violationCount         = $violations.Count
        }
        checks        = [ordered]@{
            checkA_secrets             = [ordered]@{ status = $(if ($cA -eq 0) { "PASS" } else { "FAIL" }); violationCount = $cA }
            checkB_plaintextLogging    = [ordered]@{ status = $(if ($cB -eq 0) { "PASS" } else { "FAIL" }); violationCount = $cB }
            checkC_uiContractBoundary  = [ordered]@{ status = $(if ($cC -eq 0) { "PASS" } else { "FAIL" }); violationCount = $cC }
            checkD_offlineAssetsAndCdn = [ordered]@{ status = $(if ($cD -eq 0) { "PASS" } else { "FAIL" }); assetDirMode = $assetDirMode; violationCount = $cD }
        }
        violations    = @($violations.ToArray())
    }

    if (-not [string]::IsNullOrWhiteSpace($ReportPath)) {
        $reportParent = [System.IO.Path]::GetDirectoryName($ReportPath)
        if (-not [string]::IsNullOrWhiteSpace($reportParent) -and -not (Test-Path -LiteralPath $reportParent)) {
            [void][System.IO.Directory]::CreateDirectory($reportParent)
        }
        $useMarkdown = ($ReportFormat -eq "Markdown") -or (($ReportFormat -eq "Auto") -and ($ReportPath -match '\.(md|markdown)$'))
        if ($useMarkdown) {
            $md = New-Object System.Text.StringBuilder
            [void]$md.AppendLine("# Static Security & APK Audit Report")
            [void]$md.AppendLine("")
            [void]$md.AppendLine("- **Timestamp (UTC)**: $($reportObj.timestampUtc)")
            [void]$md.AppendLine("- **Repo Root**: ``$resolvedRepoRoot``")
            [void]$md.AppendLine("- **APK Path**: ``$resolvedApkPath``")
            [void]$md.AppendLine("- **Result**: $(if ($passed) { 'PASS' } else { 'FAIL' }) (exit code $exitCode)")
            [void]$md.AppendLine("- **Scanned**: $scannedRepoFiles repo files, $scannedApkEntries APK entries ($canaryAllowlistedCount canary allowlisted)")
            [void]$md.AppendLine("")
            [void]$md.AppendLine("## Checks")
            [void]$md.AppendLine("| Check | Status | Violations |")
            [void]$md.AppendLine("|---|---|---|")
            [void]$md.AppendLine("| Check A: Secrets | $($reportObj.checks.checkA_secrets.status) | $cA |")
            [void]$md.AppendLine("| Check B: Plaintext Logging | $($reportObj.checks.checkB_plaintextLogging.status) | $cB |")
            [void]$md.AppendLine("| Check C: UI Contract Boundary | $($reportObj.checks.checkC_uiContractBoundary.status) | $cC |")
            [void]$md.AppendLine("| Check D: Offline Assets & CDN ($assetDirMode) | $($reportObj.checks.checkD_offlineAssetsAndCdn.status) | $cD |")
            [void]$md.AppendLine("")
            if ($violations.Count -gt 0) {
                [void]$md.AppendLine("## Violations")
                [void]$md.AppendLine("| Check | Rule ID | Source | Path | Line | Redacted | Detail |")
                [void]$md.AppendLine("|---|---|---|---|---|---|---|")
                foreach ($v in $violations) {
                    [void]$md.AppendLine("| $($v.check) | $($v.ruleId) | $($v.sourceType) | $($v.path) | $($v.line) | $($v.redactedMatch) | $($v.detail) |")
                }
            }
            [System.IO.File]::WriteAllText($ReportPath, $md.ToString(), $utf8NoBom)
        } else {
            $json = $reportObj | ConvertTo-Json -Depth 10
            [System.IO.File]::WriteAllText($ReportPath, $json, $utf8NoBom)
        }
    }

    Write-Output ("OVERALL: " + $(if ($passed) { "PASS" } else { "FAIL" }) + " | Violations=" + $violations.Count + " | RepoFiles=" + $scannedRepoFiles + " | ApkEntries=" + $scannedApkEntries + " | CanaryAllowlisted=" + $canaryAllowlistedCount)
    Write-Output ("  Check A (Secrets): $($reportObj.checks.checkA_secrets.status) ($cA)")
    Write-Output ("  Check B (Plaintext Logging): $($reportObj.checks.checkB_plaintextLogging.status) ($cB)")
    Write-Output ("  Check C (UI Contract Boundary): $($reportObj.checks.checkC_uiContractBoundary.status) ($cC)")
    Write-Output ("  Check D (Offline Assets & CDN [$assetDirMode]): $($reportObj.checks.checkD_offlineAssetsAndCdn.status) ($cD)")
    foreach ($v in $violations) {
        Write-Output ("  [VIOLATION] $($v.ruleId) ($($v.sourceType)) $($v.path):$($v.line) [$($v.redactedMatch)] - $($v.detail)")
    }

    exit $exitCode
} catch {
    Write-Error ("FATAL: " + $_.Exception.Message)
    exit 1
}

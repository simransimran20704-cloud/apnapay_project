param(
    [string]$OutputPath = (Join-Path (Split-Path $PSScriptRoot -Parent) 'ApnyPay-Team-Share.zip')
)

$ErrorActionPreference = 'Stop'
$rootDir = $PSScriptRoot.TrimEnd('\')
$stagingDir = Join-Path $env:TEMP ("apnypay-team-stage-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))

Write-Host "Preparing secret-free team ZIP..." -ForegroundColor Cyan
Write-Host "Source: $rootDir" -ForegroundColor DarkGray
Write-Host "Output: $OutputPath" -ForegroundColor DarkGray

# Directories excluded from the shared ZIP (junction aliases, build artifacts, secrets, DB backups, logs)
$excludedDirs = @(
    '.git',
    'node_modules',
    'target',
    'dist',
    'logs',
    'backups',
    '.expo',
    '.vite',
    '.idea'
)

# Relative top-level paths excluded to avoid duplicating junction folders or local embedded DBs
$excludedRelPrefixes = @(
    'api-gateway\',
    'auth-service\',
    'customer-service\data\'
)

# Exact filenames / patterns NEVER allowed inside the team ZIP
$excludedFilePatterns = @(
    '^\.env$',
    '^\.env\.local$',
    '^\.env\.(development|staging|production)$',
    '^application-local\.properties$',
    '\.sql$',
    '\.mv\.db$',
    '\.lock\.db$',
    '\.log$',
    '\.pem$',
    '\.key$',
    '\.jks$',
    '\.p12$',
    '\.zip$'
)

function Test-ExcludedPath([string]$RelPath) {
    $norm = $RelPath.Replace('/', '\').TrimStart('\')
    foreach ($prefix in $excludedRelPrefixes) {
        if ($norm.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
            return $true
        }
    }
    $parts = $norm.Split('\')
    foreach ($part in $parts) {
        if ($excludedDirs -contains $part) {
            return $true
        }
    }
    return $false
}

function Test-ExcludedFile([string]$FileName) {
    foreach ($pattern in $excludedFilePatterns) {
        if ($FileName -match $pattern) {
            return $true
        }
    }
    return $false
}

try {
    New-Item -ItemType Directory -Force -Path $stagingDir | Out-Null

    $allFiles = Get-ChildItem -Path $rootDir -Recurse -File -Force
    $copied = 0
    foreach ($file in $allFiles) {
        $rel = $file.FullName.Substring($rootDir.Length).TrimStart('\')
        if (Test-ExcludedPath $rel) { continue }
        if (Test-ExcludedFile $file.Name) { continue }

        $dest = Join-Path $stagingDir $rel
        $destParent = Split-Path $dest -Parent
        if (-not (Test-Path $destParent)) {
            New-Item -ItemType Directory -Force -Path $destParent | Out-Null
        }
        Copy-Item -LiteralPath $file.FullName -Destination $dest -Force
        $copied++
    }

    if (Test-Path $OutputPath) {
        Remove-Item -LiteralPath $OutputPath -Force
    }
    $outParent = Split-Path $OutputPath -Parent
    if ($outParent -and -not (Test-Path $outParent)) {
        New-Item -ItemType Directory -Force -Path $outParent | Out-Null
    }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::CreateFromDirectory($stagingDir, $OutputPath)

    # Safety verification scan on generated archive entries
    $zip = [System.IO.Compression.ZipFile]::OpenRead($OutputPath)
    try {
        $forbiddenHits = @()
        foreach ($entry in $zip.Entries) {
            $name = [System.IO.Path]::GetFileName($entry.FullName)
            if (-not $name) { continue }
            if (Test-ExcludedFile $name) {
                $forbiddenHits += $entry.FullName
            }
        }
    } finally {
        $zip.Dispose()
    }

    if ($forbiddenHits.Count -gt 0) {
        Remove-Item -LiteralPath $OutputPath -Force -ErrorAction SilentlyContinue
        Write-Host "[ABORT] Forbidden secret/backup files detected in ZIP:" -ForegroundColor Red
        $forbiddenHits | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
        exit 1
    }

    Write-Host "ZIP created successfully ($copied files, 0 secrets/backups detected): $OutputPath" -ForegroundColor Green
} finally {
    if (Test-Path $stagingDir) {
        Remove-Item -LiteralPath $stagingDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

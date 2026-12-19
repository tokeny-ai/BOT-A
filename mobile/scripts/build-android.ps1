param([string]$Origin = 'http://127.0.0.1:8787')
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    if (-not (Test-Path -LiteralPath 'node_modules\.bin\react-native.cmd')) {
        npm.cmd ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
    }
    node.exe scripts/endpoint.cjs $Origin
    if ($LASTEXITCODE -ne 0) { throw 'Invalid origin' }
    $localOnly = $Origin.TrimEnd('/') -eq 'http://127.0.0.1:8787'
    if (-not $localOnly -and -not (Test-Path -LiteralPath 'android\personal.properties')) {
        node.exe scripts/signing.cjs
        if ($LASTEXITCODE -ne 0) { throw 'Signing initialization failed' }
    }
    if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
    Push-Location android
    try {
        .\gradlew.bat :app:assembleRelease --max-workers=4
        if ($LASTEXITCODE -ne 0) { throw 'Gradle build failed' }
        $name = if ($localOnly) { 'local' } else { 'cloud' }
        Copy-Item -LiteralPath 'app\build\outputs\apk\release\app-release.apk' -Destination "..\..\BOT-A-$name.apk"
    } finally { Pop-Location }
} finally { Pop-Location }

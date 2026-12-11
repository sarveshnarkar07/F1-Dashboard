# Starts the Rust API and the Vite dev server together.
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Push-Location $root

Write-Host "Starting f1-api on 127.0.0.1:8787 ..."
$api = Start-Process -FilePath "cargo" -ArgumentList "run", "-p", "f1-api" -NoNewWindow -PassThru

try {
    Push-Location (Join-Path $root "apps\web")
    pnpm dev
} finally {
    Pop-Location
    if (-not $api.HasExited) {
        Stop-Process -Id $api.Id -Force
    }
    Write-Host "Stopped f1-api."
    Pop-Location
}

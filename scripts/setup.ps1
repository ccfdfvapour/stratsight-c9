$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
Push-Location -LiteralPath $projectRoot
try {
    python -m venv .venv
    if ($LASTEXITCODE -ne 0) { throw 'Could not create .venv with Python 3.10+.' }
    & .\.venv\Scripts\python.exe -m pip install -r backend\requirements-lock.txt
    if ($LASTEXITCODE -ne 0) { throw 'Python dependency installation failed.' }
    Push-Location -LiteralPath (Join-Path $projectRoot 'frontend')
    try {
        npm ci --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
    } finally { Pop-Location }
    Write-Output 'Setup complete. Run: .\.venv\Scripts\python.exe run.py'
} finally { Pop-Location }

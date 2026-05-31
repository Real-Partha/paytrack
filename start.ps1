# PayTrack - Start Script (PowerShell)
# Run this from the project root: .\start.ps1

Write-Host ""
Write-Host "╔══════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║        PayTrack - Payment Assistant  ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

# Check Python
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Host "❌ Python not found. Please install Python 3.10+" -ForegroundColor Red
    exit 1
}

# Check Node
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "❌ Node.js not found. Please install Node.js 18+" -ForegroundColor Red
    exit 1
}

# Install backend deps if needed
$backendDir = Join-Path $PSScriptRoot "backend"
if (-not (Test-Path (Join-Path $backendDir "venv"))) {
    Write-Host "📦 Setting up Python virtual environment..." -ForegroundColor Yellow
    python -m venv (Join-Path $backendDir "venv")
    & (Join-Path $backendDir "venv\Scripts\pip.exe") install -r (Join-Path $backendDir "requirements.txt") -q
    Write-Host "✅ Backend dependencies installed" -ForegroundColor Green
}

# Install frontend deps if needed
$frontendDir = Join-Path $PSScriptRoot "frontend"
if (-not (Test-Path (Join-Path $frontendDir "node_modules"))) {
    Write-Host "📦 Installing frontend dependencies..." -ForegroundColor Yellow
    Push-Location $frontendDir
    npm install --silent
    Pop-Location
    Write-Host "✅ Frontend dependencies installed" -ForegroundColor Green
}

Write-Host ""
Write-Host "🚀 Starting PayTrack..." -ForegroundColor Green
Write-Host "   Backend  → http://localhost:8000" -ForegroundColor Cyan
Write-Host "   Frontend → http://localhost:3000" -ForegroundColor Cyan
Write-Host ""
Write-Host "Press Ctrl+C to stop" -ForegroundColor Gray
Write-Host ""

# Start backend in background
$backendPython = Join-Path $backendDir "venv\Scripts\python.exe"
$backendJob = Start-Job -ScriptBlock {
    param($dir, $python)
    Set-Location $dir
    & $python -m uvicorn main:app --reload --port 8000
} -ArgumentList $backendDir, $backendPython

# Start frontend
Push-Location $frontendDir
npm run dev
Pop-Location

# Cleanup
Stop-Job $backendJob
Remove-Job $backendJob

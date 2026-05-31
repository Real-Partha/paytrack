# PayTrack - First-time Setup Script
Write-Host ""
Write-Host "╔══════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║     PayTrack - One-time Setup        ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

$backendDir = Join-Path $PSScriptRoot "backend"
$frontendDir = Join-Path $PSScriptRoot "frontend"

# Backend setup
Write-Host "🐍 Setting up Python backend..." -ForegroundColor Yellow
Push-Location $backendDir

if (Test-Path "venv") {
    Write-Host "   Virtual env already exists, updating packages..." -ForegroundColor Gray
} else {
    python -m venv venv
}

& ".\venv\Scripts\pip.exe" install -r requirements.txt
Write-Host "✅ Backend ready" -ForegroundColor Green
Pop-Location

# Frontend setup
Write-Host ""
Write-Host "⚛️  Setting up Next.js frontend..." -ForegroundColor Yellow
Push-Location $frontendDir
npm install
Write-Host "✅ Frontend ready" -ForegroundColor Green
Pop-Location

Write-Host ""
Write-Host "╔══════════════════════════════════════╗" -ForegroundColor Green
Write-Host "║         Setup Complete! 🎉           ║" -ForegroundColor Green
Write-Host "╚══════════════════════════════════════╝" -ForegroundColor Green
Write-Host ""
Write-Host "To start the app, run:" -ForegroundColor White
Write-Host "  .\start.ps1" -ForegroundColor Cyan
Write-Host ""
Write-Host "Or start manually:" -ForegroundColor White
Write-Host "  Backend:  cd backend && .\venv\Scripts\uvicorn main:app --reload" -ForegroundColor Gray
Write-Host "  Frontend: cd frontend && npm run dev" -ForegroundColor Gray
Write-Host ""

# AutoOps Demo Crash Trigger — Windows PowerShell
# Double-click this file OR run: powershell -ExecutionPolicy Bypass -File crash_demo.ps1

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "   AutoOps Demo Crash Trigger" -ForegroundColor Cyan  
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check crashy-demo is running
$container = docker ps --filter "name=crashy-demo" --format "{{.Names}}" 2>$null
if (-not $container) {
    Write-Host "ERROR: crashy-demo is not running!" -ForegroundColor Red
    Write-Host ""
    Write-Host "Start it first:" -ForegroundColor Yellow
    Write-Host "  docker run -d --name crashy-demo -p 4000:4000 autoops-crashy-demo" -ForegroundColor White
    Write-Host ""
    Write-Host "Or from the autoops folder run:" -ForegroundColor Yellow
    Write-Host "  docker-compose -f targets/crashy-app/docker-compose.yml up -d --build" -ForegroundColor White
    Write-Host ""
    Read-Host "Press Enter to exit"
    exit
}

Write-Host "crashy-demo is running. Triggering crash now..." -ForegroundColor Green
Write-Host ""
Write-Host "Watch the dashboard at: http://localhost:5173" -ForegroundColor Yellow
Write-Host ""

# Trigger the crash via the /crash endpoint
try {
    $response = Invoke-WebRequest -Uri "http://localhost:4000/crash" -TimeoutSec 3 -ErrorAction Stop
    Write-Host "Crash triggered via HTTP endpoint!" -ForegroundColor Red
} catch {
    # The crash may have killed the server before responding — that's fine
    Write-Host "Crash triggered! (server stopped responding — expected)" -ForegroundColor Red
}

Write-Host ""
Write-Host "What to watch on the dashboard:" -ForegroundColor Cyan
Write-Host "  1. crashy-demo card turns RED" -ForegroundColor White
Write-Host "  2. Progress bar appears: Detected -> Diagnosing -> Fixing -> Healed" -ForegroundColor White
Write-Host "  3. AI explanation appears in plain English" -ForegroundColor White
Write-Host "  4. Card turns GREEN with Healed! banner" -ForegroundColor White
Write-Host ""
Write-Host "If container doesn't restart automatically, run:" -ForegroundColor Yellow
Write-Host "  reset_demo.ps1" -ForegroundColor White
Write-Host ""
Read-Host "Press Enter to exit"

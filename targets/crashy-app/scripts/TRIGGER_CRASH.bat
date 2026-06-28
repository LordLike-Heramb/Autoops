@echo off
echo.
echo ========================================
echo    AutoOps Demo Crash Trigger
echo ========================================
echo.
echo Checking if crashy-demo is running...
docker ps --filter "name=crashy-demo" --format "{{.Names}}" | findstr "crashy-demo" >nul
if errorlevel 1 (
    echo.
    echo ERROR: crashy-demo is not running!
    echo.
    echo Run this command first:
    echo   docker-compose -f targets/crashy-app/docker-compose.yml up -d --build
    echo.
    pause
    exit /b
)

echo crashy-demo is running!
echo.
echo Triggering app crash now...
echo Watch the dashboard: http://localhost:5173
echo.
curl -s --max-time 3 http://localhost:4000/crash >nul 2>&1
echo Crash triggered! The app threw an unhandled error and stopped.
echo.
echo What you will see on the dashboard:
echo   1. Red pulsing border on crashy-demo card
echo   2. Progress bar: Detected - Diagnosing - Fixing - Healed
echo   3. AI explanation in plain English
echo   4. Green card with Healed! banner
echo.
pause

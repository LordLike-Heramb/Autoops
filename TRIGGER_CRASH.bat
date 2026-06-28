@echo off
echo.
echo ============================================================
echo    AutoOps Demo — Trigger App Crash
echo ============================================================
echo.
echo This will crash the demo app so AutoOps can heal it.
echo Make sure the dashboard is open: http://localhost:5173
echo.

REM Check crashy-demo is running
docker ps --filter "name=crashy-demo" --format "{{.Names}}" | findstr "crashy-demo" >nul
if errorlevel 1 (
    echo ERROR: The demo app is not running!
    echo.
    echo Run START_AUTOOPS.bat first, wait for it to fully start,
    echo then try this again.
    echo.
    pause
    exit /b
)

echo Demo app is running. Triggering crash in 3 seconds...
echo Watch the dashboard at http://localhost:5173
echo.
timeout /t 3 /nobreak >nul

REM Trigger crash via the /crash HTTP endpoint
curl -s --max-time 3 http://localhost:4000/crash >nul 2>&1

echo.
echo CRASH TRIGGERED!
echo.
echo What you should see on the dashboard now:
echo.
echo  [1] crashy-demo card turns RED with pulsing border
echo  [2] A progress bar appears at the top of the page showing:
echo       Crash Detected - Searching KB - AI Diagnosing - Deciding Fix - Applying Fix - Checking Recovery
echo  [3] The AI explanation appears: why the app crashed
echo  [4] The container restarts automatically
echo  [5] Card turns GREEN with "Healed!" banner
echo  [6] Progress bar shows 100%% Complete
echo.
echo After the demo, run RESET_DEMO.bat to start fresh.
echo.
pause

@echo off
echo.
echo ============================================================
echo    AutoOps Demo — Trigger Out of Memory (OOM) Crash
echo ============================================================
echo.
echo This will simulate an Out of Memory (OOM) kill on the demo app.
echo Ensure your dashboard is open: http://localhost:5173
echo.

REM Check crashy-demo is running
docker ps --filter "name=crashy-demo" --format "{{.Names}}" | findstr "crashy-demo" >nul
if errorlevel 1 (
    echo ERROR: The demo app (crashy-demo) is not running!
    echo.
    echo Run START_AUTOOPS.bat first, wait for it to fully start,
    echo then try this again.
    echo.
    pause
    exit /b
)

echo Demo app is running. Triggering OOM crash in 3 seconds...
echo Watch the dashboard at http://localhost:5173
echo.
timeout /t 3 /nobreak >nul

REM Trigger OOM crash via HTTP endpoint
curl -s --max-time 5 http://localhost:4000/crash/oom

echo.
echo ============================================================
echo OOM CRASH TRIGGERED! (Exit code 137 / Heap limit reached)
echo ============================================================
echo.
echo What you should see on the dashboard:
echo.
echo  [1] crashy-demo card turns RED with an incident notification
echo  [2] Incident lifecycle progresses:
echo       Detected -> Searching KB -> AI Diagnosing -> Remediation -> Recovery
echo  [3] AI Diagnosis explains JavaScript heap limit exhaustion / OOM
echo  [4] Remediation action applied automatically
echo  [5] Card turns GREEN upon successful recovery
echo.
echo After the incident resolves, you can run RESET_DEMO.bat to reset state if needed.
echo.
pause

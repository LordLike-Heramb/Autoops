@echo off
echo.
echo ============================================================
echo    AutoOps Demo — Trigger Human-in-the-Loop Crash
echo ============================================================
echo.
echo This scenario triggers a crash (Port Conflict / Config issue)
echo that requires HIGH-RISK intervention or has low confidence,
echo pausing the AI pipeline to request SRE approval on the dashboard!
echo.
echo Make sure your dashboard is open: http://localhost:5173
echo.

REM Check crashy-demo is running
docker ps --filter "name=crashy-demo" --format "{{.Names}}" | findstr "crashy-demo" >nul
if errorlevel 1 (
    echo ERROR: crashy-demo is not running!
    echo.
    echo Run START_AUTOOPS.bat first, wait for it to fully start,
    echo then try this again.
    echo.
    pause
    exit /b
)

echo Demo app is running. Triggering high-risk crash in 3 seconds...
echo Watch the dashboard at http://localhost:5173
echo.
timeout /t 3 /nobreak >nul

REM Trigger Port Conflict crash endpoint
curl -s --max-time 5 http://localhost:4000/crash/port

echo.
echo ============================================================
echo HIGH-RISK CRASH TRIGGERED!
echo ============================================================
echo.
echo What will happen on http://localhost:5173 :
echo.
echo  [1] Crash Detected -> AI Agent performs RAG lookup in ChromaDB
echo  [2] High-risk action identified (e.g., stopping conflicting processes)
echo  [3] The Orange "APPROVAL REQUIRED" modal pops up with:
echo       - Proposed Command
echo       - Risk Level (HIGH)
echo       - 60-second Countdown Timer
echo       - [Approve] / [Reject] / [Edit Command] buttons
echo  [4] Click "Approve" on the dashboard to execute the remediation!
echo.
pause

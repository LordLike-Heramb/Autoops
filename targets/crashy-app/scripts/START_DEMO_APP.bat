@echo off
echo.
echo ========================================
echo    AutoOps Demo App Starter
echo ========================================
echo.
echo Building and starting crashy-demo...
echo This is the app that AutoOps will watch and heal.
echo.
docker stop crashy-demo >nul 2>&1
docker rm crashy-demo >nul 2>&1
docker-compose -f targets/crashy-app/docker-compose.yml up -d --build
echo.
echo crashy-demo is now running on http://localhost:4000
echo.
echo Next step: open the dashboard at http://localhost:5173
echo Then run TRIGGER_CRASH.bat to simulate a crash!
echo.
pause

@echo off
echo.
echo ========================================
echo    AutoOps Demo Reset
echo ========================================
echo.
echo Stopping crashy-demo if running...
docker stop crashy-demo >nul 2>&1
docker rm crashy-demo >nul 2>&1
echo.
echo Starting crashy-demo fresh and healthy...
docker-compose -f targets/crashy-app/docker-compose.yml up -d --build
echo.
echo Done! crashy-demo is running healthy on http://localhost:4000
echo Dashboard: http://localhost:5173
echo.
pause

@echo off
echo.
echo ============================================================
echo    AutoOps Demo — Reset Demo App
echo ============================================================
echo.
echo Restarting crashy-demo in healthy state...
echo.
docker restart crashy-demo
echo.
echo Done! crashy-demo is healthy again.
echo Dashboard: http://localhost:5173
echo.
echo You can now trigger another crash with TRIGGER_CRASH.bat
echo.
pause

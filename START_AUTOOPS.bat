@echo off
echo.
echo ============================================================
echo    AutoOps — Self-Healing DevOps Platform
echo    Starting all services...
echo ============================================================
echo.

REM Check if .env exists
if not exist ".env" (
    echo Creating .env from template...
    copy .env.example .env
    echo.
    echo IMPORTANT: Open .env and set JWT_SECRET to any long password
    echo Example: JWT_SECRET=autoops_rcpatel_secret_key_2026_project
    echo.
    notepad .env
    echo.
    echo Close Notepad when done, then press any key to continue...
    pause
)

echo Starting all Docker services...
echo This includes: Dashboard, Gateway, AI Service, MongoDB, ChromaDB, Ollama, Demo App
echo.
echo FIRST TIME: Ollama will download the AI model (2 GB) — takes 10-20 minutes
echo AFTER THAT: Starts in about 30 seconds
echo.
docker-compose up --build

pause

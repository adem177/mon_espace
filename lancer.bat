@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo   Mon espace - lancement du serveur local...
echo   Ouvrez http://localhost:8080 dans votre navigateur.
echo   (Ctrl+C pour arreter)
echo.
start "" "http://localhost:8080"
node server.js

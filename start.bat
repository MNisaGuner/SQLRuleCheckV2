@echo off
chcp 65001 >nul
echo.
echo  SQL Kural Denetleyici baslatiliyor...
echo  http://localhost:3000
echo.
cd /d "%~dp0"
node server.js
pause

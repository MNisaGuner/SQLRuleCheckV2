@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo  SQL Kural Denetleyici baslatiliyor...
echo.

if not exist "node_modules\" (
  echo  Paketler yukleniyor, bir dakika...
  npm install
  echo.
)

start "" "http://localhost:3000"
node server.js
pause

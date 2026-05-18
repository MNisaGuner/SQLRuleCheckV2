@echo off
chcp 65001 >nul
echo.
echo  Node.js bagimliliklari yukleniyor...
echo.
cd /d "%~dp0"
npm install
echo.
echo  Kurulum tamamlandi! start.bat ile calistirabilirsiniz.
pause

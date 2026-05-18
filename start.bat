@echo off
chcp 65001 >nul
echo.
echo  SQL Kural Denetleyici baslatiliyor...
echo  http://localhost:8000
echo.
cd /d "%~dp0"
python main.py
pause

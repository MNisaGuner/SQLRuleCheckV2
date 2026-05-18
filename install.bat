@echo off
chcp 65001 >nul
echo.
echo  Gerekli Python paketleri yukleniyor...
echo.
cd /d "%~dp0"
pip install -r requirements.txt
echo.
echo  Kurulum tamamlandi! start.bat ile uygulamayi calistirabilirsiniz.
pause

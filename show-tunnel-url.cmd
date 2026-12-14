@echo off
chcp 65001 >nul
echo Текущий URL туннеля:
type "%~dp0tunnel-url.txt"
echo.
echo.
echo Пароль localtunnel (если спросит):
curl.exe -sS --max-time 10 https://loca.lt/mytunnelpassword
echo.
pause

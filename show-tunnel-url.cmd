@echo off
chcp 65001 >nul
echo Текущая ссылка туннеля:
type "C:\stroymat\tunnel-url.txt"
echo.
echo.
echo Пароль localtunnel (если спросит):
curl.exe -sS --max-time 10 https://loca.lt/mytunnelpassword
echo.
pause

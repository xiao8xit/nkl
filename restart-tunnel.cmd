@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "C:\stroymat\restart-tunnel-now.ps1"
pause

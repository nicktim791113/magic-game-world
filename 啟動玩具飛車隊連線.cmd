@echo off
setlocal
chcp 65001 >nul
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0games\toy-rally\server\start.ps1"
set "launchExit=%errorlevel%"
echo.
pause
exit /b %launchExit%

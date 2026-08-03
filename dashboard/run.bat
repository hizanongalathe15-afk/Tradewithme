@echo off
REM TradeLogger dashboard launcher — Windows. Double-click to run.
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo Node.js is not installed.
    echo Install it once from https://nodejs.org ^(LTS version^), then double-click this file again.
    pause
    exit /b 1
)

node server.js %*
pause

@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22 or newer, then reopen this launcher.
  pause
  exit /b 1
)
node app.mjs
pause

@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required.
  pause
  exit /b 1
)
node scripts\setup-env.js
if errorlevel 1 goto failed
node scripts\mysql-init.js
if errorlevel 1 goto failed
echo Database initialization completed.
pause
exit /b 0
:failed
echo Check .env and the MySQL service, then try again.
pause
exit /b 1

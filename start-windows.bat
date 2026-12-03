@echo off
setlocal
cd /d "%~dp0"
if not exist ".env" copy ".env.example" ".env" >nul
if not exist "node_modules" (
  echo Installing HandleScout dependencies...
  call npm install
  if errorlevel 1 exit /b 1
)
echo Starting HandleScout at http://127.0.0.1:5173
call npm run dev

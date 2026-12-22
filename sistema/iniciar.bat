@echo off
cd /d "%~dp0"
if not exist node_modules call npm install
rem Abre el navegador cuando el servidor ya tuvo tiempo de encender
start "" /min cmd /c "timeout /t 4 >nul & start http://localhost:3100"
npm start
pause

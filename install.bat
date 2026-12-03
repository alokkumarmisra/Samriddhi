@echo off
TITLE Samriddhi Travels TMS - Installation & PM2 Auto-Hosting Script
COLOR 0A

echo ========================================================
echo   SAMRIDDHI TRAVELS TMS - AUTOMATED SETUP & PM2 HOSTING
echo ========================================================
echo.

:: 1. Check for Administrator Privileges
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] WARNING: Not running as Administrator. Some global installs may prompt for elevation.
    echo.
)

:: 2. Check / Install Node.js
echo [*] Checking for Node.js...
node -v >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] Node.js not found! Downloading and installing Node.js LTS via winget...
    winget install OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements
    echo [*] Node.js installed. Please restart this script if npm is not recognized.
) else (
    echo [+] Node.js is already installed.
)

echo.
echo [*] Installing project dependencies...
call npm install --legacy-peer-deps

echo.
echo [*] Installing PM2 globally for background process management...
call npm install -g pm2

echo.
echo [*] Building application (Vite production client build)...
call npm run build

echo.
echo [*] Initializing SQLite database and prefilling sample data...
call npx tsx src/db/seed.ts

echo.
echo [*] Configuring and starting application with PM2...
call pm2 delete samriddhi-tms >nul 2>&1
call pm2 start server.ts --name "samriddhi-tms" --interpreter ./node_modules/.bin/tsx --env production
call pm2 save

echo.
echo ========================================================
echo   SETUP COMPLETED SUCCESSFULLY! APPLICATION IS RUNNING.
echo ========================================================
echo.
echo [i] Server is running in background via PM2 on http://localhost:3000
echo [i] Login with Owner / Super Admin email: alok@samriddhitravels.in (password: password123)
echo.
echo [*] Opening application in default browser...
timeout /t 2 >nul
start http://localhost:3000

pause

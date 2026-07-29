@echo off
title RetailX - Startup
echo ========================================
echo   RetailX - Retail Inventory Manager
echo ========================================
echo.
echo [INFO] Starting RetailX Backend...
cd /d "%~dp0backend"
if not exist node_modules (
    echo [INFO] Installing dependencies for the first time...
    call npm install
)
echo [INFO] Launching server...
start /b npm start
echo.
echo [OK] Backend started successfully!
echo.
echo RetailX is now running at http://localhost:3000
echo.
echo Press any key to open the application in your browser...
pause >nul
start msedge -inprivate http://localhost:3000
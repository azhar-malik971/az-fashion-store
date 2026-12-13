@echo off
title AZ Fashion Store - Starting...
cd /d "%~dp0"

echo ============================================
echo   AZ FASHION STORE
echo   Backend aur Frontend start ho rahe hain...
echo ============================================
echo.

echo [1/2] Backend start kar raha hoon (port 5000)...
start "AZ Backend - BAND MAT KARNA" cmd /k "cd /d "%~dp0backend" && npm install && npm run dev"

timeout /t 5 /nobreak >nul

echo [2/2] Frontend start kar raha hoon (port 5173)...
start "AZ Frontend - BAND MAT KARNA" cmd /k "cd /d "%~dp0frontend" && npm install && npm run dev"

timeout /t 8 /nobreak >nul

echo Browser khol raha hoon...
start http://localhost:5173

echo.
echo Ho gaya! Website browser mein khul jayegi.
echo NOTE: Jo 2 kaali windows khuli hain, unhein BAND MAT KARNA.
echo Website band karni ho to un dono windows ko band kar do.
echo.
pause

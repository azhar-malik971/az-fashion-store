@echo off
title AZ Fashion Store - Starting...
cd /d "%~dp0"

echo ============================================
echo   AZ FASHION STORE
echo ============================================
echo.
echo Purani band windows saaf kar raha hoon...
taskkill /IM node.exe /F >nul 2>&1
timeout /t 2 /nobreak >nul

echo [1/2] Backend start kar raha hoon...
start "AZ Backend - BAND MAT KARNA" cmd /k "cd /d "%~dp0backend" && npm run dev"

timeout /t 4 /nobreak >nul

echo [2/2] Frontend start kar raha hoon...
start "AZ Frontend - BAND MAT KARNA" cmd /k "cd /d "%~dp0frontend" && npm run dev"

timeout /t 6 /nobreak >nul

echo Browser khol raha hoon...
start http://localhost:5173

echo.
echo Ho gaya! Website browser mein khul jayegi.
echo Jo 2 kaali windows khuli hain, unhein BAND MAT KARNA.
echo.
pause

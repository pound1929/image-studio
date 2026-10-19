@echo off
setlocal
title Image Studio Service Launcher
cd /d "%~dp0"

set PORT=5173
set HOST=0.0.0.0
set LOG_FILE=%~dp0service.log

if /I "%~1"=="--bg" (
    echo [Image Studio] Building production bundle and starting background service on http://%HOST%:%PORT% ...
    call npm run build
    powershell -NoProfile -Command "Start-Process -FilePath 'cmd.exe' -ArgumentList '/c npx vite preview --host %HOST% --port %PORT% > \"%LOG_FILE%\" 2>&1' -WorkingDirectory '%~dp0' -WindowStyle Hidden"
    timeout /t 2 /nobreak >nul
    echo [Image Studio] Background service started. Logs: %LOG_FILE%
    start "" "http://localhost:%PORT%"
    exit /b 0
)

if /I "%~1"=="--dev" (
    echo [Image Studio] Starting Vite dev server on http://%HOST%:%PORT% ...
    call npx vite --host %HOST% --port %PORT%
    exit /b 0
)

echo ============================================================
echo   Image Studio - Online Image Editor ^& Smart Alignment Studio
echo   Service Host: %HOST%:%PORT% (Production Build)
echo   (Tip: Run "start-service.bat --bg" to run hidden in background)
echo   (Tip: Run "stop-service.bat" to stop the running service)
echo ============================================================
echo.

call npm run build
call npx vite preview --host %HOST% --port %PORT%

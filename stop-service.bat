@echo off
setlocal
title Stop Image Studio Service

set PORT=5173

echo [Image Studio] Checking for running service on port %PORT%...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":%PORT%" ^| findstr "LISTENING"') do (
    echo [Image Studio] Stopping process PID %%a on port %PORT%...
    taskkill /F /PID %%a >nul 2>&1
)

echo [Image Studio] Service on port %PORT% stopped.

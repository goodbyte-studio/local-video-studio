@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
    echo Install Node.js first, then run this setup again.
    pause
    exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
    echo Node.js/npm is not available in PATH.
    pause
    exit /b 1
)
echo Installing the fixed, pinned Remotion host. No pasted code or package commands run.
call npm ci --ignore-scripts --prefix remotion-host
if errorlevel 1 (
    echo Setup failed. See remotion-host\README.md.
    pause
    exit /b 1
)
echo Setup complete. A working local Chrome or Chromium and FFmpeg are also required.
echo Run start.bat to open Local Video Studio.
pause

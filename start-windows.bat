@echo off
REM Starts the ERP demo on http://localhost:8000 and opens your browser.
REM Keep this window open while you use the app. Press Ctrl+C to stop.
cd /d "%~dp0"

py --version >/dev/null 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8000
  py -m http.server 8000
  goto :eof
)
python --version >/dev/null 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8000
  python -m http.server 8000
  goto :eof
)
node --version >/dev/null 2>nul
if %errorlevel%==0 (
  npx --yes http-server . -p 8000 -c-1 -o
  goto :eof
)
echo.
echo Could not find Python or Node.js on this PC.
echo Install Node.js LTS from https://nodejs.org  (tick "Add to PATH"), then double-click this file again.
echo.
pause

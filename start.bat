@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  node server.js
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:5173
  python -m http.server 5173 --bind 127.0.0.1
  goto :eof
)
echo Node.js or Python not found - opening index.html directly...
start "" "%~dp0index.html"

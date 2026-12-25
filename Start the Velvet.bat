@echo off
title The Velvet (close this window to close the club)
if not exist "%~dp0engines\node\node.exe" (echo Run Setup first.& pause& exit /b 1)
cd /d "%~dp0"
"engines\node\node.exe" server\index.js --open
pause

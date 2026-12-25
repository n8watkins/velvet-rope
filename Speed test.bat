@echo off
title The Velvet: speed test
if not exist "%~dp0engines\node\node.exe" (echo Run Setup first.& pause& exit /b 1)
cd /d "%~dp0"
"engines\node\node.exe" tools\speedtest.js
pause

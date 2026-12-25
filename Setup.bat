@echo off
title The Velvet: setup
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\setup.ps1"
if errorlevel 1 echo.& echo Setup did not finish. The reason is just above.
pause

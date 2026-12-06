@echo off
rem Tactical Companion - arranque con doble clic.
title Tactical Companion
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  [X] No se encontro Node.js.
  echo      Instalalo desde https://nodejs.org ^(version LTS^) y vuelve a abrir este archivo.
  echo.
  pause
  exit /b 1
)

node server\index.js
echo.
echo  El servidor se detuvo.
pause

@echo off
title Launch ApnyPay Backend Microservices
echo ===================================================
echo   Starting ApnyPay Backend Microservices
echo ===================================================

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-all.ps1" -BackendOnly
pause

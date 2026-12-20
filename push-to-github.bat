@echo off
title Push ApnaPay to GitHub
echo ==========================================================
echo   Pushing ApnaPay Repository to GitHub
echo   Target: https://github.com/simransimran20704-cloud/apnapay_project.git
echo ==========================================================

echo.
echo Make sure the repository "apnapay_project" exists at:
echo https://github.com/simransimran20704-cloud/apnapay_project
echo.

git push -u origin main

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ==========================================================
    echo [SUCCESS] ApnyPay successfully pushed to GitHub!
    echo View it at: https://github.com/simransimran20704-cloud/apnapay_project
    echo ==========================================================
) else (
    echo.
    echo [NOTE] Push failed. Verify GitHub authentication and remote URL:
    echo   git remote -v
    echo   git push -u origin main
)

pause

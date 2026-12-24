@echo off
rem Claude Code runs this instead of play.sh on Windows without Git Bash.
rem "start /b" lets the sound finish when the session ends.
start "" /b powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0windows.ps1" -Category "%~1" >nul 2>&1
exit /b 0

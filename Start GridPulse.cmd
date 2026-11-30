@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto usepython
py -3 launcher.py %*
goto finish
:usepython
python launcher.py %*
:finish
if errorlevel 1 pause

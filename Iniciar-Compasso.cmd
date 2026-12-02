@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>&1
if %errorlevel%==0 (
  python "%~dp0app.py" --open %*
  exit /b %errorlevel%
)
where py >nul 2>&1
if %errorlevel%==0 (
  py -3 "%~dp0app.py" --open %*
  exit /b %errorlevel%
)
if exist "%~dp0Compasso.exe" (
  start "" "%~dp0Compasso.exe" %*
  exit /b 0
)
echo Python 3.9+ nao encontrado e Compasso.exe ausente.
pause

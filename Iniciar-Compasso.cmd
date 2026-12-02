@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0Iniciar-Compasso.vbs" (
  if "%~1"=="" (
    start "" wscript.exe "%~dp0Iniciar-Compasso.vbs" --startup
  ) else (
    start "" wscript.exe "%~dp0Iniciar-Compasso.vbs" %*
  )
  exit /b 0
)
where pythonw >nul 2>&1
if %errorlevel%==0 (
  start "" pythonw "%~dp0app.py" --open %*
  exit /b 0
)
where python >nul 2>&1
if %errorlevel%==0 (
  python "%~dp0app.py" --open %*
  exit /b %errorlevel%
)
echo Python 3.9+ nao encontrado. Instale o Python 3 em https://www.python.org/
pause

@echo off
setlocal
cd /d "%~dp0"
set "ARGS=%*"
if "%~1"=="" set "ARGS=--startup"

for /f "delims=" %%P in ('where pythonw.exe 2^>nul') do (
  start "" "%%P" "%~dp0app.py" %ARGS%
  exit /b 0
)
for /f "delims=" %%P in ('where pyw.exe 2^>nul') do (
  start "" "%%P" -3 "%~dp0app.py" %ARGS%
  exit /b 0
)
for /f "delims=" %%P in ('where python.exe 2^>nul') do (
  start "" "%%P" "%~dp0app.py" %ARGS%
  exit /b 0
)
echo Python 3.9+ nao encontrado. Instale o Python 3 em https://www.python.org/
pause

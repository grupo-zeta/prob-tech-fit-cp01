@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "APPPY=%ROOT%\app.py"
set "ICO=%ROOT%\_internal\compasso.ico"
set "SILENT=0"
if /I "%~1"=="--silent" set "SILENT=1"

echo.
echo ============================================================
echo   Compasso 4.2 PRO - Instalacao limpa em 1 clique (Windows)
echo ============================================================
echo.

set "PYW="
for /f "delims=" %%P in ('where pythonw.exe 2^>nul') do (
  if not defined PYW set "PYW=%%P"
)
if not defined PYW (
  for /f "delims=" %%P in ('where pyw.exe 2^>nul') do (
    if not defined PYW set "PYW=%%P"
  )
)
if not defined PYW (
  for /f "delims=" %%P in ('where python.exe 2^>nul') do (
    if not defined PYW set "PYW=%%P"
  )
)
if not defined PYW (
  echo [ERRO] Python 3.9+ nao encontrado no PATH.
  echo Instale em https://www.python.org/downloads/ marcando "Add Python to PATH".
  if "%SILENT%"=="0" pause
  exit /b 1
)

powershell.exe -NoProfile -Command ^
  "$root = $env:ROOT; $appPy = $env:APPPY; $ico = $env:ICO; $pyw = $env:PYW; " ^
  "$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; " ^
  "if (-not (Test-Path $runKey)) { New-Item -Path $runKey -Force | Out-Null }; " ^
  "$startupCmd = '\"' + $pyw + '\" \"' + $appPy + '\" --startup'; " ^
  "Set-ItemProperty -Path $runKey -Name 'Compasso' -Value $startupCmd; " ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$targets = @(" ^
  "  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Compasso.lnk')," ^
  "  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Compasso.lnk')" ^
  "); " ^
  "foreach ($lnkPath in $targets) { " ^
  "  $sc = $ws.CreateShortcut($lnkPath); " ^
  "  $sc.TargetPath = $pyw; " ^
  "  $sc.Arguments = '\"' + $appPy + '\" --startup'; " ^
  "  $sc.WorkingDirectory = $root; " ^
  "  $sc.Description = 'Compasso Cognitivo 4.2 PRO - Relogio na Area de Trabalho'; " ^
  "  if (Test-Path $ico) { $sc.IconLocation = $ico + ',0' }; " ^
  "  $sc.Save(); " ^
  "}; " ^
  "Write-Host '[OK] Inicializacao automatica com o Windows atualizada.' -ForegroundColor Green; " ^
  "Write-Host ('     ' + $startupCmd); " ^
  "Write-Host '[OK] Atalhos criados na Area de Trabalho e no Menu Iniciar (pythonw direto).' -ForegroundColor Green;"

if %errorlevel% neq 0 (
  echo [ERRO] Falha ao configurar atalhos ou registro do Windows.
  if "%SILENT%"=="0" pause
  exit /b 1
)

echo.
echo [OK] Compasso instalado! Inicia sozinho com o Windows, sem janela preta,
echo      com relogio translucido no canto superior direito da Area de Trabalho.
echo.

if "%SILENT%"=="0" (
  start "" "%PYW%" "%APPPY%" --startup
  echo Compasso iniciado na Area de Trabalho! Voce ja pode fechar esta janela.
  timeout /t 4 >nul
)
exit /b 0

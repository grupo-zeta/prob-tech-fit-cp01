@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "VBS=%ROOT%\Iniciar-Compasso.vbs"
set "ICO=%ROOT%\_internal\compasso.ico"
set "SILENT=0"
if /I "%~1"=="--silent" set "SILENT=1"

echo.
echo ============================================================
echo   Compasso 4.2 PRO - Instalacao limpa em 1 clique (Windows)
echo ============================================================
echo.

where pythonw >nul 2>&1
if %errorlevel% neq 0 (
  where python >nul 2>&1
  if %errorlevel% neq 0 (
    where py >nul 2>&1
    if %errorlevel% neq 0 (
      echo [ERRO] Python 3.9+ nao encontrado no PATH.
      echo Instale em https://www.python.org/downloads/ marcando "Add Python to PATH".
      if "%SILENT%"=="0" pause
      exit /b 1
    )
  )
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = $env:ROOT; $vbs = $env:VBS; $ico = $env:ICO; " ^
  "$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; " ^
  "if (-not (Test-Path $runKey)) { New-Item -Path $runKey -Force | Out-Null }; " ^
  "$startupCmd = 'wscript.exe \"' + $vbs + '\" --startup'; " ^
  "Set-ItemProperty -Path $runKey -Name 'Compasso' -Value $startupCmd; " ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$targets = @(" ^
  "  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Compasso.lnk')," ^
  "  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Compasso.lnk')" ^
  "); " ^
  "foreach ($lnkPath in $targets) { " ^
  "  $sc = $ws.CreateShortcut($lnkPath); " ^
  "  $sc.TargetPath = 'wscript.exe'; " ^
  "  $sc.Arguments = '\"' + $vbs + '\" --startup'; " ^
  "  $sc.WorkingDirectory = $root; " ^
  "  $sc.Description = 'Compasso Cognitivo 4.2 PRO - Relogio na Area de Trabalho'; " ^
  "  if (Test-Path $ico) { $sc.IconLocation = $ico + ',0' }; " ^
  "  $sc.Save(); " ^
  "}; " ^
  "Write-Host '[OK] Inicializacao automatica com o Windows atualizada.' -ForegroundColor Green; " ^
  "Write-Host ('     ' + $startupCmd); " ^
  "Write-Host '[OK] Atalhos criados na Area de Trabalho e no Menu Iniciar.' -ForegroundColor Green;"

if %errorlevel% neq 0 (
  echo [ERRO] Falha ao configurar atalhos ou registro do Windows.
  if "%SILENT%"=="0" pause
  exit /b 1
)

echo.
echo [OK] Compasso instalado! A partir de agora ele inicia sozinho com o Windows,
echo      sem janela preta de terminal, com icone na bandeja e feedback automatico.
echo.

if "%SILENT%"=="0" (
  start "" wscript.exe "%VBS%" --startup
  echo Compasso iniciado na Area de Trabalho! Voce ja pode fechar esta janela.
  timeout /t 4 >nul
)
exit /b 0

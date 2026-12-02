@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "EXE=%ROOT%\Compasso.exe"
set "APPPY=%ROOT%\app.py"
set "ICO=%ROOT%\_internal\compasso.ico"
set "SILENT=0"
if /I "%~1"=="--silent" set "SILENT=1"

echo.
echo ============================================================
echo   Compasso 4.2 PRO - Instalacao limpa em 1 clique (Windows)
echo ============================================================
echo.

set "USE_EXE=0"
set "PYW="
if exist "%EXE%" (
  set "USE_EXE=1"
  echo [OK] Executavel nativo encontrado: Compasso.exe ^(nao precisa de Python^)
) else (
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
    echo [ERRO] Nem Compasso.exe nem Python 3.9+ foram encontrados.
    echo Instale o Python 3 em https://www.python.org/downloads/ marcando "Add Python to PATH".
    if "%SILENT%"=="0" pause
    exit /b 1
  )
)

powershell.exe -NoProfile -Command ^
  "$root = $env:ROOT; $exe = $env:EXE; $appPy = $env:APPPY; $ico = $env:ICO; $pyw = $env:PYW; $useExe = ($env:USE_EXE -eq '1'); " ^
  "$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; " ^
  "if (-not (Test-Path $runKey)) { New-Item -Path $runKey -Force | Out-Null }; " ^
  "if ($useExe) { $target = $exe; $args = '--startup'; $startupCmd = '\"' + $exe + '\" --startup'; } " ^
  "else { $target = $pyw; $args = '\"' + $appPy + '\" --startup'; $startupCmd = '\"' + $pyw + '\" \"' + $appPy + '\" --startup'; } " ^
  "Set-ItemProperty -Path $runKey -Name 'Compasso' -Value $startupCmd; " ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$targets = @(" ^
  "  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Compasso.lnk')," ^
  "  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Compasso.lnk')" ^
  "); " ^
  "foreach ($lnkPath in $targets) { " ^
  "  $sc = $ws.CreateShortcut($lnkPath); " ^
  "  $sc.TargetPath = $target; " ^
  "  $sc.Arguments = $args; " ^
  "  $sc.WorkingDirectory = $root; " ^
  "  $sc.Description = 'Compasso Cognitivo 4.2 PRO - Relogio na Area de Trabalho'; " ^
  "  if (Test-Path $ico) { $sc.IconLocation = $ico + ',0' } elseif ($useExe) { $sc.IconLocation = $exe + ',0' }; " ^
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
echo [OK] Compasso instalado! Inicia sozinho com o Windows, sem janela preta,
echo      com relogio translucido no canto superior direito da Area de Trabalho.
echo.

if "%SILENT%"=="0" (
  if "%USE_EXE%"=="1" (
    start "" "%EXE%" --startup
  ) else (
    start "" "%PYW%" "%APPPY%" --startup
  )
  echo Compasso iniciado na Area de Trabalho! Voce ja pode fechar esta janela.
  timeout /t 4 >nul
)
exit /b 0

@echo off
setlocal
pushd "%~dp0" || exit /b 1
if not exist "Siyu.html" (
  echo Siyu.html is missing. Keep this launcher next to Siyu.html.
  pause
  exit /b 1
)
if /i "%~1"=="--install" (
  if /i "%~2"=="--open-only" (
    if "%~3"=="" (
      python -m tools.install --open-only
    ) else (
      python -m tools.install --open-only --source "%~f3"
    )
  ) else if "%~2"=="" (
    python -m tools.install
  ) else (
    python -m tools.install --source "%~f2"
  )
  if errorlevel 1 (
    echo Setup incomplete. Launching with available data.
    pause
  )
)
if exist "tools\desktop.py" (
  python -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>nul
  if not errorlevel 1 (
    where pythonw.exe >nul 2>nul
    if not errorlevel 1 (
      start "" pythonw.exe -m tools.desktop --open
      popd
      exit /b 0
    )
    start "" /min python -m tools.desktop --open
    popd
    exit /b 0
  )
)
for /f "delims=" %%U in ('powershell.exe -NoProfile -Command "([uri](Get-Item -LiteralPath 'Siyu.html').FullName).AbsoluteUri"') do set "page=%%U"
for %%B in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%LocalAppData%\Microsoft\Edge\Application\msedge.exe") do (
  if exist "%%~B" if defined page (
    start "" "%%~B" --app="%page%" --no-first-run
    popd
    exit /b 0
  )
)
echo Install Chrome or Edge to open the dictionary in its own window.
start "" "Siyu.html"
popd

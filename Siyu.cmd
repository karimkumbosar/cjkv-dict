@echo off
setlocal
if exist "%~dp0data\raw\siyu.db" if exist "%~dp0tools\desktop.py" (
  pushd "%~dp0"
  where pythonw.exe >nul 2>nul
  if not errorlevel 1 (
    start "" pythonw.exe -m tools.desktop --open
    popd
    exit /b 0
  )
  popd
)
set "page=%~dp0Siyu.html"
if not exist "%page%" (
  echo Siyu.html is missing. Keep this launcher next to Siyu.html.
  pause
  exit /b 1
)
for %%B in ("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe") do (
  if exist "%%~B" (
    start "" "%%~B" --app="file:///%page:\=/%"
    exit /b 0
  )
)
start "" "%page%"

@echo off
rem DLS SketchUp link installer (run once, no admin needed)
set "DST=%PUBLIC%\dls-skp"
if not exist "%DST%" mkdir "%DST%"
copy /Y "%~dp0dls-skp.ps1" "%DST%\dls-skp.ps1" >nul
copy /Y "%~dp0boot.rb" "%DST%\boot.rb" >nul
reg add "HKCU\Software\Classes\dlsskp" /ve /d "URL:DLS SketchUp" /f >nul
reg add "HKCU\Software\Classes\dlsskp" /v "URL Protocol" /d "" /f >nul
reg add "HKCU\Software\Classes\dlsskp\shell\open\command" /ve /d "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"%DST%\dls-skp.ps1\" \"%%1\"" /f >nul
rem Skip SketchUp 2018 welcome window so the script runs on the opened model
reg add "HKCU\Software\SketchUp\SketchUp 2018\WelcomeDialog" /v ShowOnStartup /t REG_DWORD /d 0 /f >nul
echo.
echo DLS SketchUp link installed.  (folder: %DST%)
echo You can close this window.
pause

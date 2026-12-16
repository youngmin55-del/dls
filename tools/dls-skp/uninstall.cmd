@echo off
reg delete "HKCU\Software\Classes\dlsskp" /f
rmdir /S /Q "%PUBLIC%\dls-skp"
echo DLS SketchUp link removed.
pause

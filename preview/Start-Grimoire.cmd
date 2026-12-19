@echo off
cd /d "%~dp0"
if exist "%ProgramFiles%\FreeCAD 1.1\bin\python.exe" (
  "%ProgramFiles%\FreeCAD 1.1\bin\python.exe" -I preview.py
) else (
  py -3 -I preview.py
)
if errorlevel 1 pause

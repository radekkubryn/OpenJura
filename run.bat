@echo off
rem Start the local Jura panel on Windows (macOS / Linux: ./run.sh).
rem   run.bat               -> real machine (credential "JuraE8" from jura-connect)
rem   run.bat --simulator   -> built-in simulator, nothing is sent to the machine
rem   run.bat pair <IP>     -> pair this computer with the machine (press OK on it)
rem Everything else (OS detection, .venv, packages) is done by run.py.
setlocal
cd /d "%~dp0"
chcp 65001 >nul 2>&1
set PYTHONUTF8=1

rem Prefer the py launcher: a bare "python" may be the Microsoft Store stub.
for %%V in (3.14 3.13 3.12 3.11) do (
  py -%%V -c "import sys" >nul 2>&1 && ( py -%%V run.py %* & goto :done )
)
py -3 -c "import sys" >nul 2>&1 && ( py -3 run.py %* & goto :done )
python -c "import sys" >nul 2>&1 && ( python run.py %* & goto :done )

echo Nie znalazlem Pythona 3.11+.
echo Zainstaluj go:  winget install -e --id Python.Python.3.13
echo albo z https://www.python.org/downloads/ (zaznacz "Add python.exe to PATH").
pause
exit /b 1

:done
set RC=%ERRORLEVEL%
if not "%RC%"=="0" (
  echo.
  echo Panel zakonczyl sie bledem %RC%.
  pause
)
exit /b %RC%

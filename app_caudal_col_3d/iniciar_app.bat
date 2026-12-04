@echo off
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0"
echo Cargando el modelo, espera unos 30 segundos. El navegador se abre solo cuando este listo.
"%~dp0..\..\.venv\Scripts\python.exe" servidor_escenarios.py --abrir
echo.
echo El servidor se detuvo. Si aparece un error arriba, copialo y mandamelo.
pause

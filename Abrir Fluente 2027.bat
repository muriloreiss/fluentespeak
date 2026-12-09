@echo off
rem Abre o Fluente 2027 no Chrome (clique duas vezes neste arquivo).
cd /d "%~dp0"
start "" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0tools\servidor.ps1"

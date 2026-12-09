@echo off
rem Publica o Fluente 2027 de graca (GitHub Pages) para usar no celular.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\publicar.ps1"

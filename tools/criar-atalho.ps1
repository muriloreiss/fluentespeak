# Cria o atalho "Fluente 2027" na Área de Trabalho (clique duplo para abrir o app).
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'Fluente 2027.lnk'
$sh = New-Object -ComObject WScript.Shell
$s = $sh.CreateShortcut($lnk)
$s.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$root\tools\servidor.ps1`""
$s.WorkingDirectory = $root
$s.WindowStyle = 7
$s.IconLocation = "$root\icons\fluente.ico"
$s.Description = 'Fluente 2027 - aprenda inglês do zero à fluência'
$s.Save()
Write-Output "Atalho criado: $lnk"

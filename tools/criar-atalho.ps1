# Cria o atalho "Fluente Speak" na Área de Trabalho (clique duplo para abrir o app).
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'Fluente Speak.lnk'
$sh = New-Object -ComObject WScript.Shell
$s = $sh.CreateShortcut($lnk)
$s.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$root\tools\servidor.ps1`""
$s.WorkingDirectory = $root
$s.WindowStyle = 7
$s.IconLocation = "$root\icons\fluente.ico"
$s.Description = 'Fluente Speak - aprenda inglês do básico à fluência'
$s.Save()
Write-Output "Atalho criado: $lnk"

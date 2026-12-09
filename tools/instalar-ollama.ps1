# Instala o Ollama (IA local e gratuita) e baixa o modelo usado pelo Fluente 2027.
# Opcional: o app funciona 100% sem isso. Precisa de ~4 GB livres; ideal com placa de vídeo de 6 GB ou mais.
$ErrorActionPreference = 'Stop'
$modelo = 'gemma3:4b'
$exe = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
if (-not (Test-Path $exe)) {
  Write-Host 'Baixando o Ollama (pode levar alguns minutos)...'
  $setup = Join-Path $env:TEMP 'OllamaSetup.exe'
  Invoke-WebRequest 'https://ollama.com/download/OllamaSetup.exe' -OutFile $setup -UseBasicParsing
  Write-Host 'Instalando...'
  Start-Process $setup -ArgumentList '/VERYSILENT', '/NORESTART', '/SUPPRESSMSGBOXES' -Wait
}
# Permite que a versão publicada no GitHub Pages também converse com a IA deste PC.
[Environment]::SetEnvironmentVariable('OLLAMA_ORIGINS', 'https://*.github.io', 'User')
$env:OLLAMA_ORIGINS = 'https://*.github.io'
$ok = $false
for ($i = 0; $i -lt 30 -and -not $ok; $i++) {
  try { Invoke-WebRequest 'http://localhost:11434/api/tags' -UseBasicParsing -TimeoutSec 2 | Out-Null; $ok = $true } catch { if ($i -eq 0) { Start-Process $exe -ArgumentList 'serve' -WindowStyle Hidden }; Start-Sleep 2 }
}
if (-not $ok) { Write-Host 'Não consegui iniciar o Ollama. Abra o Ollama pelo menu Iniciar e rode este script de novo.'; exit 1 }
Write-Host "Baixando o modelo $modelo (cerca de 3 GB)..."
& $exe pull $modelo
Write-Host 'Pronto! Abra o Fluente 2027: em Praticar aparece "Parceiro IA".'

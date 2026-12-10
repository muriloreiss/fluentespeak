# Publica o Fluente Speak de graça no GitHub Pages (endereço HTTPS para usar no celular).
# Na primeira vez, abre o navegador para você entrar na sua conta do GitHub. Depois, só atualiza.
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
trap { Write-Host "Erro: $_" -ForegroundColor Red; Read-Host 'Enter para sair'; exit 1 }
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$tools = Join-Path $env:LOCALAPPDATA 'Fluente2027-tools'
$repoName = 'fluentespeak'
New-Item -ItemType Directory -Force $tools | Out-Null
Set-Location $root

function Say($t, $c = 'Cyan') { Write-Host $t -ForegroundColor $c }
function Get-Release($repo, $pattern) {
  $rel = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -Headers @{ 'User-Agent' = 'fluente-setup' }
  return ($rel.assets | Where-Object { $_.name -match $pattern } | Select-Object -First 1).browser_download_url
}

Say "`n=== Fluente Speak: publicar para usar no celular ===`n" 'Green'

# 1) Git
$git = (Get-Command git -ErrorAction SilentlyContinue).Source
if (-not $git) {
  $git = Join-Path $tools 'mingit\cmd\git.exe'
  if (-not (Test-Path $git)) {
    Say 'Baixando o Git portátil (uma vez só)...'
    $url = Get-Release 'git-for-windows/git' '^MinGit-[\d\.]+-64-bit\.zip$'
    Invoke-WebRequest $url -OutFile "$tools\mingit.zip"
    Expand-Archive "$tools\mingit.zip" "$tools\mingit" -Force
  }
}
# 2) GitHub CLI
$gh = (Get-Command gh -ErrorAction SilentlyContinue).Source
if (-not $gh) {
  $gh = Join-Path $tools 'gh\bin\gh.exe'
  if (-not (Test-Path $gh)) {
    Say 'Baixando a ferramenta do GitHub (uma vez só)...'
    $url = Get-Release 'cli/cli' '_windows_amd64\.zip$'
    Invoke-WebRequest $url -OutFile "$tools\gh.zip"
    Expand-Archive "$tools\gh.zip" "$tools\gh" -Force
  }
}
$env:PATH = (Split-Path $git) + ';' + (Split-Path $gh) + ';' + $env:PATH

# 3) Login (só na primeira vez)
& $gh auth status 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  Say "`nVamos entrar na sua conta do GitHub (grátis). Se ainda não tem conta, crie em https://github.com/signup e volte aqui." 'Yellow'
  Say 'Copie o código de 8 letras que vai aparecer abaixo, aperte Enter e cole no navegador.' 'Yellow'
  & $gh auth login --hostname github.com --git-protocol https --web --scopes 'repo,workflow'
  if ($LASTEXITCODE -ne 0) { Say 'Login não concluído. Rode este arquivo de novo quando quiser.' 'Red'; Read-Host 'Enter para sair'; exit 1 }
}
& $gh auth setup-git | Out-Null
$owner = (& $gh api user --jq .login).Trim()
Say "Conta: $owner"

# 4) Repositório e envio dos arquivos
if (-not (Test-Path (Join-Path $root '.git'))) { & $git init -q -b main; & $git config user.name 'Fluente 2027'; & $git config user.email 'fluente2027@localhost' }
& $git add -A
& $git commit -q -m 'Atualizacao do Fluente Speak' 2>$null | Out-Null
& $gh repo view "$owner/$repoName" 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  Say 'Criando o repositório público (só o app e o conteúdo; o seu progresso NÃO vai junto)...'
  & $gh repo create $repoName --public --description 'Fluente Speak - app gratuito para aprender inglês' | Out-Null
}
$remote = "https://github.com/$owner/$repoName.git"
& $git remote remove github 2>$null | Out-Null
& $git remote add github $remote
Say 'Enviando os arquivos (na primeira vez pode levar alguns minutos)...'
& $git push -u github HEAD:main --force
if ($LASTEXITCODE -ne 0) { Say 'Não consegui enviar os arquivos. Verifique a internet e rode de novo.' 'Red'; Read-Host 'Enter para sair'; exit 1 }

# 5) Liga o GitHub Pages
& $gh api -X POST "repos/$owner/$repoName/pages" -f 'source[branch]=main' -f 'source[path]=/' 2>$null | Out-Null
$url = "https://$owner.github.io/$repoName/"
Say "`nPronto! Em 1 ou 2 minutos o app estará no ar em:" 'Green'
Say "    $url`n" 'Green'
Say 'No celular: abra esse endereço (Safari no iPhone, Chrome no Android) e instale na tela inicial.'
Say 'Para levar o seu progresso: no computador, Ajustes > Baixar backup; no celular, Ajustes > Restaurar arquivo.'
Set-Clipboard -Value $url -ErrorAction SilentlyContinue
Say '(O endereço já foi copiado para a área de transferência.)'
Start-Process $url
Read-Host "`nEnter para fechar"

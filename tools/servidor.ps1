# Servidor local do Fluente 2027 — usa apenas o que já vem no Windows (sem instalar nada).
# Abre o app no Chrome em http://localhost:5827 e salva o progresso em dados\progresso.json.
param([int]$Port = 5827, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dataDir = Join-Path $root 'dados'
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8'; '.webmanifest' = 'application/manifest+json'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.ico' = 'image/x-icon'; '.mp3' = 'audio/mpeg'; '.ogg' = 'audio/ogg'
  '.wav' = 'audio/wav'; '.m4a' = 'audio/mp4'; '.wasm' = 'application/wasm'; '.onnx' = 'application/octet-stream'
  '.txt' = 'text/plain; charset=utf-8'; '.md' = 'text/plain; charset=utf-8'; '.woff2' = 'font/woff2'; '.bin' = 'application/octet-stream'
}

function Open-App([string]$url) {
  if ($NoBrowser) { return }
  $chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($chrome) { Start-Process -FilePath $chrome -ArgumentList "--app=$url" } else { Start-Process $url }
}
function Test-Running([string]$url) {
  try { $r = Invoke-WebRequest -UseBasicParsing -Uri ($url + '__api/ping') -TimeoutSec 2; return ($r.Content -eq 'fluente2027') } catch { return $false }
}
function Send-Bytes($res, [byte[]]$bytes, [string]$type) {
  $res.ContentType = $type
  $res.AddHeader('Cache-Control', 'no-cache')
  $res.ContentLength64 = $bytes.Length
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
}

$listener = $null; $base = $null
foreach ($p in @($Port, ($Port + 1), ($Port + 2))) {
  $u = "http://localhost:$p/"
  if (Test-Running $u) { Open-App $u; exit 0 }
  try { $l = New-Object System.Net.HttpListener; $l.Prefixes.Add($u); $l.Start(); $listener = $l; $base = $u; break } catch { }
}
if (-not $listener) {
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show('Não foi possível iniciar o Fluente 2027: as portas 5827 a 5829 estão ocupadas.', 'Fluente 2027') | Out-Null
  exit 1
}
Open-App $base
$last = Get-Date
$utf8 = New-Object System.Text.UTF8Encoding($false)

while ($listener.IsListening) {
  $task = $listener.GetContextAsync()
  while (-not $task.AsyncWaitHandle.WaitOne(1000)) {
    if (((Get-Date) - $last).TotalHours -ge 8) { $listener.Stop(); exit 0 }
  }
  $ctx = $task.Result; $last = Get-Date
  $req = $ctx.Request; $res = $ctx.Response
  try {
    $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
    if ($path -eq '/__api/ping') { Send-Bytes $res ($utf8.GetBytes('fluente2027')) 'text/plain' }
    elseif ($path -eq '/__api/save') {
      if ($req.HttpMethod -ne 'POST' -or $req.Headers['X-Fluente'] -ne '1') { $res.StatusCode = 403 }
      else {
        $reader = New-Object System.IO.StreamReader($req.InputStream, $utf8)
        $body = $reader.ReadToEnd(); $reader.Close()
        if ($body.Length -gt 20 -and $body.Length -lt 50MB -and $body.TrimStart().StartsWith('{')) {
          if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory -Path $dataDir | Out-Null }
          $file = Join-Path $dataDir 'progresso.json'; $tmp = "$file.tmp"; $old = Join-Path $dataDir 'progresso-anterior.json'
          [IO.File]::WriteAllText($tmp, $body, $utf8)
          if (Test-Path $file) { Copy-Item -LiteralPath $file -Destination $old -Force }
          Move-Item -LiteralPath $tmp -Destination $file -Force
          $res.StatusCode = 204
        } else { $res.StatusCode = 400 }
      }
    }
    elseif ($path -eq '/__api/load') {
      $file = Join-Path $dataDir 'progresso.json'
      if ($req.Headers['X-Fluente'] -eq '1' -and (Test-Path $file)) { Send-Bytes $res ([IO.File]::ReadAllBytes($file)) 'application/json; charset=utf-8' }
      else { $res.StatusCode = 204 }
    }
    else {
      if ($path -eq '/') { $path = '/index.html' }
      $rel = $path.TrimStart('/') -replace '/', '\'
      $full = [IO.Path]::GetFullPath((Join-Path $root $rel))
      $blocked = $rel -match '(^|\\)\.' -or $rel -like 'dados*' -or $rel -like 'node_modules*'
      if ($blocked -or -not $full.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $full -PathType Leaf)) {
        $res.StatusCode = 404
        Send-Bytes $res ($utf8.GetBytes('Not found')) 'text/plain'
      } else {
        $ext = [IO.Path]::GetExtension($full).ToLower()
        $type = $mime[$ext]; if (-not $type) { $type = 'application/octet-stream' }
        Send-Bytes $res ([IO.File]::ReadAllBytes($full)) $type
      }
    }
  } catch {
    try { $res.StatusCode = 500 } catch { }
  } finally {
    try { $res.Close() } catch { }
  }
}

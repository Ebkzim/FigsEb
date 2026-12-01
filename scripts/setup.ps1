$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

$NodeMajor = 22
$NodeMinor = 12

function Step($text) { Write-Host "`n> $text" -ForegroundColor White }
function Ok($text) { Write-Host "  ok $text" }
function Fail($text) { Write-Host "`n  x $text" -ForegroundColor Red; exit 1 }

function Refresh-Path {
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = "$machine;$user"
}

function Test-Node {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return $false }
  $parts = (node -v).TrimStart('v').Split('.')
  return ([int]$parts[0] -gt $NodeMajor) -or ([int]$parts[0] -eq $NodeMajor -and [int]$parts[1] -ge $NodeMinor)
}

function Test-Ffmpeg {
  if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) { return $false }
  $encoders = (ffmpeg -hide_banner -encoders 2>$null) -join "`n"
  return $encoders.Contains('libwebp_anim') -and $encoders.Contains('libopus') -and $encoders.Contains('libvpx-vp9')
}

function Install-Package($id) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Fail 'o winget não está disponível; instale o "App Installer" pela microsoft store e rode o setup de novo'
  }
  winget install --id $id -e --silent --accept-source-agreements --accept-package-agreements
  Refresh-Path
}

Step 'node'
if (Test-Node) {
  Ok "node $(node -v) já instalado"
} else {
  Install-Package 'OpenJS.NodeJS.LTS'
  if (-not (Test-Node)) { Fail "não foi possível instalar o node $NodeMajor.$NodeMinor+" }
  Ok "node $(node -v) instalado"
}

Step 'ffmpeg'
if (Test-Ffmpeg) {
  Ok 'ffmpeg já instalado'
} else {
  Install-Package 'Gyan.FFmpeg'
  if (-not (Test-Ffmpeg)) { Fail 'o ffmpeg instalado não tem webp, opus e vp9' }
  Ok 'ffmpeg instalado'
}

Step 'dependências'
npm ci --no-fund --no-audit --loglevel=error
if ($LASTEXITCODE -ne 0) { Fail 'falha ao instalar as dependências' }
Ok 'dependências instaladas'

Write-Host "`npronto. para abrir o painel: npm start"

$ErrorActionPreference = 'SilentlyContinue'
$dir = $PSScriptRoot
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }
$port = if ($env:PORT) { [int]$env:PORT } else { 3000 }

$listening = Get-NetTCPConnection -LocalPort $port -State Listen
if (-not $listening) {
    if (-not $env:HOST) { $env:HOST = '127.0.0.1' }
    if (-not $env:TRUST_PROXY) { $env:TRUST_PROXY = '1' }
    $env:PORT = "$port"
    Start-Process -FilePath $node -ArgumentList 'server.js' -WorkingDirectory $dir -WindowStyle Hidden
}

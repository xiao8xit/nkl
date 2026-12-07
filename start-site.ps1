$ErrorActionPreference = 'SilentlyContinue'
$dir = 'C:\stroymat'
$node = 'C:\Program Files\nodejs\node.exe'
$port = 3000

$listening = Get-NetTCPConnection -LocalPort $port -State Listen
if (-not $listening) {
    $env:HOST = '127.0.0.1'
    $env:TRUST_PROXY = '1'
    $env:PORT = '3000'
    Start-Process -FilePath $node -ArgumentList 'server.js' -WorkingDirectory $dir -WindowStyle Hidden
}

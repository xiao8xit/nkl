$ErrorActionPreference = 'SilentlyContinue'
$dir = $PSScriptRoot
$conn = Get-NetTCPConnection -LocalPort 3000 -State Listen
if ($conn) {
    $pids = $conn | Select-Object -ExpandProperty OwningProcess -Unique
    Stop-Process -Id $pids -Force
    Start-Sleep -Milliseconds 700
}
& (Join-Path $dir 'start-site.ps1')

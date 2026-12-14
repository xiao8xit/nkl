$ErrorActionPreference = 'SilentlyContinue'
$dir = $PSScriptRoot
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }
$lt = (Get-ChildItem (Join-Path $env:LOCALAPPDATA 'npm-cache\_npx\*\node_modules\localtunnel\bin\lt.js') -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
$out = Join-Path $dir 'tunnel.out.log'
$err = Join-Path $dir 'tunnel.err.log'
$urlFile = Join-Path $dir 'tunnel-url.txt'

Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*localtunnel*bin*lt.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 2
Remove-Item $out,$err -Force -ErrorAction SilentlyContinue
Start-Process -FilePath $node -ArgumentList ('"' + $lt + '" --port 3000 --local-host 127.0.0.1') -WorkingDirectory $dir -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err | Out-Null
Start-Sleep -Seconds 12
$m = Select-String -Path $out -Pattern 'https://[a-z0-9-]+\.loca\.lt' -AllMatches -ErrorAction SilentlyContinue | Select-Object -Last 1
if ($m) {
  $u = $m.Matches[$m.Matches.Count-1].Value
  $u | Out-File -Encoding ascii -NoNewline $urlFile
  Write-Host "Текущий URL туннеля:" $u
  Write-Host "Пароль localtunnel (если спросит):" ((curl.exe -sS --max-time 10 https://loca.lt/mytunnelpassword))
} else {
  Write-Host "Не удалось получить URL туннеля. Проверь tunnel.err.log / tunnel.out.log"
  Get-Content $err -ErrorAction SilentlyContinue
}

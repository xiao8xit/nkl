$ErrorActionPreference = 'SilentlyContinue'
$node = 'C:\Program Files\nodejs\node.exe'
$lt = (Get-ChildItem 'C:\Users\*\AppData\Local\npm-cache\_npx\*\node_modules\localtunnel\bin\lt.js' -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
$log = 'C:\stroymat\tunnel-watch.log'
$out = 'C:\stroymat\tunnel.out.log'
$err = 'C:\stroymat\tunnel.err.log'
$urlFile = 'C:\stroymat\tunnel-url.txt'
$preferred = 'stroymat-katalog-78'

function Stop-Tunnel {
  Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*localtunnel*bin*lt.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}
function Get-CurrentUrl {
  $m = Select-String -Path $out -Pattern 'https://[a-z0-9-]+\.loca\.lt' -AllMatches -ErrorAction SilentlyContinue | Select-Object -Last 1
  if ($m) { return $m.Matches[$m.Matches.Count-1].Value }
  return $null
}
function Start-Tunnel {
  Stop-Tunnel
  Start-Sleep -Seconds 2
  foreach ($args in @(
    ('"' + $lt + '" --port 3000 --local-host 127.0.0.1 --subdomain ' + $preferred),
    ('"' + $lt + '" --port 3000 --local-host 127.0.0.1')
  )) {
    Remove-Item $out,$err -Force -ErrorAction SilentlyContinue
    Start-Process -FilePath $node -ArgumentList $args -WorkingDirectory 'C:\stroymat' -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err | Out-Null
    Start-Sleep -Seconds 12
    $u = Get-CurrentUrl
    if ($u) {
      $code = & curl.exe -sS -o NUL -w '%{http_code}' -H 'Bypass-Tunnel-Reminder: true' --max-time 15 "$u/api/catalog"
      if ($code -eq '200') {
        $u | Out-File -Encoding ascii -NoNewline $urlFile
        "$(Get-Date -Format o) up $u" | Out-File -Append -Encoding utf8 $log
        return $u
      }
      "$(Get-Date -Format o) bad url $u code=$code" | Out-File -Append -Encoding utf8 $log
      Stop-Tunnel
      Start-Sleep -Seconds 2
    }
  }
  return $null
}

$fail = 0
while ($true) {
  $u = Get-CurrentUrl
  $ok = $false
  if ($u) {
    $code = & curl.exe -sS -o NUL -w '%{http_code}' -H 'Bypass-Tunnel-Reminder: true' --max-time 12 "$u/api/catalog"
    if ($code -eq '200') { $ok = $true; $fail = 0 }
  }
  if (-not $ok) {
    $fail++
    "$(Get-Date -Format o) down fail=$fail url=$u" | Out-File -Append -Encoding utf8 $log
    if ($fail -ge 2) { $null = Start-Tunnel; $fail = 0 }
  }
  Start-Sleep -Seconds 30
}

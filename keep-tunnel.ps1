$ErrorActionPreference = 'SilentlyContinue'
$dir = $PSScriptRoot
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }
$lt = (Get-ChildItem (Join-Path $env:LOCALAPPDATA 'npm-cache\_npx\*\node_modules\localtunnel\bin\lt.js') -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
$log = Join-Path $dir 'tunnel-watch.log'
$out = Join-Path $dir 'tunnel.out.log'
$err = Join-Path $dir 'tunnel.err.log'
$urlFile = Join-Path $dir 'tunnel-url.txt'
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
  Remove-Item $out,$err -Force -ErrorAction SilentlyContinue
  $args = '"' + $lt + '" --port 3000 --local-host 127.0.0.1 --subdomain ' + $preferred
  Start-Process -FilePath $node -ArgumentList $args -WorkingDirectory $dir -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err | Out-Null
  Start-Sleep -Seconds 12
  $url = Get-CurrentUrl
  if ($url) {
    $url | Out-File -Encoding ascii -NoNewline $urlFile
    Add-Content -Path $log -Encoding utf8 -Value ("$(Get-Date -Format s) STARTED $url")
  } else {
    Add-Content -Path $log -Encoding utf8 -Value ("$(Get-Date -Format s) START_FAILED")
  }
}
function Test-Home {
  $url = Get-CurrentUrl
  if (-not $url) { return $false }
  try {
    $r = curl.exe -sS -I --max-time 10 ($url + '/') 2>$null | Out-String
    return ($r -match '200' -or $r -match '302' -or $r -match '307')
  } catch { return $false }
}

Start-Tunnel
$fail = 0
while ($true) {
  Start-Sleep -Seconds 30
  $ok = Test-Home
  if ($ok) {
    $fail = 0
    Add-Content -Path $log -Encoding utf8 -Value ("$(Get-Date -Format s) OK")
  } else {
    $fail++
    Add-Content -Path $log -Encoding utf8 -Value ("$(Get-Date -Format s) FAIL $fail")
    if ($fail -ge 2) {
      Start-Tunnel
      $fail = 0
    }
  }
}

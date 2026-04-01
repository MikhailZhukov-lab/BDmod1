$serverUrl = "http://127.0.0.1:8000/"
$apiUrl = "${serverUrl}api/state"

$serverOnline = $false

try {
  Invoke-WebRequest -Uri $apiUrl -UseBasicParsing -TimeoutSec 1 | Out-Null
  $serverOnline = $true
} catch {
  $serverOnline = $false
}

if (-not $serverOnline) {
  $nodeCommand = (Get-Command node -ErrorAction Stop).Source
  $serverScript = Join-Path $PSScriptRoot "server.js"
  Start-Process -FilePath $nodeCommand -ArgumentList "`"$serverScript`"" -WorkingDirectory $PSScriptRoot
  Start-Sleep -Milliseconds 900
}

Start-Process $serverUrl

$ErrorActionPreference = 'Stop'
$node = 'C:\Users\Thinh\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
if (-not (Test-Path $node)) {
  $node = (Get-Command node -ErrorAction Stop).Source
}

$env:PORT = '8080'
$env:YOUTUBE_LIVE = '0'
& $node "$PSScriptRoot\server.mjs"

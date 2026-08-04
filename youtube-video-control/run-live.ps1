$ErrorActionPreference = 'Stop'
$node = 'C:\Users\Thinh\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
if (-not (Test-Path $node)) {
  $node = (Get-Command node -ErrorAction Stop).Source
}

if (-not (Test-Path "$PSScriptRoot\.env")) {
  throw 'Chưa có file .env. Hãy sao chép .env.example thành .env và điền OAuth Google.'
}

& $node "$PSScriptRoot\server.mjs"

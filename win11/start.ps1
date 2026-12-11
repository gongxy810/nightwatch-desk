Set-Location -Path $PSScriptRoot
if (-not (Test-Path node_modules)) { npm ci }
npm start

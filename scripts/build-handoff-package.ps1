param([string]$OutputPath = '')
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$arguments = @((Join-Path $PSScriptRoot 'build-source-package.py'))
if ($OutputPath) { $arguments += @('--output', $OutputPath) }
& python @arguments
exit $LASTEXITCODE

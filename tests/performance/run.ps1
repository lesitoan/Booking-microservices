[CmdletBinding()]
param([switch]$Smoke)

$ErrorActionPreference = 'Stop'
foreach ($scenario in @('qas1', 'qas3')) {
    & (Join-Path $PSScriptRoot ($scenario + '/run.ps1')) -Smoke:$Smoke
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
exit 0

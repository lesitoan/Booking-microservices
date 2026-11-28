[CmdletBinding()]
param([switch]$Smoke)

$ErrorActionPreference = 'Stop'
$originalPath = $env:Path
$repoRoot = Join-Path $PSScriptRoot '../../..'

Push-Location -LiteralPath $repoRoot
try {
    if (-not (Get-Command k6 -CommandType Application -ErrorAction SilentlyContinue)) {
        $portablePattern = Join-Path ([IO.Path]::GetTempPath()) 'booking-qas1-k6-*/k6-v*/k6.exe'
        $portableK6 = Get-ChildItem -Path $portablePattern -File -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTime -Descending |
            Select-Object -First 1
        if (-not $portableK6) {
            throw 'k6 was not found. Install Grafana k6 or add k6.exe to PATH.'
        }
        $env:Path = $portableK6.DirectoryName + [IO.Path]::PathSeparator + $env:Path
    }

    $runnerArgs = @('--env-file=config/test/.env', 'tests/performance/qas1/run.cjs')
    if ($Smoke) {
        $runnerArgs += '--smoke'
    }

    & node @runnerArgs
    $result = $LASTEXITCODE
} finally {
    $env:Path = $originalPath
    Pop-Location
}
exit $result

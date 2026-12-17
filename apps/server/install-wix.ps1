$ErrorActionPreference = 'Stop'
$target = Join-Path $PSScriptRoot '../../.runtime/wix-3.14.1'
if (Test-Path $target) { throw 'WiX destination already exists' }
$package = Join-Path $env:TEMP ( [guid]::NewGuid().ToString() + '.zip' )
try {
    Invoke-WebRequest -UseBasicParsing -Uri 'https://api.nuget.org/v3-flatcontainer/wix/3.14.1/wix.3.14.1.nupkg' -OutFile $package
    Expand-Archive -LiteralPath $package -DestinationPath $target
} finally {
    Remove-Item -LiteralPath $package -ErrorAction SilentlyContinue
}

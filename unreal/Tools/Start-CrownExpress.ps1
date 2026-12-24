[CmdletBinding()]
param(
    [string] $EngineRoot = (Join-Path $env:ProgramFiles 'Epic Games\UE_5.9'),
    [switch] $BuildOnly
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectPath = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\CrownExpress.uproject')).Path
$buildPath = Join-Path $EngineRoot 'Engine\Build\BatchFiles\Build.bat'
$editorPath = Join-Path $EngineRoot 'Engine\Binaries\Win64\UnrealEditor.exe'
if (!(Test-Path -LiteralPath $buildPath -PathType Leaf) -or !(Test-Path -LiteralPath $editorPath -PathType Leaf)) {
    throw "Unreal Engine 5.9 was not found at '$EngineRoot'. Install it in Epic Games Launcher or pass -EngineRoot with your installation path."
}

$generator = Join-Path $PSScriptRoot 'export-deck.mjs'
if (Test-Path -LiteralPath (Join-Path $PSScriptRoot '..\..\vocab-deck.js') -PathType Leaf) {
    & node $generator
    if ($LASTEXITCODE -ne 0) { throw 'The flashcard export failed.' }
}
$deckPath = Join-Path $PSScriptRoot '..\Content\Deck\missed-vocab.json'
if (!(Test-Path -LiteralPath $deckPath -PathType Leaf)) {
    throw 'No local flashcard deck. Place the exported missed-vocab.json under Content\Deck.'
}

& $buildPath CrownExpressEditor Win64 Development "-Project=$projectPath" -WaitMutex
if ($LASTEXITCODE -ne 0) { throw "Unreal Build Tool failed with exit code $LASTEXITCODE." }
if (!$BuildOnly) {
    Start-Process -FilePath $editorPath -ArgumentList @('"' + $projectPath + '"', '-game', '-windowed', '-ResX=1920', '-ResY=1080', '-log')
}

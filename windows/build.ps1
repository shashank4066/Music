param([string]$SDK,[string]$Output)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
if (!$Output) { $Output = Join-Path $root 'build\windows' }
$Output = [System.IO.Path]::GetFullPath($Output)

# ---- WebView2 SDK ----
if (!$SDK) {
    $SDK = Join-Path $root 'build\webview'
    if (!(Test-Path (Join-Path $SDK 'lib\net462\Microsoft.Web.WebView2.Core.dll'))) {
        New-Item -ItemType Directory -Force -Path $SDK | Out-Null
        $version='1.0.3537.50'
        $url="https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile "$SDK.zip"
        Expand-Archive -LiteralPath "$SDK.zip" -DestinationPath $SDK -Force
    }
}
$SDK = [System.IO.Path]::GetFullPath($SDK)
$wvCore = Join-Path $SDK 'lib\net462\Microsoft.Web.WebView2.Core.dll'
$wvWpf = Join-Path $SDK 'lib\net462\Microsoft.Web.WebView2.Wpf.dll'
$wvLoader = Join-Path $SDK 'runtimes\win-x64\native\WebView2Loader.dll'
foreach ($f in @($wvCore, $wvWpf, $wvLoader)) {
    if (!(Test-Path $f)) { throw "WebView2 SDK file missing: $f" }
}

# ---- Find a Roslyn C# compiler ----
$csc = $null
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
if (Test-Path $vswhere) {
    try {
        $found = & $vswhere -latest -products * -requires Microsoft.Component.MSBuild -find 'MSBuild\**\Bin\Roslyn\csc.exe' 2>$null | Select-Object -First 1
        if ($found -and (Test-Path $found)) { $csc = $found }
    } catch { }
}
if (!$csc) {
    $candidates = @(
        (Join-Path $root 'build\roslyn\csc.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\2022\BuildTools\MSBuild\Current\Bin\Roslyn\csc.exe'),
        (Join-Path ${env:ProgramFiles} 'Microsoft Visual Studio\2022\Community\MSBuild\Current\Bin\Roslyn\csc.exe'),
        (Join-Path ${env:ProgramFiles} 'Microsoft Visual Studio\2022\Professional\MSBuild\Current\Bin\Roslyn\csc.exe'),
        (Join-Path ${env:ProgramFiles} 'Microsoft Visual Studio\2022\Enterprise\MSBuild\Current\Bin\Roslyn\csc.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\2019\BuildTools\MSBuild\Current\Bin\Roslyn\csc.exe'),
        (Join-Path ${env:ProgramFiles} 'Microsoft Visual Studio\2019\Community\MSBuild\Current\Bin\Roslyn\csc.exe')
    )
    foreach ($c in $candidates) { if (Test-Path $c) { $csc = $c; break } }
}
if (!$csc) { throw 'Could not find Roslyn csc.exe (Visual Studio / Build Tools with MSBuild is required).' }

# ---- .NET Framework 4.8 reference assemblies ----
$fx = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
if (!(Test-Path (Join-Path $fx 'mscorlib.dll'))) { throw ".NET Framework 4.x not found at $fx" }

$wpf = Join-Path $fx 'WPF'
$refs = @(
    (Join-Path $fx 'mscorlib.dll'),
    (Join-Path $fx 'System.dll'),
    (Join-Path $fx 'System.Core.dll'),
    (Join-Path $fx 'System.Xaml.dll'),
    (Join-Path $fx 'System.Web.Extensions.dll'),
    (Join-Path $fx 'System.Net.Http.dll'),
    (Join-Path $fx 'System.IO.Compression.dll'),
    (Join-Path $fx 'System.IO.Compression.FileSystem.dll'),
    (Join-Path $fx 'System.Drawing.dll'),
    (Join-Path $fx 'System.Windows.Forms.dll'),
    (Join-Path $wpf 'WindowsBase.dll'),
    (Join-Path $wpf 'PresentationCore.dll'),
    (Join-Path $wpf 'PresentationFramework.dll'),
    $wvCore,
    $wvWpf
)
foreach ($r in $refs) { if (!(Test-Path $r)) { throw "Reference assembly missing: $r" } }

# ---- Compile ----
New-Item -ItemType Directory -Force -Path $Output | Out-Null
$sources = Get-ChildItem (Join-Path $root 'windows') -Filter *.cs | ForEach-Object { $_.FullName }
if (!$sources -or $sources.Count -eq 0) { throw 'No C# sources found in windows\' }

$argList = @('/nologo','/noconfig','/nostdlib+','/platform:x64','/target:winexe','/optimize+','/debug-','/utf8output')
$argList += "/out:$Output\Music.exe"
$argList += "/win32icon:$root\music.ico"
foreach ($r in $refs) { $argList += "/r:$r" }
$argList += "/resource:$root\windows\catalog.json,Music.catalog.json"
$argList += "/resource:$root\windows\icons.json,Music.icons.json"
$argList += "/resource:$root\windows\player.html,Music.player.html"
$argList += $sources

& $csc @argList
if ($LASTEXITCODE) { throw 'Compilation failed' }

# ---- Assemble the portable app folder ----
Set-Content -LiteralPath "$Output\build.txt" -Value ([int]$env:GITHUB_RUN_NUMBER) -Encoding Ascii
Copy-Item (Join-Path $root 'windows\player.html') $Output -Force
Copy-Item $wvCore, $wvWpf, $wvLoader $Output -Force
foreach ($f in @('LICENSE.txt','NOTICE.txt')) {
    $src = Join-Path $SDK $f
    if (Test-Path $src) { Copy-Item $src $Output -Force }
}
Copy-Item (Join-Path $root 'music.ico') (Join-Path $Output 'music.ico') -Force

if (Test-Path "$Output.zip") { Remove-Item "$Output.zip" -Force }
# Antivirus scanners can briefly lock the freshly written exe; retry the archive step.
$zipped = $false
for ($attempt = 0; $attempt -lt 6 -and !$zipped; $attempt++) {
    try {
        Compress-Archive -Path "$Output\*" -DestinationPath "$Output.zip" -Force
        $zipped = $true
    } catch {
        if ($attempt -eq 5) { throw }
        Start-Sleep -Milliseconds 900
        if (Test-Path "$Output.zip") { Remove-Item "$Output.zip" -Force -ErrorAction SilentlyContinue }
    }
}
Write-Host "Built $Output\Music.exe and $Output.zip"

param([string]$SDK,[string]$Output)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
if (!$Output) { $Output = Join-Path $root 'build\windows' }
if (!$SDK) {
    $SDK = Join-Path $root 'build\webview'
    New-Item -ItemType Directory -Force -Path $SDK | Out-Null
    $version='1.0.3537.50'
    $url="https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile "$SDK.zip"
    Expand-Archive -LiteralPath "$SDK.zip" -DestinationPath $SDK -Force
}
New-Item -ItemType Directory -Force -Path $Output | Out-Null
Copy-Item "$root\docs" $Output -Recurse -Force
Copy-Item "$SDK\lib\net462\Microsoft.Web.WebView2.Core.dll","$SDK\lib\net462\Microsoft.Web.WebView2.WinForms.dll","$SDK\runtimes\win-x64\native\WebView2Loader.dll","$SDK\LICENSE.txt","$SDK\NOTICE.txt" $Output -Force
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /platform:x64 /target:winexe "/out:$Output\Music.exe" "/win32icon:$root\music.ico" "/reference:$Output\Microsoft.Web.WebView2.Core.dll" "/reference:$Output\Microsoft.Web.WebView2.WinForms.dll" "$root\windows\Music.cs"
if ($LASTEXITCODE) {throw 'Compilation failed'}
Compress-Archive -Path "$Output\*" -DestinationPath "$Output.zip" -Force

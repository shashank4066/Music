param(
  [string]$Jdk=$env:JAVA_HOME,
  [string]$Tools="$env:ANDROID_HOME\build-tools\35.0.0",
  [string]$Platform="$env:ANDROID_HOME\platforms\android-35\android.jar",
  [string]$Output
)
$ErrorActionPreference='Stop'
$root = Split-Path $PSScriptRoot -Parent
if (!$Output) { $Output = Join-Path $root 'build\android' }
$env:JAVA_HOME=$Jdk
$env:Path="$Jdk\bin;"+$env:Path
function Invoke-BuildStep {
  $exe=$args[0]
  $params=$args[1..($args.Length-1)]
  & $exe @params
  if ($LASTEXITCODE -ne 0) {throw "Build failed at $exe"}
}
New-Item -ItemType Directory -Force -Path "$Output\res\drawable-nodpi","$Output\classes","$Output\dex" | Out-Null
Copy-Item "$root\docs\icon192.png" "$Output\res\drawable-nodpi\music.png" -Force
Invoke-BuildStep "$Tools\aapt2.exe" compile --dir "$Output\res" -o "$Output\res.zip"
Invoke-BuildStep "$Tools\aapt2.exe" link --version-code 3 -I $Platform --manifest "$root\android\AndroidManifest.xml" -A "$root\docs" -o "$Output\base.apk" "$Output\res.zip"
Invoke-BuildStep "$Jdk\bin\javac.exe" --release 8 -encoding UTF-8 -classpath $Platform -d "$Output\classes" "$root\android\MainActivity.java"
Invoke-BuildStep "$Jdk\bin\jar.exe" cf "$Output\classes.jar" -C "$Output\classes" .
Invoke-BuildStep "$Jdk\bin\java.exe" -cp "$Tools\lib\d8.jar" com.android.tools.r8.D8 --min-api 26 --lib $Platform --output "$Output\dex" "$Output\classes.jar"
Invoke-BuildStep "$Jdk\bin\jar.exe" uf "$Output\base.apk" -C "$Output\dex" classes.dex
Invoke-BuildStep "$Tools\zipalign.exe" -f 4 "$Output\base.apk" "$Output\aligned.apk"
# Local testing only. Do not use this test key for a store release.
if (!(Test-Path "$Output\debug.keystore")) {
  Invoke-BuildStep "$Jdk\bin\keytool.exe" -genkeypair -storetype JKS -keystore "$Output\debug.keystore" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 9000 -dname 'CN=Android Debug,O=Android,C=US'
}
Invoke-BuildStep "$Jdk\bin\java.exe" -jar "$Tools\lib\apksigner.jar" sign --ks "$Output\debug.keystore" --ks-pass pass:android --out "$Output\Music.apk" "$Output\aligned.apk"
Invoke-BuildStep "$Jdk\bin\java.exe" -jar "$Tools\lib\apksigner.jar" verify --verbose "$Output\Music.apk"

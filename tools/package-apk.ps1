param(
  [ValidateSet('debug', 'release')]
  [string]$Variant = 'debug'
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$webDir = Join-Path $repoRoot 'web'
$androidDir = Join-Path $webDir 'android'
$releaseDir = Join-Path $repoRoot 'release'
$tcDir = Join-Path $releaseDir 'android-toolchain'

if (Test-Path (Join-Path $tcDir 'jdk21\bin\java.exe')) {
  $env:JAVA_HOME = Join-Path $tcDir 'jdk21'
  $env:GRADLE_USER_HOME = Join-Path $tcDir 'gradle-home'
  $env:Path = "$env:JAVA_HOME\bin;$env:Path"
}
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue) -and (Test-Path 'C:\Program Files\nodejs')) {
  $env:Path = "$env:Path;C:\Program Files\nodejs"
}
if (Test-Path (Join-Path $tcDir 'sdk')) {
  $env:ANDROID_HOME = Join-Path $tcDir 'sdk'
  $env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
}
if (-not $env:ANDROID_HOME) {
  throw '未检测到 ANDROID_HOME，请先配置 Android SDK 或确认 release/android-toolchain/sdk 存在。'
}

$sdkEscaped = $env:ANDROID_HOME.Replace('\', '\\').Replace(':', '\:')
Set-Content -Path (Join-Path $androidDir 'local.properties') -Value "sdk.dir=$sdkEscaped" -Encoding ASCII

Push-Location $webDir
try {
  Write-Host '[1/3] 构建前端静态资源 (Vite)...'
  & npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw '前端构建失败' }

  Write-Host '[2/3] 同步资源到 Capacitor Android 工程...'
  & npx.cmd cap sync android
  if ($LASTEXITCODE -ne 0) { throw 'Capacitor 同步失败' }
} finally {
  Pop-Location
}

Push-Location $androidDir
try {
  $gradleTask = if ($Variant -eq 'release') { 'assembleRelease' } else { 'assembleDebug' }
  Write-Host "[3/3] 执行 Gradle $gradleTask 编译 APK..."
  & .\gradlew.bat $gradleTask --no-daemon
  if ($LASTEXITCODE -ne 0) { throw 'Gradle 编译 APK 失败' }
} finally {
  Pop-Location
}

New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
$apkSrc = if ($Variant -eq 'release') {
  Get-ChildItem -Path (Join-Path $androidDir 'app\build\outputs\apk\release\*.apk') | Select-Object -First 1
} else {
  Get-ChildItem -Path (Join-Path $androidDir 'app\build\outputs\apk\debug\*.apk') | Select-Object -First 1
}
if (-not $apkSrc) { throw '未找到生成的 APK 文件' }

$dateTag = Get-Date -Format 'yyyyMMdd'
$outApk = Join-Path $releaseDir "BurnHero-v0.1.0-$Variant-$dateTag.apk"
Copy-Item -Path $apkSrc.FullName -Destination $outApk -Force
$sha = (Get-FileHash -Path $outApk -Algorithm SHA256).Hash.ToLower()
Set-Content -Path "$outApk.sha256.txt" -Value "$sha  $(Split-Path -Leaf $outApk)" -Encoding UTF8

Write-Host "APK 已生成: $outApk"
Write-Host "SHA256: $sha"

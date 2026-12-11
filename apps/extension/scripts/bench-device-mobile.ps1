<#
.SYNOPSIS
  On-device mobile perf roteiro (diagnostic, not a test).

.DESCRIPTION
  Measures the PRODUCTION build on a real Galaxy-class phone through adb:
  gfxinfo frame stats around scripted vertical scrolls, a folder swipe and
  a quick-links drag, plus screencaps mid-swipe. Run after the build folder
  is on the device (expected at /sdcard/ktab-mv3, loaded the same way as
  previous rounds) and the extension's newtab is the active home page.

  This script never pushes files. Optional CDP probe: if the browser
  exposes chrome_devtools_remote, `adb forward` + /json/list prints the
  target; the desktop probe (bench-mobile-perf.mjs) can then attach with
  Playwright connectOverCDP instead of launching.

.PARAMETER Package
  Android package hosting the extension (default com.vivaldi.browser).

.PARAMETER Width
  Device pixel width for swipe coordinates (default 1080, Galaxy A35).

.PARAMETER Height
  Device pixel height (default 2340, Galaxy A35).

.EXAMPLE
  pwsh -File scripts/bench-device-mobile.ps1
  pwsh -File scripts/bench-device-mobile.ps1 -Package com.brave.browser
#>
param(
	[string]$Package = "com.vivaldi.browser",
	[int]$Width = 1080,
	[int]$Height = 2340,
	[string]$OutDir = "scripts/results/device"
)

$ErrorActionPreference = "Continue"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$dump = Join-Path $OutDir "gfxinfo-$stamp.txt"

Write-Host "== devices =="
adb devices
$device = (adb devices | Select-String "`tdevice$").Count
if ($device -eq 0) {
	Write-Host "No device attached. Connect the Galaxy (USB debugging) and re-run."
	Write-Host "Expected on the device before measuring:"
	Write-Host "  1. Current build loaded (folder /sdcard/ktab-mv3 per previous rounds)."
	Write-Host "  2. kTab newtab open and foregrounded (open a new tab yourself)."
	exit 1
}

Write-Host "== package =="
adb shell pm path $Package
adb shell wm size

Write-Host "== optional CDP probe (best-effort) =="
adb forward tcp:9222 localabstract:chrome_devtools_remote 2>$null | Out-Null
try {
	$targets = Invoke-RestMethod -Uri "http://localhost:9222/json/list" -TimeoutSec 5
	$targets | Format-Table type, title, url | Out-String | Write-Host
	Write-Host "CDP target found: attach bench-mobile-perf.mjs via connectOverCDP(http://localhost:9222)."
}
catch {
	Write-Host "No CDP target exposed (browser not launched with remote debugging)."
	Write-Host "Falling back to gfxinfo measurement below."
}

Write-Host "== gfxinfo reset =="
adb shell dumpsys gfxinfo $Package reset | Out-Null

# Coordinates scale from the reference device (1080x2340).
$cx = [int]($Width * 0.5)
$scrollFar = [int]($Height * 0.77)
$scrollNear = [int]($Height * 0.38)
$gridY = [int]($Height * 0.60)
$swipeFrom = [int]($Width * 0.83)
$swipeTo = [int]($Width * 0.19)

Write-Host "== vertical scrolls (4x) =="
1..4 | ForEach-Object {
	adb shell input swipe $cx $scrollFar $cx $scrollNear 250
	Start-Sleep -Milliseconds 150
}
Start-Sleep -Milliseconds 400

Write-Host "== folder swipe (continuous pager) =="
1..3 | ForEach-Object {
	adb shell input swipe $swipeFrom $gridY $swipeTo $gridY 300
	Start-Sleep -Milliseconds 250
	adb shell screencap -p "/sdcard/ktab-swipe-$_.png"
	adb pull "/sdcard/ktab-swipe-$_.png" "$OutDir/swipe-$stamp-$_.png" | Out-Null
}

Write-Host "== quick-links drag =="
# Rail sits below the hero; drag across it twice.
$railY = [int]($Height * 0.42)
1..2 | ForEach-Object {
	adb shell input swipe ([int]($Width * 0.62)) $railY ([int]($Width * 0.30)) $railY 280
	Start-Sleep -Milliseconds 200
}

Write-Host "== gfxinfo dump =="
adb shell dumpsys gfxinfo $Package framestats | Out-File -Encoding utf8 $dump
Get-Content $dump | Select-String -Pattern "Total frames|Janky frames|50th percentile|90th percentile|95th percentile|99th percentile|HISTOGRAM|Number Missed Vsync|Number High Input Latency|Number Slow UI thread|Number Slow bitmap uploads|Number Slow issue draw commands|Number Frame deadline missed" | ForEach-Object { $_.Line.Trim() }
Write-Host ""
Write-Host "Full framestats: $dump"
Write-Host "Screencaps: $OutDir/swipe-$stamp-*.png"
Write-Host ""
Write-Host "Interpretation: compare Janky frames % and 90th/95th percentile frame times"
Write-Host "between (a) flat vs liquid appearance and (b) this device vs the desktop"
Write-Host "emulation probe (scripts/results/mobile-perf-*.json, 4x CPU throttle)."

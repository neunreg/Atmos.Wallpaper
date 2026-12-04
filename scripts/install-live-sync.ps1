# Atmos Wallpaper — Headless Live-Sync Windows Task Scheduler Installer
# Registers a hidden background task that updates your Windows desktop wallpaper
# with live time-of-day lighting and weather while using 0 MB idle RAM.

param(
    [ValidateRange(1, 1440)]
    [int]$IntervalMinutes = 20,
    [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$TaskName = 'AtmosWallpaperLiveSync'
$RepoDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

if ($Uninstall) {
    $existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($existing) {
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
        Write-Host "Removed Windows Scheduled Task '$TaskName'." -ForegroundColor Green
    } else {
        Write-Host "Scheduled Task '$TaskName' is not currently installed." -ForegroundColor Yellow
    }
    exit 0
}

$npmCmd = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
if (-not $npmCmd) {
    $npmCmd = 'npm.cmd'
}

$escapedRepo = $RepoDir.Replace("'", "''")
$escapedNpm = $npmCmd.Replace("'", "''")
$psArgs = "-NoProfile -NonInteractive -WindowStyle Hidden -Command `"Set-Location -LiteralPath '$escapedRepo'; & '$escapedNpm' run sync`""

$action = New-ScheduledTaskAction `
    -Execute 'powershell.exe' `
    -Argument $psArgs `
    -WorkingDirectory $RepoDir

$repeatTrigger = New-ScheduledTaskTrigger `
    -Once `
    -At (Get-Date).AddMinutes(1) `
    -RepetitionInterval (New-TimeSpan -Minutes $IntervalMinutes)

$logonTrigger = New-ScheduledTaskTrigger `
    -AtLogOn `
    -User $env:USERNAME

$settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -Hidden `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 5) `
    -MultipleInstances IgnoreNew

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $action `
    -Trigger @($repeatTrigger, $logonTrigger) `
    -Settings $settings `
    -Description "Updates your Atmos Wallpaper desktop background every $IntervalMinutes minutes with live time & weather (0 MB idle RAM)." `
    -Force | Out-Null

Write-Host "Installed hidden Scheduled Task '$TaskName' (every $IntervalMinutes minutes + at logon)." -ForegroundColor Green
Write-Host "Repo:   $RepoDir" -ForegroundColor Cyan
Write-Host "Config: $env:LOCALAPPDATA\AtmosWallpaper\config.json" -ForegroundColor Cyan
Write-Host "To uninstall later, run: powershell -ExecutionPolicy Bypass -File scripts\install-live-sync.ps1 -Uninstall" -ForegroundColor DarkGray

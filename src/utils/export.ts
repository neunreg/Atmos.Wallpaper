import type { SceneConfig, WallpaperStyle } from '../types/scene';
import { DEFAULT_SCENE_CONFIG } from '../types/scene';

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSvg(svg: string, seed: string, resolutionId: string): void {
  downloadTextFile(`ridgecraft-${seed}-${resolutionId}.svg`, svg, 'image/svg+xml;charset=utf-8');
}

export async function downloadPng(
  svg: string,
  width: number,
  height: number,
  seed: string,
  resolutionId: string,
): Promise<void> {
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to rasterize SVG to PNG.'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed.'))),
        'image/png',
        1.0,
      );
    });

    const pngUrl = URL.createObjectURL(pngBlob);
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `ridgecraft-${seed}-${resolutionId}-${width}x${height}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const VALID_STYLES: WallpaperStyle[] = [
  'wilderness',
  'horizon-lake',
  'silk-waves',
  'liquid-obsidian',
  'fluted-glass',
];

const VALID_PALETTES = [
  'dynamic',
  'glacier-watch',
  'shoshone-dusk',
  'wyoming-ember',
  'cascade-dawn',
  'midnight-pines',
  'alpine-mist',
  'emerald-lake',
  'cobalt-silk',
  'neon-velvet',
  'obsidian-chrome',
  'bauhaus-prism',
  'aurora-borealis',
];

/**
 * Encodes key SceneConfig parameters into URL query string for easy sharing.
 */
export function encodeSceneToQuery(config: SceneConfig): string {
  const params = new URLSearchParams();
  params.set('style', config.style);
  params.set('seed', config.seed);
  params.set('palette', config.paletteId);
  params.set('time', config.timeOfDay.toFixed(2));
  params.set('weather', config.weather);
  params.set('ridges', String(config.ridgeCount));
  params.set('trees', config.treeDensity.toFixed(2));
  params.set('mist', config.mistIntensity.toFixed(2));
  params.set('grain', config.grainIntensity.toFixed(2));
  params.set('landmark', config.landmark);
  params.set('lines', config.showPowerLines ? '1' : '0');
  params.set('river', config.showRiver ? '1' : '0');
  params.set('boat', config.showBoat ? '1' : '0');
  params.set('soft', config.softness.toFixed(2));
  params.set('flutes', String(config.fluteCount));
  params.set('res', config.resolutionId);
  if (config.hueShift !== 0) params.set('hue', String(Math.round(config.hueShift)));
  return params.toString();
}

export function decodeSceneFromQuery(search: string): Partial<SceneConfig> {
  const params = new URLSearchParams(search);
  const partial: Partial<SceneConfig> = {};

  const style = params.get('style');
  if (style && VALID_STYLES.includes(style as WallpaperStyle)) {
    partial.style = style as WallpaperStyle;
  }

  const seed = params.get('seed');
  if (seed) partial.seed = seed.slice(0, 48);

  const palette = params.get('palette');
  if (palette && VALID_PALETTES.includes(palette)) {
    partial.paletteId = palette as SceneConfig['paletteId'];
  }

  const time = Number(params.get('time'));
  if (Number.isFinite(time) && time >= 0 && time <= 24) partial.timeOfDay = time;

  const weather = params.get('weather');
  if (weather && ['clear', 'mist', 'overcast', 'rain', 'snow', 'storm'].includes(weather)) {
    partial.weather = weather as SceneConfig['weather'];
  }

  const ridges = Number(params.get('ridges'));
  if (Number.isFinite(ridges) && ridges >= 4 && ridges <= 6) partial.ridgeCount = ridges;

  const trees = Number(params.get('trees'));
  if (Number.isFinite(trees) && trees >= 0 && trees <= 1) partial.treeDensity = trees;

  const mist = Number(params.get('mist'));
  if (Number.isFinite(mist) && mist >= 0 && mist <= 1) partial.mistIntensity = mist;

  const grain = Number(params.get('grain'));
  if (Number.isFinite(grain) && grain >= 0 && grain <= 1) partial.grainIntensity = grain;

  const landmark = params.get('landmark');
  if (landmark && ['watchtower', 'cabin', 'hiker', 'none'].includes(landmark)) {
    partial.landmark = landmark as SceneConfig['landmark'];
  }

  const lines = params.get('lines');
  if (lines === '0' || lines === '1') partial.showPowerLines = lines === '1';

  const river = params.get('river');
  if (river === '0' || river === '1') partial.showRiver = river === '1';

  const boat = params.get('boat');
  if (boat === '0' || boat === '1') partial.showBoat = boat === '1';

  const soft = Number(params.get('soft'));
  if (Number.isFinite(soft) && soft >= 0 && soft <= 1) partial.softness = soft;

  const flutes = Number(params.get('flutes'));
  if (Number.isFinite(flutes) && flutes >= 8 && flutes <= 32) partial.fluteCount = flutes;

  const res = params.get('res');
  if (res) partial.resolutionId = res;

  const hue = Number(params.get('hue'));
  if (Number.isFinite(hue) && hue >= -180 && hue <= 180) partial.hueShift = hue;

  return partial;
}

export function mergeWithDefaultConfig(partial: Partial<SceneConfig>): SceneConfig {
  return { ...DEFAULT_SCENE_CONFIG, ...partial };
}

/**
 * Generates a clean, auditable Windows PowerShell script that applies the latest
 * downloaded RidgeCraft PNG wallpaper to the Windows desktop and optionally registers
 * a daily refresh reminder / rotation task.
 */
export function generateWindowsApplyScript(options: {
  wallpaperFolder: string;
  enableDailyRotation: boolean;
  rotationHour: number;
}): string {
  const folder = options.wallpaperFolder.replace(/"/g, '');
  const hourStr = String(options.rotationHour).padStart(2, '0') + ':00';

  return `# RidgeCraft — Windows Desktop Wallpaper Helper
# Applies the latest RidgeCraft PNG wallpaper in "${folder}" to your Windows desktop.

param(
    [string]$Folder = "${folder}",
    [switch]$Random
)

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class RidgeCraftWallpaper {
    [DllImport("user32.dll", CharSet = CharSet.Auto)]
    public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
"@

$files = Get-ChildItem -Path $Folder -Filter "ridgecraft-*.png" -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending

if (-not $files -or $files.Count -eq 0) {
    Write-Host "No ridgecraft-*.png files found in $Folder. Export a PNG from RidgeCraft first!" -ForegroundColor Yellow
    exit 1
}

$target = if ($Random -and $files.Count -gt 1) {
    $files | Get-Random
} else {
    $files[0]
}

$SPI_SETDESKWALLPAPER = 0x0014
$SPIF_UPDATEINIFILE   = 0x01
$SPIF_SENDCHANGE      = 0x02

[RidgeCraftWallpaper]::SystemParametersInfo($SPI_SETDESKWALLPAPER, 0, $target.FullName, $SPIF_UPDATEINIFILE -bor $SPIF_SENDCHANGE) | Out-Null
Write-Host "Applied RidgeCraft wallpaper: $($target.Name)" -ForegroundColor Green
${
  options.enableDailyRotation
    ? `
# --- Optional: Register a Daily Windows Scheduled Task (${hourStr}) ---
# Run the following two lines once in PowerShell to auto-rotate your exported RidgeCraft scenes daily:
# $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \`"$PSCommandPath\`" -Random"
# Register-ScheduledTask -TaskName "RidgeCraftDailyWallpaper" -Action $action -Trigger (New-ScheduledTaskTrigger -Daily -At "${hourStr}") -Force
`
    : ''
}`;
}

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { generateWallpaperSvg } from '../src/engine/generator';
import { fetchWeatherByCity, fetchWeatherByCoords } from '../src/services/weather';
import { DEFAULT_SCENE_CONFIG, type SceneConfig } from '../src/types/scene';

export interface LiveSyncOptions {
  city?: string;
  latitude?: number;
  longitude?: number;
  syncTime?: boolean;
  syncWeather?: boolean;
}

export type LiveSyncConfig = SceneConfig & {
  liveSync?: LiveSyncOptions;
};

interface SyncState {
  activeSlot: 'a' | 'b';
  lastSignature: string;
  updatedAt: number;
}

interface CliArgs {
  configPath?: string;
  force: boolean;
  dryRun: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const result: CliArgs = {
    force: false,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--force') {
      result.force = true;
    } else if (arg === '--dry-run') {
      result.dryRun = true;
    } else if (arg === '--config' && argv[i + 1]) {
      result.configPath = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--config=')) {
      result.configPath = arg.slice('--config='.length);
    }
  }

  return result;
}

function getDataDir(): string {
  const localAppData =
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(localAppData, 'AtmosWallpaper');
}

function loadOrCreateConfig(configPath: string): LiveSyncConfig {
  fs.mkdirSync(path.dirname(configPath), { recursive: true });

  if (!fs.existsSync(configPath)) {
    const defaultConfig: LiveSyncConfig = {
      ...DEFAULT_SCENE_CONFIG,
      liveTimeSync: true,
      liveSync: {
        syncTime: true,
        syncWeather: true,
      },
    };
    fs.writeFileSync(configPath, `${JSON.stringify(defaultConfig, null, 2)}\n`, 'utf8');
    console.log(`[Atmos Wallpaper] Created default config at ${configPath}`);
    return defaultConfig;
  }

  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as Partial<LiveSyncConfig>;
  return {
    ...DEFAULT_SCENE_CONFIG,
    ...parsed,
    liveSync: {
      syncTime: true,
      syncWeather: true,
      ...parsed.liveSync,
    },
  };
}

function loadState(statePath: string): SyncState | null {
  if (!fs.existsSync(statePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Partial<SyncState>;
    if (
      (parsed.activeSlot === 'a' || parsed.activeSlot === 'b') &&
      typeof parsed.lastSignature === 'string'
    ) {
      return {
        activeSlot: parsed.activeSlot,
        lastSignature: parsed.lastSignature,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
      };
    }
  } catch {
    // Ignore corrupted state and re-render cleanly
  }
  return null;
}

function saveState(statePath: string, state: SyncState): void {
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

function applyWindowsWallpaper(imagePath: string): void {
  const escaped = imagePath.replace(/'/g, "''");
  const psCommand = [
    "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class AtmosWallpaperNative { [DllImport(\"user32.dll\", CharSet = CharSet.Auto)] public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni); }'",
    `[AtmosWallpaperNative]::SystemParametersInfo(0x0014, 0, '${escaped}', 0x01 -bor 0x02) | Out-Null`,
  ].join('; ');

  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', psCommand],
    { stdio: 'pipe' },
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const dataDir = getDataDir();
  fs.mkdirSync(dataDir, { recursive: true });

  const configPath = args.configPath
    ? path.resolve(args.configPath)
    : path.join(dataDir, 'config.json');
  const statePath = path.join(dataDir, 'state.json');

  const config = loadOrCreateConfig(configPath);
  const liveSync = config.liveSync ?? {};

  const effectiveConfig: SceneConfig = {
    style: config.style,
    seed: config.seed,
    paletteId: config.paletteId,
    timeOfDay: config.timeOfDay,
    liveTimeSync: config.liveTimeSync,
    weather: config.weather,
    ridgeCount: config.ridgeCount,
    treeDensity: config.treeDensity,
    mistIntensity: config.mistIntensity,
    grainIntensity: config.grainIntensity,
    landmark: config.landmark,
    landmarks: config.landmarks,
    showPowerLines: config.showPowerLines,
    showRiver: config.showRiver,
    showBirds: config.showBirds,
    showClouds: config.showClouds,
    showStars: config.showStars,
    showBoat: config.showBoat,
    sanctuaryLandmark: config.sanctuaryLandmark,
    showCityLights: config.showCityLights,
    showShootingStar: config.showShootingStar,
    pixelScale: config.pixelScale,
    abstractMode: config.abstractMode,
    showHalftone: config.showHalftone,
    asciiDensity: config.asciiDensity,
    asciiCharset: config.asciiCharset,
    showScanlines: config.showScanlines,
    resolutionId: config.resolutionId,
    hueShift: config.hueShift,
  };

  if (liveSync.syncTime !== false) {
    const now = new Date();
    effectiveConfig.timeOfDay = now.getHours() + now.getMinutes() / 60;
    effectiveConfig.liveTimeSync = true;
  }

  let weatherNote = `${effectiveConfig.weather} (saved)`;
  if (liveSync.syncWeather !== false) {
    const hasCoords =
      typeof liveSync.latitude === 'number' &&
      Number.isFinite(liveSync.latitude) &&
      typeof liveSync.longitude === 'number' &&
      Number.isFinite(liveSync.longitude);
    const city = typeof liveSync.city === 'string' ? liveSync.city.trim() : '';

    if (hasCoords || city) {
      try {
        const live = hasCoords
          ? await fetchWeatherByCoords(
              liveSync.latitude!,
              liveSync.longitude!,
              city || 'Local Weather',
            )
          : await fetchWeatherByCity(city);
        effectiveConfig.weather = live.condition;
        weatherNote = `${live.condition} (${live.locationName}, ${live.temperatureC}°C)`;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(
          `[Atmos Wallpaper] Weather fetch failed (${msg}); falling back to saved weather "${effectiveConfig.weather}".`,
        );
      }
    }
  }

  const timeBucket = Math.floor(effectiveConfig.timeOfDay * 4);
  const signature = JSON.stringify({
    seed: effectiveConfig.seed,
    style: effectiveConfig.style,
    paletteId: effectiveConfig.paletteId,
    hueShift: effectiveConfig.hueShift,
    weather: effectiveConfig.weather,
    timeBucket,
    resolutionId: effectiveConfig.resolutionId,
    ridgeCount: effectiveConfig.ridgeCount,
    treeDensity: effectiveConfig.treeDensity,
    mistIntensity: effectiveConfig.mistIntensity,
    grainIntensity: effectiveConfig.grainIntensity,
    landmark: effectiveConfig.landmark,
    landmarks: effectiveConfig.landmarks,
    showPowerLines: effectiveConfig.showPowerLines,
    showRiver: effectiveConfig.showRiver,
    showBirds: effectiveConfig.showBirds,
    showClouds: effectiveConfig.showClouds,
    showStars: effectiveConfig.showStars,
    showBoat: effectiveConfig.showBoat,
    sanctuaryLandmark: effectiveConfig.sanctuaryLandmark,
    showCityLights: effectiveConfig.showCityLights,
    showShootingStar: effectiveConfig.showShootingStar,
    pixelScale: effectiveConfig.pixelScale,
    abstractMode: effectiveConfig.abstractMode,
    showHalftone: effectiveConfig.showHalftone,
    asciiDensity: effectiveConfig.asciiDensity,
    asciiCharset: effectiveConfig.asciiCharset,
    showScanlines: effectiveConfig.showScanlines,
  });

  const state = loadState(statePath);
  if (state && state.lastSignature === signature && !args.force) {
    console.log(
      `[Atmos Wallpaper] Up to date (slot ${state.activeSlot}, bucket ${timeBucket}, ${weatherNote}). Skipping render.`,
    );
    process.exit(0);
  }

  const startedAt = Date.now();
  const { svg, width, height } = generateWallpaperSvg(effectiveConfig);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: { loadSystemFonts: true },
  });
  const pngBuffer = resvg.render().asPng();

  const prevSlot: 'a' | 'b' = state?.activeSlot === 'a' ? 'a' : 'b';
  const nextSlot: 'a' | 'b' = prevSlot === 'a' ? 'b' : 'a';
  const nextPath = path.join(dataDir, `wallpaper-${nextSlot}.png`);
  const prevPath = path.join(dataDir, `wallpaper-${prevSlot}.png`);

  fs.writeFileSync(nextPath, pngBuffer);
  const elapsedMs = Date.now() - startedAt;
  const sizeKb = Math.round(pngBuffer.length / 1024);

  if (args.dryRun) {
    console.log(
      `[Atmos Wallpaper] Dry run complete in ${elapsedMs}ms -> ${nextPath} (${width}x${height}, ${sizeKb} KB, ${weatherNote}). Desktop wallpaper not modified.`,
    );
    return;
  }

  if (process.platform === 'win32') {
    applyWindowsWallpaper(nextPath);
  } else {
    console.warn(
      `[Atmos Wallpaper] Non-Windows platform (${process.platform}); wrote ${nextPath} without calling SystemParametersInfo.`,
    );
  }

  try {
    if (fs.existsSync(prevPath)) {
      fs.unlinkSync(prevPath);
    }
  } catch {
    // Ignore cleanup errors if previous slot does not exist or is locked
  }

  saveState(statePath, {
    activeSlot: nextSlot,
    lastSignature: signature,
    updatedAt: Date.now(),
  });

  console.log(
    `[Atmos Wallpaper] Applied ${path.basename(nextPath)} in ${elapsedMs}ms (${width}x${height}, ${sizeKb} KB, ${weatherNote}).`,
  );
}

main().catch((err) => {
  console.error('[Atmos Wallpaper] Live sync failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});

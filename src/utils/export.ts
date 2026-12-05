import type {
  AbstractMode,
  AsciiCharset,
  AsciiDensity,
  LandmarkType,
  PaletteId,
  PixelScale,
  SanctuaryLandmark,
  SceneConfig,
  WallpaperStyle,
} from '../types/scene';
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
  downloadTextFile(
    `atmos-wallpaper-${seed}-${resolutionId}.svg`,
    svg,
    'image/svg+xml;charset=utf-8',
  );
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
    link.download = `atmos-wallpaper-${seed}-${resolutionId}-${width}x${height}.png`;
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
  'torii-sanctuary',
  'midnight-city',
  'windmill-meadow',
  'pixel-lighthouse',
  'abstract-waves',
  'ascii-art',
];

const VALID_PALETTES: PaletteId[] = [
  'dynamic',
  'glacier-watch',
  'shoshone-dusk',
  'midnight-pines',
  'wyoming-ember',
  'cascade-dawn',
  'alpine-mist',
  'emerald-lake',
  'aurora-borealis',
  'mint-skyline',
  'silk-ember',
  'cobalt-prism',
  'terminal-phosphor',
];

const VALID_LANDMARKS: LandmarkType[] = [
  'watchtower',
  'cabin',
  'hiker',
  'campfire',
  'observatory',
  'none',
];

const VALID_SANCTUARY_LANDMARKS: SanctuaryLandmark[] = [
  'valley-torii',
  'summit-torii',
  'arch-bridge',
];

const VALID_PIXEL_SCALES: PixelScale[] = ['fine', 'medium', 'chunky'];

const VALID_ABSTRACT_MODES: AbstractMode[] = ['silk-ribbons', 'fluted-glass', 'eclipse-orb'];

const VALID_ASCII_DENSITIES: AsciiDensity[] = ['compact', 'balanced', 'detailed'];

const VALID_ASCII_CHARSETS: AsciiCharset[] = ['classic', 'blocks', 'matrix'];

function parseNumericParam(
  params: URLSearchParams,
  key: string,
  min: number,
  max: number,
): number | undefined {
  const raw = params.get(key);
  if (raw === null || raw.trim() === '') return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) return undefined;
  return value;
}

/**
 * Encodes key SceneConfig parameters into URL query string for easy sharing.
 */
export function encodeSceneToQuery(config: SceneConfig): string {
  const params = new URLSearchParams();
  params.set('style', config.style);
  params.set('seed', config.seed);
  params.set('palette', config.paletteId);
  params.set('time', config.timeOfDay.toFixed(2));
  params.set('live', config.liveTimeSync ? '1' : '0');
  params.set('weather', config.weather);
  params.set('ridges', String(config.ridgeCount));
  params.set('trees', config.treeDensity.toFixed(2));
  params.set('mist', config.mistIntensity.toFixed(2));
  params.set('grain', config.grainIntensity.toFixed(2));
  params.set('landmark', config.landmark);
  params.set('lms', config.landmarks.length > 0 ? config.landmarks.join(',') : 'none');
  params.set('lines', config.showPowerLines ? '1' : '0');
  params.set('river', config.showRiver ? '1' : '0');
  params.set('birds', config.showBirds ? '1' : '0');
  params.set('clouds', config.showClouds ? '1' : '0');
  params.set('stars', config.showStars ? '1' : '0');
  params.set('boat', config.showBoat ? '1' : '0');
  params.set('sanctuary', config.sanctuaryLandmark);
  params.set('lights', config.showCityLights ? '1' : '0');
  params.set('meteor', config.showShootingStar ? '1' : '0');
  params.set('px', config.pixelScale);
  params.set('abstract', config.abstractMode);
  params.set('halftone', config.showHalftone ? '1' : '0');
  params.set('adens', config.asciiDensity);
  params.set('achar', config.asciiCharset);
  params.set('scan', config.showScanlines ? '1' : '0');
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
  if (palette && VALID_PALETTES.includes(palette as PaletteId)) {
    partial.paletteId = palette as PaletteId;
  }

  const time = parseNumericParam(params, 'time', 0, 24);
  if (time !== undefined) partial.timeOfDay = time;

  const live = params.get('live');
  if (live === '0' || live === '1') partial.liveTimeSync = live === '1';

  const weather = params.get('weather');
  if (weather && ['clear', 'mist', 'overcast', 'rain', 'snow', 'storm'].includes(weather)) {
    partial.weather = weather as SceneConfig['weather'];
  }

  const ridges = parseNumericParam(params, 'ridges', 4, 6);
  if (ridges !== undefined) partial.ridgeCount = ridges;

  const trees = parseNumericParam(params, 'trees', 0, 1);
  if (trees !== undefined) partial.treeDensity = trees;

  const mist = parseNumericParam(params, 'mist', 0, 1);
  if (mist !== undefined) partial.mistIntensity = mist;

  const grain = parseNumericParam(params, 'grain', 0, 1);
  if (grain !== undefined) partial.grainIntensity = grain;

  const lms = params.get('lms');
  if (lms !== null) {
    if (lms === 'none') {
      partial.landmarks = [];
      partial.landmark = 'none';
    } else {
      const parsed = Array.from(
        new Set(
          lms
            .split(',')
            .map((s) => s.trim())
            .filter(
              (lm): lm is LandmarkType =>
                lm !== 'none' && VALID_LANDMARKS.includes(lm as LandmarkType),
            ),
        ),
      );
      if (parsed.length > 0) {
        partial.landmarks = parsed;
        partial.landmark = parsed[0];
      }
    }
  } else {
    const landmark = params.get('landmark');
    if (landmark && VALID_LANDMARKS.includes(landmark as LandmarkType)) {
      const lm = landmark as LandmarkType;
      partial.landmark = lm;
      partial.landmarks = lm === 'none' ? [] : [lm];
    }
  }

  const lines = params.get('lines');
  if (lines === '0' || lines === '1') partial.showPowerLines = lines === '1';

  const river = params.get('river');
  if (river === '0' || river === '1') partial.showRiver = river === '1';

  const birds = params.get('birds');
  if (birds === '0' || birds === '1') partial.showBirds = birds === '1';

  const clouds = params.get('clouds');
  if (clouds === '0' || clouds === '1') partial.showClouds = clouds === '1';

  const stars = params.get('stars');
  if (stars === '0' || stars === '1') partial.showStars = stars === '1';

  const boat = params.get('boat');
  if (boat === '0' || boat === '1') partial.showBoat = boat === '1';

  const sanctuary = params.get('sanctuary');
  if (sanctuary && VALID_SANCTUARY_LANDMARKS.includes(sanctuary as SanctuaryLandmark)) {
    partial.sanctuaryLandmark = sanctuary as SanctuaryLandmark;
  }

  const lights = params.get('lights');
  if (lights === '0' || lights === '1') partial.showCityLights = lights === '1';

  const meteor = params.get('meteor');
  if (meteor === '0' || meteor === '1') partial.showShootingStar = meteor === '1';

  const px = params.get('px');
  if (px && VALID_PIXEL_SCALES.includes(px as PixelScale)) {
    partial.pixelScale = px as PixelScale;
  }

  const abstractMode = params.get('abstract');
  if (abstractMode && VALID_ABSTRACT_MODES.includes(abstractMode as AbstractMode)) {
    partial.abstractMode = abstractMode as AbstractMode;
  }

  const halftone = params.get('halftone');
  if (halftone === '0' || halftone === '1') partial.showHalftone = halftone === '1';

  const adens = params.get('adens');
  if (adens && VALID_ASCII_DENSITIES.includes(adens as AsciiDensity)) {
    partial.asciiDensity = adens as AsciiDensity;
  }

  const achar = params.get('achar');
  if (achar && VALID_ASCII_CHARSETS.includes(achar as AsciiCharset)) {
    partial.asciiCharset = achar as AsciiCharset;
  }

  const scan = params.get('scan');
  if (scan === '0' || scan === '1') partial.showScanlines = scan === '1';

  const res = params.get('res');
  if (res) partial.resolutionId = res;

  const hue = parseNumericParam(params, 'hue', -180, 180);
  if (hue !== undefined) partial.hueShift = hue;

  return partial;
}

export function mergeWithDefaultConfig(partial: Partial<SceneConfig>): SceneConfig {
  const merged: SceneConfig = { ...DEFAULT_SCENE_CONFIG, ...partial };
  if (partial.landmarks !== undefined) {
    const normalized = Array.from(
      new Set(
        partial.landmarks.filter(
          (lm): lm is LandmarkType => lm !== 'none' && VALID_LANDMARKS.includes(lm),
        ),
      ),
    );
    merged.landmarks = normalized;
    merged.landmark = normalized[0] ?? 'none';
  } else if (partial.landmark !== undefined) {
    merged.landmarks = partial.landmark === 'none' ? [] : [partial.landmark];
  }
  return merged;
}

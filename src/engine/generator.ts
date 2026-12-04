import type { ColorPalette, SceneConfig } from '../types/scene';
import { RESOLUTION_PRESETS } from '../types/scene';
import { resolvePalette } from './palettes';
import { renderAbstractWavesSvg } from './styles/abstractWaves';
import { renderAsciiArtSvg } from './styles/asciiArt';
import { renderHorizonLakeSvg } from './styles/horizonLake';
import { renderMidnightCitySvg } from './styles/midnightCity';
import { renderPixelLighthouseSvg } from './styles/pixelLighthouse';
import { renderToriiSanctuarySvg } from './styles/toriiSanctuary';
import { renderWildernessSvg } from './styles/wilderness';
import { renderWindmillMeadowSvg } from './styles/windmillMeadow';

export interface GeneratedWallpaper {
  svg: string;
  width: number;
  height: number;
  palette: ColorPalette;
  isNight: boolean;
  nightFactor: number;
}

/**
 * Returns 0 during bright daytime, 1 during deep night, with smooth twilight ramps.
 * Curated palettes retain their inherent mood bias while still responding smoothly
 * to timeOfDay so sun/moon arc, stars, and watchtower window glow stay alive.
 */
export function computeNightFactor(hour: number, paletteId: SceneConfig['paletteId']): number {
  const h = ((hour % 24) + 24) % 24;
  let timeNight = 0;
  if (h >= 21.5 || h <= 4.5) {
    timeNight = 1;
  } else if (h > 4.5 && h < 7.2) {
    timeNight = 1 - (h - 4.5) / 2.7;
  } else if (h > 18.2 && h < 21.5) {
    timeNight = (h - 18.2) / 3.3;
  }

  if (paletteId === 'dynamic') {
    return timeNight;
  }

  let baseNight = 0;
  if (paletteId === 'midnight-pines' || paletteId === 'aurora-borealis') {
    baseNight = 0.92;
  } else if (paletteId === 'mint-skyline' || paletteId === 'terminal-phosphor') {
    baseNight = 0.88;
  } else if (paletteId === 'shoshone-dusk' || paletteId === 'wyoming-ember') {
    baseNight = 0.45;
  } else if (paletteId === 'cascade-dawn') {
    baseNight = 0.25;
  }

  return Math.max(0, Math.min(1, baseNight * 0.35 + timeNight * 0.75));
}

/**
 * Generates a complete, self-contained, resolution-independent SVG wallpaper.
 */
export function generateWallpaperSvg(
  config: SceneConfig,
  customDimensions?: { width: number; height: number },
): GeneratedWallpaper {
  const preset =
    RESOLUTION_PRESETS.find((r) => r.id === config.resolutionId) ?? RESOLUTION_PRESETS[1];
  const width = customDimensions?.width ?? preset.width;
  const height = customDimensions?.height ?? preset.height;

  const palette = resolvePalette(
    config.paletteId,
    config.timeOfDay,
    config.weather,
    config.hueShift,
  );
  const nightFactor = computeNightFactor(config.timeOfDay, config.paletteId);
  const isNight = nightFactor > 0.55;

  let svg: string;
  switch (config.style) {
    case 'horizon-lake':
      svg = renderHorizonLakeSvg(config, width, height, palette, nightFactor, isNight);
      break;
    case 'torii-sanctuary':
      svg = renderToriiSanctuarySvg(config, width, height, palette, nightFactor, isNight);
      break;
    case 'midnight-city':
      svg = renderMidnightCitySvg(config, width, height, palette, nightFactor, isNight);
      break;
    case 'windmill-meadow':
      svg = renderWindmillMeadowSvg(config, width, height, palette, nightFactor, isNight);
      break;
    case 'pixel-lighthouse':
      svg = renderPixelLighthouseSvg(config, width, height, palette, nightFactor, isNight);
      break;
    case 'abstract-waves':
      svg = renderAbstractWavesSvg(config, width, height, palette, nightFactor, isNight);
      break;
    case 'ascii-art':
      svg = renderAsciiArtSvg(config, width, height, palette, nightFactor, isNight);
      break;
    case 'wilderness':
    default:
      svg = renderWildernessSvg(config, width, height, palette, nightFactor, isNight);
      break;
  }

  return {
    svg,
    width,
    height,
    palette,
    isNight,
    nightFactor,
  };
}

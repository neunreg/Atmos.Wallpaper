import type { ColorPalette, SceneConfig } from '../types/scene';
import { RESOLUTION_PRESETS } from '../types/scene';
import { resolvePalette } from './palettes';
import { renderHorizonLakeSvg } from './styles/horizonLake';
import { renderWildernessSvg } from './styles/wilderness';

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
 */
export function computeNightFactor(hour: number, paletteId: SceneConfig['paletteId']): number {
  if (paletteId === 'midnight-pines' || paletteId === 'aurora-borealis') {
    return 0.92;
  }
  if (paletteId === 'shoshone-dusk' || paletteId === 'wyoming-ember') {
    return 0.45;
  }
  if (paletteId === 'cascade-dawn') return 0.25;
  if (
    paletteId === 'alpine-mist' ||
    paletteId === 'glacier-watch' ||
    paletteId === 'emerald-lake'
  ) {
    return 0.0;
  }

  const h = ((hour % 24) + 24) % 24;
  if (h >= 21.5 || h <= 4.5) return 1;
  if (h > 4.5 && h < 7.2) return 1 - (h - 4.5) / 2.7;
  if (h > 18.2 && h < 21.5) return (h - 18.2) / 3.3;
  return 0;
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

  const svg =
    config.style === 'horizon-lake'
      ? renderHorizonLakeSvg(config, width, height, palette, nightFactor, isNight)
      : renderWildernessSvg(config, width, height, palette, nightFactor, isNight);

  return {
    svg,
    width,
    height,
    palette,
    isNight,
    nightFactor,
  };
}

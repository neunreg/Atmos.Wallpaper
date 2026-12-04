import type { ColorPalette, SceneConfig } from '../types/scene';
import { RESOLUTION_PRESETS } from '../types/scene';
import { resolvePalette } from './palettes';
import { renderFlutedGlassSvg } from './styles/flutedGlass';
import { renderHorizonLakeSvg } from './styles/horizonLake';
import { renderLiquidObsidianSvg } from './styles/liquidObsidian';
import { renderSilkWavesSvg } from './styles/silkWaves';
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
  if (
    paletteId === 'midnight-pines' ||
    paletteId === 'aurora-borealis' ||
    paletteId === 'cobalt-silk' ||
    paletteId === 'neon-velvet' ||
    paletteId === 'obsidian-chrome'
  ) {
    return 0.92;
  }
  if (paletteId === 'shoshone-dusk' || paletteId === 'wyoming-ember') {
    return 0.45;
  }
  if (paletteId === 'cascade-dawn') return 0.25;
  if (
    paletteId === 'alpine-mist' ||
    paletteId === 'glacier-watch' ||
    paletteId === 'emerald-lake' ||
    paletteId === 'bauhaus-prism'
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
 * Generates a complete, self-contained, resolution-independent SVG wallpaper
 * across all supported RidgeCraft visual styles.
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
    case 'silk-waves':
      svg = renderSilkWavesSvg(config, width, height, palette, nightFactor, isNight);
      break;
    case 'liquid-obsidian':
      svg = renderLiquidObsidianSvg(config, width, height, palette, nightFactor, isNight);
      break;
    case 'fluted-glass':
      svg = renderFlutedGlassSvg(config, width, height, palette, nightFactor, isNight);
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

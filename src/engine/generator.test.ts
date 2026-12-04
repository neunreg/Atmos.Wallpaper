import { describe, expect, it } from 'vitest';
import { computeNightFactor, generateWallpaperSvg } from './generator';
import { getTimeOfDayPalette, resolvePalette } from './palettes';
import { createRng, hashSeed } from './prng';
import { mapWmoCodeToWeather } from '../services/weather';
import { DEFAULT_SCENE_CONFIG } from '../types/scene';
import { decodeSceneFromQuery, encodeSceneToQuery } from '../utils/export';

describe('RidgeCraft Procedural Engine', () => {
  it('produces deterministic random sequences for the same seed', () => {
    const rngA = createRng('shoshone-74');
    const rngB = createRng('shoshone-74');
    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());
    expect(seqA).toEqual(seqB);
    expect(hashSeed('a')).not.toEqual(hashSeed('b'));
  });

  it('generates valid, deterministic Firewatch SVG markup for identical configs', () => {
    const first = generateWallpaperSvg(DEFAULT_SCENE_CONFIG);
    const second = generateWallpaperSvg(DEFAULT_SCENE_CONFIG);

    expect(first.svg).toBe(second.svg);
    expect(first.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(first.svg).toContain('rc-landmark-watchtower');
    expect(first.width).toBe(2560);
    expect(first.height).toBe(1440);
  });

  it('smoothly transitions lighting across 24-hour time of day', () => {
    const noon = getTimeOfDayPalette(13);
    const midnight = getTimeOfDayPalette(0);
    expect(noon.skyTop).not.toBe(midnight.skyTop);
    expect(computeNightFactor(13, 'dynamic')).toBe(0);
    expect(computeNightFactor(1, 'dynamic')).toBe(1);
  });

  it('applies weather mood grading and hue shifts cleanly', () => {
    const clear = resolvePalette('shoshone-dusk', 19, 'clear', 0);
    const storm = resolvePalette('shoshone-dusk', 19, 'storm', 0);
    const shifted = resolvePalette('shoshone-dusk', 19, 'clear', 90);
    expect(storm.skyTop).not.toBe(clear.skyTop);
    expect(shifted.skyMid).not.toBe(clear.skyMid);
  });

  it('maps Open-Meteo WMO weather codes accurately', () => {
    expect(mapWmoCodeToWeather(0).condition).toBe('clear');
    expect(mapWmoCodeToWeather(45).condition).toBe('mist');
    expect(mapWmoCodeToWeather(61).condition).toBe('rain');
    expect(mapWmoCodeToWeather(73).condition).toBe('snow');
    expect(mapWmoCodeToWeather(95).condition).toBe('storm');
  });

  it('round-trips scene configuration through URL query parameters', () => {
    const query = encodeSceneToQuery({
      ...DEFAULT_SCENE_CONFIG,
      seed: 'wyoming-peak-42',
      weather: 'mist',
      landmark: 'cabin',
      hueShift: 35,
    });
    const decoded = decodeSceneFromQuery(`?${query}`);
    expect(decoded.seed).toBe('wyoming-peak-42');
    expect(decoded.weather).toBe('mist');
    expect(decoded.landmark).toBe('cabin');
    expect(decoded.hueShift).toBe(35);
  });
});

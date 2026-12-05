import { describe, expect, it } from 'vitest';
import { computeNightFactor, generateWallpaperSvg } from './generator';
import { getTimeOfDayPalette, resolvePalette } from './palettes';
import { createRng, hashSeed } from './prng';
import { isNewerVersion } from '../services/desktop';
import { mapWmoCodeToWeather } from '../services/weather';
import { DEFAULT_SCENE_CONFIG, WALLPAPER_STYLES } from '../types/scene';
import { decodeSceneFromQuery, encodeSceneToQuery, mergeWithDefaultConfig } from '../utils/export';

describe('Atmos Wallpaper Procedural Engine', () => {
  it('produces deterministic random sequences for the same seed', () => {
    const rngA = createRng('shoshone-74');
    const rngB = createRng('shoshone-74');
    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());
    expect(seqA).toEqual(seqB);
    expect(hashSeed('a')).not.toEqual(hashSeed('b'));
  });

  it('generates valid, deterministic SVG markup across all wallpaper styles', () => {
    expect(WALLPAPER_STYLES.map((s) => s.id)).toEqual([
      'wilderness',
      'horizon-lake',
      'torii-sanctuary',
      'midnight-city',
      'windmill-meadow',
      'pixel-lighthouse',
      'abstract-waves',
      'ascii-art',
    ]);

    for (const styleDef of WALLPAPER_STYLES) {
      const cfg = {
        ...DEFAULT_SCENE_CONFIG,
        style: styleDef.id,
        paletteId: styleDef.recommendedPalette,
      };
      const first = generateWallpaperSvg(cfg);
      const second = generateWallpaperSvg(cfg);

      expect(first.svg).toBe(second.svg);
      expect(first.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
      expect(first.width).toBe(2560);
      expect(first.height).toBe(1440);
    }
  });

  it('renders distinct torii-sanctuary landmarks for valley-torii, summit-torii, and arch-bridge', () => {
    const valley = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'torii-sanctuary',
      sanctuaryLandmark: 'valley-torii',
    });
    const summit = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'torii-sanctuary',
      sanctuaryLandmark: 'summit-torii',
    });
    const bridge = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'torii-sanctuary',
      sanctuaryLandmark: 'arch-bridge',
    });

    expect(valley.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(summit.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(bridge.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(valley.svg).not.toBe(bridge.svg);
    expect(valley.svg).not.toBe(summit.svg);
  });

  it('renders all three abstract-waves modes and halftone overlay toggle', () => {
    const silk = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'abstract-waves',
      paletteId: 'silk-ember',
      abstractMode: 'silk-ribbons',
      showHalftone: false,
    });
    const fluted = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'abstract-waves',
      paletteId: 'cobalt-prism',
      abstractMode: 'fluted-glass',
      showHalftone: false,
    });
    const eclipse = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'abstract-waves',
      paletteId: 'silk-ember',
      abstractMode: 'eclipse-orb',
      showHalftone: false,
    });
    const silkHalftone = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'abstract-waves',
      paletteId: 'silk-ember',
      abstractMode: 'silk-ribbons',
      showHalftone: true,
    });

    expect(silk.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(fluted.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(eclipse.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(silk.svg).not.toBe(fluted.svg);
    expect(fluted.svg).not.toBe(eclipse.svg);
    expect(silk.svg).not.toBe(silkHalftone.svg);
  });

  it('renders pixel-lighthouse with crispEdges rendering', () => {
    const pixelScene = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'pixel-lighthouse',
      pixelScale: 'medium',
    });
    expect(pixelScene.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(pixelScene.svg).toContain('crispEdges');
  });

  it('renders ascii-art with monospace text elements and CRT scanline toggle', () => {
    const withScanlines = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'ascii-art',
      paletteId: 'terminal-phosphor',
      asciiDensity: 'balanced',
      asciiCharset: 'classic',
      showScanlines: true,
    });
    const withoutScanlines = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'ascii-art',
      paletteId: 'terminal-phosphor',
      asciiDensity: 'balanced',
      asciiCharset: 'classic',
      showScanlines: false,
    });

    expect(withScanlines.svg).toContain('<text');
    expect(withoutScanlines.svg).toContain('<text');
    expect(withScanlines.svg).not.toBe(withoutScanlines.svg);
  });

  it('applies strong night bias for mint-skyline and terminal-phosphor palettes', () => {
    expect(computeNightFactor(13, 'mint-skyline')).toBeGreaterThan(0.25);
    expect(computeNightFactor(13, 'terminal-phosphor')).toBeGreaterThan(0.25);
    expect(computeNightFactor(13, 'glacier-watch')).toBe(0);
  });

  it('renders upgraded watchtower, power lines, hiker, and valley river options', () => {
    const towerScene = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'wilderness',
      landmark: 'watchtower',
      showPowerLines: true,
      showRiver: true,
    });
    expect(towerScene.svg).toContain('rc-landmark-watchtower');
    expect(towerScene.svg).toContain('rc-power-lines');
    expect(towerScene.svg).toContain('rc-alpine-river');
    expect(towerScene.svg).toContain('rc-cloud');

    const hikerScene = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'wilderness',
      landmark: 'hiker',
    });
    expect(hikerScene.svg).toContain('rc-landmark-hiker');
  });

  it('renders grounded standalone power poles when landmark is none and showPowerLines is true', () => {
    const poleOnlyScene = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'wilderness',
      landmark: 'none',
      showPowerLines: true,
    });
    expect(poleOnlyScene.svg).not.toContain('rc-landmark-watchtower');
    expect(poleOnlyScene.svg).not.toContain('rc-landmark-cabin');
    expect(poleOnlyScene.svg).toContain('rc-power-lines');

    const powerLinesMatch = poleOnlyScene.svg.match(/<g class="rc-power-lines">([\s\S]*?)<\/g>/);
    expect(powerLinesMatch).not.toBeNull();
    const powerLinesInner = powerLinesMatch![1];
    // Grounded starting pole + stepping poles (4 tapered <polygon> masts) and 2 catenary <path> wires
    const poleMasts = powerLinesInner.match(/<polygon /g) ?? [];
    const cablePaths = powerLinesInner.match(/<path /g) ?? [];
    expect(poleMasts.length).toBeGreaterThanOrEqual(4);
    expect(cablePaths.length).toBe(2);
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

  it('round-trips scene configuration including style & settings through URL queries', () => {
    const query = encodeSceneToQuery({
      ...DEFAULT_SCENE_CONFIG,
      style: 'horizon-lake',
      seed: 'wyoming-peak-42',
      weather: 'mist',
      landmark: 'hiker',
      landmarks: ['hiker'],
      showRiver: true,
      showBoat: false,
      hueShift: 35,
    });
    const decoded = decodeSceneFromQuery(`?${query}`);
    expect(decoded.style).toBe('horizon-lake');
    expect(decoded.seed).toBe('wyoming-peak-42');
    expect(decoded.weather).toBe('mist');
    expect(decoded.landmark).toBe('hiker');
    expect(decoded.landmarks).toEqual(['hiker']);
    expect(decoded.showRiver).toBe(true);
    expect(decoded.showBoat).toBe(false);
    expect(decoded.hueShift).toBe(35);
  });

  it('renders all 5 combinable wilderness landmarks together cleanly without invalid values', () => {
    const combinedScene = generateWallpaperSvg({
      ...DEFAULT_SCENE_CONFIG,
      style: 'wilderness',
      landmark: 'watchtower',
      landmarks: ['watchtower', 'cabin', 'hiker', 'campfire', 'observatory'],
    });

    expect(combinedScene.svg).toContain('rc-landmark-watchtower');
    expect(combinedScene.svg).toContain('rc-landmark-cabin');
    expect(combinedScene.svg).toContain('rc-landmark-hiker');
    expect(combinedScene.svg).toContain('rc-landmark-campfire');
    expect(combinedScene.svg).toContain('rc-landmark-observatory');
    expect(combinedScene.svg).not.toContain('NaN');
    expect(combinedScene.svg).not.toContain('Infinity');
    expect(combinedScene.svg).not.toContain('undefined');
  });

  it('round-trips combinable landmarks through URL queries and normalizes legacy configs', () => {
    const multiQuery = encodeSceneToQuery({
      ...DEFAULT_SCENE_CONFIG,
      landmark: 'watchtower',
      landmarks: ['watchtower', 'campfire', 'observatory'],
    });
    const multiDecoded = decodeSceneFromQuery(`?${multiQuery}`);
    expect(multiDecoded.landmarks).toEqual(['watchtower', 'campfire', 'observatory']);
    expect(multiDecoded.landmark).toBe('watchtower');

    const emptyQuery = encodeSceneToQuery({
      ...DEFAULT_SCENE_CONFIG,
      landmark: 'none',
      landmarks: [],
    });
    const emptyDecoded = decodeSceneFromQuery(`?${emptyQuery}`);
    expect(emptyDecoded.landmarks).toEqual([]);
    expect(emptyDecoded.landmark).toBe('none');

    const legacyDecoded = decodeSceneFromQuery('?landmark=observatory');
    expect(legacyDecoded.landmark).toBe('observatory');
    expect(legacyDecoded.landmarks).toEqual(['observatory']);

    const mergedLegacy = mergeWithDefaultConfig({ landmark: 'campfire' });
    expect(mergedLegacy.landmarks).toEqual(['campfire']);

    const mergedLegacyNone = mergeWithDefaultConfig({ landmark: 'none' });
    expect(mergedLegacyNone.landmarks).toEqual([]);
  });

  it('returns an empty partial config for an empty query string without zeroing numeric defaults', () => {
    const decoded = decodeSceneFromQuery('');
    expect(decoded).toEqual({});
    expect(decoded.timeOfDay).toBeUndefined();
    expect(decoded.treeDensity).toBeUndefined();
    expect(decoded.mistIntensity).toBeUndefined();
    expect(decoded.grainIntensity).toBeUndefined();
    expect(decoded.hueShift).toBeUndefined();
  });

  it('only sets provided query parameters when decoding partial URLs', () => {
    expect(decodeSceneFromQuery('?seed=alpine-12')).toEqual({ seed: 'alpine-12' });
  });

  it('round-trips showBirds, showClouds, showStars, and liveTimeSync for both true and false', () => {
    const enabledQuery = encodeSceneToQuery({
      ...DEFAULT_SCENE_CONFIG,
      showBirds: true,
      showClouds: true,
      showStars: true,
      liveTimeSync: true,
    });
    const enabledDecoded = decodeSceneFromQuery(`?${enabledQuery}`);
    expect(enabledDecoded.showBirds).toBe(true);
    expect(enabledDecoded.showClouds).toBe(true);
    expect(enabledDecoded.showStars).toBe(true);
    expect(enabledDecoded.liveTimeSync).toBe(true);

    const disabledQuery = encodeSceneToQuery({
      ...DEFAULT_SCENE_CONFIG,
      showBirds: false,
      showClouds: false,
      showStars: false,
      liveTimeSync: false,
    });
    const disabledDecoded = decodeSceneFromQuery(`?${disabledQuery}`);
    expect(disabledDecoded.showBirds).toBe(false);
    expect(disabledDecoded.showClouds).toBe(false);
    expect(disabledDecoded.showStars).toBe(false);
    expect(disabledDecoded.liveTimeSync).toBe(false);
  });

  it('round-trips new style-specific settings and palettes through URL queries', () => {
    const query = encodeSceneToQuery({
      ...DEFAULT_SCENE_CONFIG,
      style: 'ascii-art',
      paletteId: 'terminal-phosphor',
      sanctuaryLandmark: 'arch-bridge',
      showCityLights: false,
      showShootingStar: false,
      pixelScale: 'chunky',
      abstractMode: 'fluted-glass',
      showHalftone: true,
      asciiDensity: 'detailed',
      asciiCharset: 'matrix',
      showScanlines: false,
    });
    const decoded = decodeSceneFromQuery(`?${query}`);
    expect(decoded.style).toBe('ascii-art');
    expect(decoded.paletteId).toBe('terminal-phosphor');
    expect(decoded.sanctuaryLandmark).toBe('arch-bridge');
    expect(decoded.showCityLights).toBe(false);
    expect(decoded.showShootingStar).toBe(false);
    expect(decoded.pixelScale).toBe('chunky');
    expect(decoded.abstractMode).toBe('fluted-glass');
    expect(decoded.showHalftone).toBe(true);
    expect(decoded.asciiDensity).toBe('detailed');
    expect(decoded.asciiCharset).toBe('matrix');
    expect(decoded.showScanlines).toBe(false);
  });

  it('renders all 8 styles cleanly across 1080p, super-ultrawide, and mobile with zero NaN/Infinity/undefined', () => {
    const resolutions = [
      { id: '1080p', width: 1920, height: 1080 },
      { id: 'super-ultrawide', width: 5120, height: 1440 },
      { id: 'mobile', width: 1440, height: 3200 },
    ] as const;
    const times = [13, 23] as const;
    const weathers = ['clear', 'storm', 'snow'] as const;

    for (const styleDef of WALLPAPER_STYLES) {
      for (const res of resolutions) {
        for (const timeOfDay of times) {
          for (const weather of weathers) {
            const result = generateWallpaperSvg({
              ...DEFAULT_SCENE_CONFIG,
              style: styleDef.id,
              paletteId: styleDef.recommendedPalette,
              resolutionId: res.id,
              timeOfDay,
              weather,
            });

            expect(result.width).toBe(res.width);
            expect(result.height).toBe(res.height);
            expect(result.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
            expect(result.svg).not.toContain('NaN');
            expect(result.svg).not.toContain('Infinity');
            expect(result.svg).not.toContain('undefined');
            expect(result.svg).not.toContain('=""');

            if (styleDef.id === 'torii-sanctuary') {
              expect(result.svg).not.toContain('ts-alpine-facets');
            }
          }
        }
      }
    }
  });

  it('compares semantic versions accurately for in-app updates', () => {
    expect(isNewerVersion('0.6.0', '0.7.0')).toBe(true);
    expect(isNewerVersion('0.6.0', 'v0.6.1')).toBe(true);
    expect(isNewerVersion('0.6.0', '1.0.0')).toBe(true);
    expect(isNewerVersion('0.6.0', 'v0.6.0')).toBe(false);
    expect(isNewerVersion('0.6.0', '0.5.9')).toBe(false);
  });
});

import type { ColorPalette, PaletteId, WeatherCondition } from '../types/scene';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map((n) => n.toString(16).padStart(2, '0')).join('');
}

export function lerpColor(hexA: string, hexB: string, t: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const clamped = Math.max(0, Math.min(1, t));
  return rgbToHex({
    r: a.r + (b.r - a.r) * clamped,
    g: a.g + (b.g - a.g) * clamped,
    b: a.b + (b.b - a.b) * clamped,
  });
}

export function shiftHueHex(hex: string, degrees: number): string {
  if (Math.abs(degrees) < 0.5) return hex;
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  h = (h + degrees + 360) % 360;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return rgbToHex({
    r: (r1 + m) * 255,
    g: (g1 + m) * 255,
    b: (b1 + m) * 255,
  });
}

export const CURATED_PALETTES: Record<Exclude<PaletteId, 'dynamic'>, ColorPalette> = {
  'glacier-watch': {
    id: 'glacier-watch',
    name: 'Glacier Watch',
    description: 'Crisp pale-ice sky over layered royal & navy alpine ridges',
    skyTop: '#d7e8ff',
    skyMid: '#ecf4ff',
    skyHorizon: '#ffffff',
    celestial: '#ffffff',
    celestialGlow: '#c7dfff',
    ridges: ['#bfd5f5', '#8cb4eb', '#578ad9', '#3260b0', '#1c3b73', '#0e203d'],
    mistColor: '#e6f0ff',
    accentLight: '#fff8db',
  },
  'shoshone-dusk': {
    id: 'shoshone-dusk',
    name: 'Shoshone Dusk',
    description: 'Classic Firewatch amber sky & deep plum pine silhouettes',
    skyTop: '#2b103f',
    skyMid: '#a8324c',
    skyHorizon: '#ffad5c',
    celestial: '#fff3c4',
    celestialGlow: '#ff964f',
    ridges: ['#c95b53', '#9d3b4d', '#732646', '#4d193d', '#2d0f2d', '#150819'],
    mistColor: '#ff9f68',
    accentLight: '#ffd166',
  },
  'midnight-pines': {
    id: 'midnight-pines',
    name: 'Midnight Lookout',
    description: 'Deep cobalt night sky with glowing watchtower windows',
    skyTop: '#1f4294',
    skyMid: '#2a52ad',
    skyHorizon: '#3c68c4',
    celestial: '#eef6ff',
    celestialGlow: '#7db8e8',
    ridges: ['#2c4a8a', '#213a70', '#182c59', '#101f42', '#0a142e', '#050b1a'],
    mistColor: '#5c82cf',
    accentLight: '#fffde8',
  },
  'wyoming-ember': {
    id: 'wyoming-ember',
    name: 'Wyoming Ember',
    description: 'Blazing canyon sunset with rich rust and charcoal ridges',
    skyTop: '#3a0d16',
    skyMid: '#c43b2b',
    skyHorizon: '#ffd06b',
    celestial: '#fff8d6',
    celestialGlow: '#ff7b33',
    ridges: ['#d96534', '#ad3c2a', '#7c2224', '#52151e', '#2f0d16', '#16060b'],
    mistColor: '#ffaa5a',
    accentLight: '#ffe082',
  },
  'cascade-dawn': {
    id: 'cascade-dawn',
    name: 'Cascade Dawn',
    description: 'Crisp rose-gold sunrise over misty blue-violet peaks',
    skyTop: '#1d2d52',
    skyMid: '#785a82',
    skyHorizon: '#f8b595',
    celestial: '#fff2dc',
    celestialGlow: '#f6a288',
    ridges: ['#967aa1', '#6d5b87', '#4d4670', '#333457', '#20223d', '#111326'],
    mistColor: '#f6c4aa',
    accentLight: '#ffdfb0',
  },
  'alpine-mist': {
    id: 'alpine-mist',
    name: 'Alpine Mist',
    description: 'Clean Nordic teal daylight with layered sage-blue valleys',
    skyTop: '#1a566b',
    skyMid: '#4c949c',
    skyHorizon: '#c9e8d8',
    celestial: '#ffffff',
    celestialGlow: '#d7f4e3',
    ridges: ['#6ea8a6', '#4b868b', '#326770', '#204a54', '#13313b', '#091b22'],
    mistColor: '#cbe6dc',
    accentLight: '#fff0b3',
  },
  'emerald-lake': {
    id: 'emerald-lake',
    name: 'Emerald Lake',
    description: 'Vibrant cerulean sky, giant peach sun & lush emerald hills',
    skyTop: '#1076d6',
    skyMid: '#5587b8',
    skyHorizon: '#a88c99',
    celestial: '#f5cb78',
    celestialGlow: '#f27844',
    ridges: ['#218a62', '#177554', '#0f5e45', '#0b4736', '#08362a', '#06241d'],
    mistColor: '#0092e0',
    accentLight: '#ff9452',
  },
  'aurora-borealis': {
    id: 'aurora-borealis',
    name: 'Aurora Borealis',
    description: 'Northern emerald-teal glow over arctic spruce silhouettes',
    skyTop: '#06131f',
    skyMid: '#0e3c47',
    skyHorizon: '#42b89a',
    celestial: '#e3fff7',
    celestialGlow: '#5eead4',
    ridges: ['#206667', '#164d54', '#0f3942', '#0a2730', '#061921', '#030d12'],
    mistColor: '#5ed4b5',
    accentLight: '#ffe08a',
  },
  'mint-skyline': {
    id: 'mint-skyline',
    name: 'Mint Moonrise',
    description: 'Deep slate-teal night sky with giant pale mint moon & cityscape silhouettes',
    skyTop: '#0c1a1f',
    skyMid: '#24454a',
    skyHorizon: '#4a7070',
    celestial: '#b8f3e4',
    celestialGlow: '#7be0c8',
    ridges: ['#3d5e63', '#2e4c52', '#213b41', '#162b30', '#0d1d21', '#061014'],
    mistColor: '#69a6a0',
    accentLight: '#a3f7e8',
  },
  'silk-ember': {
    id: 'silk-ember',
    name: 'Silk Ember',
    description: 'Sleek silver-slate sky over glowing amber-orange & crimson silk curves',
    skyTop: '#8d99ae',
    skyMid: '#c4cbd4',
    skyHorizon: '#e5e9f0',
    celestial: '#ffe599',
    celestialGlow: '#ff7b00',
    ridges: ['#ff8c00', '#f2541b', '#d62828', '#9b111e', '#3b080c', '#140406'],
    mistColor: '#ffb36b',
    accentLight: '#ffd166',
  },
  'cobalt-prism': {
    id: 'cobalt-prism',
    name: 'Cobalt Prism',
    description: 'Obsidian-to-electric-cobalt gradient with crisp ice-white prism highlights',
    skyTop: '#03060f',
    skyMid: '#0b2a80',
    skyHorizon: '#e6f0ff',
    celestial: '#ffffff',
    celestialGlow: '#3b82f6',
    ridges: ['#93c5fd', '#60a5fa', '#2563eb', '#1d4ed8', '#0f1f5c', '#02050d'],
    mistColor: '#bfdbfe',
    accentLight: '#60a5fa',
  },
  'terminal-phosphor': {
    id: 'terminal-phosphor',
    name: 'Terminal Phosphor',
    description: 'Classic retro phosphor-emerald & cyan CRT terminal palette',
    skyTop: '#030d09',
    skyMid: '#061c14',
    skyHorizon: '#0b2e21',
    celestial: '#6ee7b7',
    celestialGlow: '#10b981',
    ridges: ['#34d399', '#10b981', '#059669', '#047857', '#064e3b', '#020b08'],
    mistColor: '#a7f3d0',
    accentLight: '#6ee7b7',
  },
};

interface TimeKeyframe {
  hour: number;
  palette: Omit<ColorPalette, 'id' | 'name' | 'description'>;
}

const TIME_KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0,
    palette: {
      skyTop: '#050a18',
      skyMid: '#0e1e3d',
      skyHorizon: '#214063',
      celestial: '#eef6ff',
      celestialGlow: '#6ba4d6',
      ridges: ['#1d3857', '#162b45', '#102036', '#0b1629', '#070f1c', '#03070f'],
      mistColor: '#5684b0',
      accentLight: '#ffcb6b',
    },
  },
  {
    hour: 5.5,
    palette: {
      skyTop: '#161b3d',
      skyMid: '#633c66',
      skyHorizon: '#f29f79',
      celestial: '#fff0d6',
      celestialGlow: '#f59876',
      ridges: ['#8a5772', '#663e5e', '#482c4b', '#301d38', '#1e1226', '#100917'],
      mistColor: '#f5b593',
      accentLight: '#ffd980',
    },
  },
  {
    hour: 8.5,
    palette: {
      skyTop: '#1e5b7d',
      skyMid: '#599eb0',
      skyHorizon: '#e9e6c8',
      celestial: '#fffdf2',
      celestialGlow: '#fff0bd',
      ridges: ['#7aa3a8', '#56828c', '#3b6470', '#264957', '#17313d', '#0c1c24'],
      mistColor: '#e2eadc',
      accentLight: '#fff3c4',
    },
  },
  {
    hour: 13,
    palette: {
      skyTop: '#16527a',
      skyMid: '#4692b3',
      skyHorizon: '#bfe3e0',
      celestial: '#ffffff',
      celestialGlow: '#e3f7f5',
      ridges: ['#68a3ab', '#46828f', '#2f6573', '#1e4a59', '#12323e', '#081b24'],
      mistColor: '#cde8e6',
      accentLight: '#fff4cc',
    },
  },
  {
    hour: 17.5,
    palette: {
      skyTop: '#2d2854',
      skyMid: '#a84b54',
      skyHorizon: '#ffc56e',
      celestial: '#fff6d1',
      celestialGlow: '#ffa54d',
      ridges: ['#c46958', '#99464e', '#702e46', '#4d1f3a', '#30132b', '#180917'],
      mistColor: '#ffb573',
      accentLight: '#ffd773',
    },
  },
  {
    hour: 19.25,
    palette: {
      skyTop: '#280f3c',
      skyMid: '#a8324c',
      skyHorizon: '#ffad5c',
      celestial: '#fff3c4',
      celestialGlow: '#ff9047',
      ridges: ['#c95b53', '#9d3b4d', '#732646', '#4d193d', '#2d0f2d', '#150819'],
      mistColor: '#ff9d66',
      accentLight: '#ffd166',
    },
  },
  {
    hour: 21,
    palette: {
      skyTop: '#0d102b',
      skyMid: '#2f214f',
      skyHorizon: '#784166',
      celestial: '#f2f7ff',
      celestialGlow: '#9e7bb5',
      ridges: ['#4d3359', '#382447', '#271a38', '#1a1229', '#100b1c', '#07050f'],
      mistColor: '#8d5b82',
      accentLight: '#ffcb6b',
    },
  },
  {
    hour: 24,
    palette: {
      skyTop: '#050a18',
      skyMid: '#0e1e3d',
      skyHorizon: '#214063',
      celestial: '#eef6ff',
      celestialGlow: '#6ba4d6',
      ridges: ['#1d3857', '#162b45', '#102036', '#0b1629', '#070f1c', '#03070f'],
      mistColor: '#5684b0',
      accentLight: '#ffcb6b',
    },
  },
];

function lerpPalette(
  a: Omit<ColorPalette, 'id' | 'name' | 'description'>,
  b: Omit<ColorPalette, 'id' | 'name' | 'description'>,
  t: number,
): ColorPalette {
  return {
    id: 'dynamic',
    name: 'Live Time-of-Day',
    description: 'Smoothly shifts from dawn through golden hour to starry night',
    skyTop: lerpColor(a.skyTop, b.skyTop, t),
    skyMid: lerpColor(a.skyMid, b.skyMid, t),
    skyHorizon: lerpColor(a.skyHorizon, b.skyHorizon, t),
    celestial: lerpColor(a.celestial, b.celestial, t),
    celestialGlow: lerpColor(a.celestialGlow, b.celestialGlow, t),
    ridges: [
      lerpColor(a.ridges[0], b.ridges[0], t),
      lerpColor(a.ridges[1], b.ridges[1], t),
      lerpColor(a.ridges[2], b.ridges[2], t),
      lerpColor(a.ridges[3], b.ridges[3], t),
      lerpColor(a.ridges[4], b.ridges[4], t),
      lerpColor(a.ridges[5], b.ridges[5], t),
    ],
    mistColor: lerpColor(a.mistColor, b.mistColor, t),
    accentLight: lerpColor(a.accentLight, b.accentLight, t),
  };
}

export function getTimeOfDayPalette(hour: number): ColorPalette {
  const normalized = ((hour % 24) + 24) % 24;
  for (let i = 0; i < TIME_KEYFRAMES.length - 1; i++) {
    const start = TIME_KEYFRAMES[i];
    const end = TIME_KEYFRAMES[i + 1];
    if (normalized >= start.hour && normalized <= end.hour) {
      const span = end.hour - start.hour;
      const t = span === 0 ? 0 : (normalized - start.hour) / span;
      return lerpPalette(start.palette, end.palette, t);
    }
  }
  return lerpPalette(TIME_KEYFRAMES[0].palette, TIME_KEYFRAMES[0].palette, 0);
}

/**
 * Applies a subtle, tasteful time-of-day brightness/warmth modulation (12–18% max)
 * to a curated palette so its chosen color identity remains unmistakably intact
 * while still feeling alive as the clock progresses.
 */
export function applyTimeLightingToPalette(palette: ColorPalette, timeOfDay: number): ColorPalette {
  const h = ((timeOfDay % 24) + 24) % 24;

  // Smooth night deepening factor (0 during day, 1 at deep night)
  let nightWeight = 0;
  if (h >= 21.5 || h <= 4.5) {
    nightWeight = 1;
  } else if (h > 4.5 && h < 7.2) {
    nightWeight = 1 - (h - 4.5) / 2.7;
  } else if (h > 18.2 && h < 21.5) {
    nightWeight = (h - 18.2) / 3.3;
  }

  // Gentle golden-hour warmth peaking near dawn (~6:00) and dusk (~19:00)
  const dawnBell = Math.exp(-Math.pow((h - 6.0) / 1.4, 2));
  const duskBell = Math.exp(-Math.pow((h - 19.0) / 1.6, 2));
  const warmthWeight = Math.min(1, Math.max(dawnBell, duskBell));

  if (nightWeight < 0.02 && warmthWeight < 0.02) {
    return palette;
  }

  let mod = palette;

  if (warmthWeight >= 0.02) {
    const wSky = warmthWeight * 0.14;
    const wTop = warmthWeight * 0.06;
    const wRidge = warmthWeight * 0.05;
    mod = {
      ...mod,
      skyTop: lerpColor(mod.skyTop, '#6e3a52', wTop),
      skyMid: lerpColor(mod.skyMid, '#f29e6b', wSky * 0.85),
      skyHorizon: lerpColor(mod.skyHorizon, '#ffc27a', wSky),
      celestialGlow: lerpColor(mod.celestialGlow, '#ffa65c', wSky),
      mistColor: lerpColor(mod.mistColor, '#ffbe82', wSky * 0.9),
      ridges: mod.ridges.map((c) => lerpColor(c, '#6b323d', wRidge)) as ColorPalette['ridges'],
    };
  }

  if (nightWeight >= 0.02) {
    const nSky = nightWeight * 0.16;
    const nRidge = nightWeight * 0.12;
    mod = {
      ...mod,
      skyTop: lerpColor(mod.skyTop, '#081024', nSky),
      skyMid: lerpColor(mod.skyMid, '#0d1936', nSky),
      skyHorizon: lerpColor(mod.skyHorizon, '#17284a', nSky * 0.9),
      mistColor: lerpColor(mod.mistColor, '#1c3154', nSky * 0.85),
      ridges: mod.ridges.map((c) => lerpColor(c, '#060c1a', nRidge)) as ColorPalette['ridges'],
    };
  }

  return mod;
}

/**
 * Resolves the active palette given paletteId, timeOfDay, weather mood, and optional hueShift.
 */
export function resolvePalette(
  paletteId: PaletteId,
  timeOfDay: number,
  weather: WeatherCondition,
  hueShift = 0,
): ColorPalette {
  const base =
    paletteId === 'dynamic'
      ? getTimeOfDayPalette(timeOfDay)
      : applyTimeLightingToPalette(
          CURATED_PALETTES[paletteId] ?? CURATED_PALETTES['glacier-watch'],
          timeOfDay,
        );

  let graded = base;
  if (weather === 'overcast' || weather === 'rain') {
    const tint = weather === 'rain' ? '#2c3d4f' : '#536270';
    const amount = weather === 'rain' ? 0.32 : 0.25;
    graded = {
      ...base,
      skyTop: lerpColor(base.skyTop, tint, amount),
      skyMid: lerpColor(base.skyMid, tint, amount),
      skyHorizon: lerpColor(base.skyHorizon, '#92a3b0', amount * 0.85),
      mistColor: lerpColor(base.mistColor, '#a9bcc9', 0.4),
      ridges: base.ridges.map((c) =>
        lerpColor(c, '#1c2733', amount * 0.5),
      ) as ColorPalette['ridges'],
    };
  } else if (weather === 'storm') {
    graded = {
      ...base,
      skyTop: lerpColor(base.skyTop, '#0d1321', 0.52),
      skyMid: lerpColor(base.skyMid, '#1d293d', 0.48),
      skyHorizon: lerpColor(base.skyHorizon, '#4c5e75', 0.45),
      mistColor: lerpColor(base.mistColor, '#647991', 0.48),
      ridges: base.ridges.map((c) => lerpColor(c, '#0e141f', 0.42)) as ColorPalette['ridges'],
    };
  } else if (weather === 'snow') {
    graded = {
      ...base,
      skyHorizon: lerpColor(base.skyHorizon, '#ddebf2', 0.22),
      mistColor: lerpColor(base.mistColor, '#e6f2f8', 0.45),
    };
  } else if (weather === 'mist') {
    graded = {
      ...base,
      skyHorizon: lerpColor(base.skyHorizon, '#f0e9e4', 0.18),
    };
  }

  if (Math.abs(hueShift) < 0.5) {
    return graded;
  }

  return {
    ...graded,
    skyTop: shiftHueHex(graded.skyTop, hueShift),
    skyMid: shiftHueHex(graded.skyMid, hueShift),
    skyHorizon: shiftHueHex(graded.skyHorizon, hueShift),
    celestial: shiftHueHex(graded.celestial, hueShift),
    celestialGlow: shiftHueHex(graded.celestialGlow, hueShift),
    mistColor: shiftHueHex(graded.mistColor, hueShift),
    ridges: graded.ridges.map((c) => shiftHueHex(c, hueShift)) as ColorPalette['ridges'],
  };
}

export function formatTimeOfDay(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.floor((normalized - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getTimePhaseLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5) return 'Deep Night';
  if (h < 7) return 'Dawn';
  if (h < 10.5) return 'Morning';
  if (h < 15.5) return 'Midday';
  if (h < 18) return 'Golden Hour';
  if (h < 20.25) return 'Firewatch Dusk';
  if (h < 22) return 'Twilight';
  return 'Starry Night';
}

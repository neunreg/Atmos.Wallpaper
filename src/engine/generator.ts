import type { ColorPalette, SceneConfig } from '../types/scene';
import { RESOLUTION_PRESETS } from '../types/scene';
import { resolvePalette } from './palettes';
import { createNoise1D, createRng, fbm1D, hashSeed, randomRange } from './prng';

export interface GeneratedWallpaper {
  svg: string;
  width: number;
  height: number;
  palette: ColorPalette;
  isNight: boolean;
  nightFactor: number;
}

interface RidgeLayer {
  points: Array<{ x: number; y: number }>;
  color: string;
  depthRatio: number; // 0 = farthest, 1 = closest
  sampleY: (x: number) => number;
}

/**
 * Returns 0 during bright daytime, 1 during deep night, with smooth twilight ramps.
 */
export function computeNightFactor(hour: number, paletteId: SceneConfig['paletteId']): number {
  if (paletteId === 'midnight-pines' || paletteId === 'aurora-borealis') return 0.92;
  if (paletteId === 'shoshone-dusk' || paletteId === 'wyoming-ember' || paletteId === 'copper-canyon') {
    return 0.42;
  }
  if (paletteId === 'cascade-dawn') return 0.25;
  if (paletteId === 'alpine-mist') return 0.0;

  const h = ((hour % 24) + 24) % 24;
  if (h >= 21.5 || h <= 4.5) return 1;
  if (h > 4.5 && h < 7.2) return 1 - (h - 4.5) / 2.7;
  if (h > 18.2 && h < 21.5) return (h - 18.2) / 3.3;
  return 0;
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

function buildPineTreePath(
  cx: number,
  baseY: number,
  height: number,
  width: number,
  lean: number,
): string {
  const topX = cx + lean;
  const topY = baseY - height;
  const tiers = 4;

  const rightPoints: string[] = [];
  const leftPoints: string[] = [];

  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const t1 = (i + 1) / tiers;
    const tierTopY = topY + height * (t0 * 0.78);
    const tierBotY = topY + height * (t1 * 0.92);
    const tierHalfW = width * (0.24 + t1 * 0.42);
    const insetHalfW = tierHalfW * 0.48;
    const midX = cx + lean * (1 - t1);

    if (i === 0) {
      rightPoints.push(`M ${fmt(topX)} ${fmt(topY)}`);
    } else {
      rightPoints.push(`L ${fmt(midX + insetHalfW)} ${fmt(tierTopY)}`);
    }
    rightPoints.push(`L ${fmt(midX + tierHalfW)} ${fmt(tierBotY)}`);

    leftPoints.unshift(`L ${fmt(midX - tierHalfW)} ${fmt(tierBotY)}`);
    if (i > 0) {
      leftPoints.unshift(`L ${fmt(midX - insetHalfW)} ${fmt(tierTopY)}`);
    }
  }

  const trunkHalfW = Math.max(1.1, width * 0.09);
  const trunkBottom = baseY + height * 0.12;

  return [
    ...rightPoints,
    `L ${fmt(cx + trunkHalfW)} ${fmt(topY + height * 0.9)}`,
    `L ${fmt(cx + trunkHalfW)} ${fmt(trunkBottom)}`,
    `L ${fmt(cx - trunkHalfW)} ${fmt(trunkBottom)}`,
    `L ${fmt(cx - trunkHalfW)} ${fmt(topY + height * 0.9)}`,
    ...leftPoints,
    'Z',
  ].join(' ');
}

function buildWatchtowerSvg(
  x: number,
  groundY: number,
  scale: number,
  silhouetteColor: string,
  accentLight: string,
  windowGlowOpacity: number,
): string {
  const s = scale;
  const deckY = groundY - 58 * s;
  const cabinTopY = deckY - 22 * s;
  const roofPeakY = cabinTopY - 12 * s;
  const legSpread = 15 * s;
  const topSpread = 10 * s;

  const glowMarkup =
    windowGlowOpacity > 0.05
      ? `
      <circle cx="${fmt(x)}" cy="${fmt(deckY - 12 * s)}" r="${fmt(34 * s)}" fill="url(#rc-lamp-glow)" opacity="${fmt(windowGlowOpacity * 0.75)}" />
      <rect x="${fmt(x - 10 * s)}" y="${fmt(deckY - 17 * s)}" width="${fmt(20 * s)}" height="${fmt(7.5 * s)}" rx="${fmt(0.8 * s)}" fill="${accentLight}" opacity="${fmt(Math.min(1, 0.35 + windowGlowOpacity * 0.65))}" />
      `
      : `
      <rect x="${fmt(x - 10 * s)}" y="${fmt(deckY - 17 * s)}" width="${fmt(20 * s)}" height="${fmt(7.5 * s)}" rx="${fmt(0.8 * s)}" fill="${accentLight}" opacity="0.22" />
      `;

  return `
    <g class="rc-landmark-watchtower">
      <!-- Stilted support legs -->
      <line x1="${fmt(x - legSpread)}" y1="${fmt(groundY + 12 * s)}" x2="${fmt(x - topSpread)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(2.4 * s)}" stroke-linecap="round" />
      <line x1="${fmt(x + legSpread)}" y1="${fmt(groundY + 12 * s)}" x2="${fmt(x + topSpread)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(2.4 * s)}" stroke-linecap="round" />
      <line x1="${fmt(x - legSpread * 0.42)}" y1="${fmt(groundY + 12 * s)}" x2="${fmt(x - topSpread * 0.42)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.6 * s)}" />
      <line x1="${fmt(x + legSpread * 0.42)}" y1="${fmt(groundY + 12 * s)}" x2="${fmt(x + topSpread * 0.42)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.6 * s)}" />

      <!-- Cross bracing -->
      <line x1="${fmt(x - legSpread * 0.92)}" y1="${fmt(groundY - 4 * s)}" x2="${fmt(x + topSpread * 1.18)}" y2="${fmt(deckY + 26 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * s)}" />
      <line x1="${fmt(x + legSpread * 0.92)}" y1="${fmt(groundY - 4 * s)}" x2="${fmt(x - topSpread * 1.18)}" y2="${fmt(deckY + 26 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * s)}" />
      <line x1="${fmt(x - topSpread * 1.18)}" y1="${fmt(deckY + 26 * s)}" x2="${fmt(x + topSpread * 1.05)}" y2="${fmt(deckY + 3 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * s)}" />
      <line x1="${fmt(x + topSpread * 1.18)}" y1="${fmt(deckY + 26 * s)}" x2="${fmt(x - topSpread * 1.05)}" y2="${fmt(deckY + 3 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * s)}" />
      <line x1="${fmt(x - topSpread * 1.2)}" y1="${fmt(deckY + 26 * s)}" x2="${fmt(x + topSpread * 1.2)}" y2="${fmt(deckY + 26 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.5 * s)}" />

      <!-- Cantilevered catwalk deck & railing -->
      <rect x="${fmt(x - 19 * s)}" y="${fmt(deckY - 2 * s)}" width="${fmt(38 * s)}" height="${fmt(3.5 * s)}" fill="${silhouetteColor}" />
      <line x1="${fmt(x - 18 * s)}" y1="${fmt(deckY - 8 * s)}" x2="${fmt(x + 18 * s)}" y2="${fmt(deckY - 8 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * s)}" />
      <line x1="${fmt(x - 18 * s)}" y1="${fmt(deckY - 8 * s)}" x2="${fmt(x - 18 * s)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * s)}" />
      <line x1="${fmt(x + 18 * s)}" y1="${fmt(deckY - 8 * s)}" x2="${fmt(x + 18 * s)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * s)}" />

      <!-- Lookout cabin body -->
      <rect x="${fmt(x - 13 * s)}" y="${fmt(cabinTopY)}" width="${fmt(26 * s)}" height="${fmt(22 * s)}" fill="${silhouetteColor}" />
      ${glowMarkup}

      <!-- Window mullions -->
      <line x1="${fmt(x - 3.3 * s)}" y1="${fmt(deckY - 17.5 * s)}" x2="${fmt(x - 3.3 * s)}" y2="${fmt(deckY - 9 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * s)}" />
      <line x1="${fmt(x + 3.3 * s)}" y1="${fmt(deckY - 17.5 * s)}" x2="${fmt(x + 3.3 * s)}" y2="${fmt(deckY - 9 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * s)}" />

      <!-- Overhanging pitched roof + antenna -->
      <polygon points="${fmt(x - 19 * s)},${fmt(cabinTopY + 1 * s)} ${fmt(x)},${fmt(roofPeakY)} ${fmt(x + 19 * s)},${fmt(cabinTopY + 1 * s)}" fill="${silhouetteColor}" />
      <line x1="${fmt(x)}" y1="${fmt(roofPeakY)}" x2="${fmt(x)}" y2="${fmt(roofPeakY - 10 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * s)}" stroke-linecap="round" />
    </g>
  `;
}

function buildCabinSvg(
  x: number,
  groundY: number,
  scale: number,
  silhouetteColor: string,
  accentLight: string,
  mistColor: string,
  windowGlowOpacity: number,
): string {
  const s = scale;
  const w = 34 * s;
  const h = 32 * s;
  const base = groundY + 6 * s;

  return `
    <g class="rc-landmark-cabin">
      <!-- Chimney & gentle smoke -->
      <rect x="${fmt(x + 7 * s)}" y="${fmt(base - h * 0.92)}" width="${fmt(4.2 * s)}" height="${fmt(14 * s)}" fill="${silhouetteColor}" />
      <path d="M ${fmt(x + 9 * s)} ${fmt(base - h * 0.98)} C ${fmt(x + 5 * s)} ${fmt(base - h * 1.35)}, ${fmt(x + 16 * s)} ${fmt(base - h * 1.6)}, ${fmt(x + 12 * s)} ${fmt(base - h * 2.05)}" fill="none" stroke="${mistColor}" stroke-width="${fmt(2.6 * s)}" stroke-linecap="round" opacity="0.32" />

      <!-- A-Frame silhouette -->
      <polygon points="${fmt(x - w * 0.56)},${fmt(base)} ${fmt(x)},${fmt(base - h)} ${fmt(x + w * 0.56)},${fmt(base)}" fill="${silhouetteColor}" />

      <!-- Warm window glow -->
      ${
        windowGlowOpacity > 0.05
          ? `<circle cx="${fmt(x)}" cy="${fmt(base - h * 0.34)}" r="${fmt(26 * s)}" fill="url(#rc-lamp-glow)" opacity="${fmt(windowGlowOpacity * 0.7)}" />`
          : ''
      }
      <polygon points="${fmt(x - 6.5 * s)},${fmt(base - 8 * s)} ${fmt(x)},${fmt(base - 20 * s)} ${fmt(x + 6.5 * s)},${fmt(base - 8 * s)}" fill="${accentLight}" opacity="${fmt(0.28 + windowGlowOpacity * 0.72)}" />
      <line x1="${fmt(x)}" y1="${fmt(base - 20 * s)}" x2="${fmt(x)}" y2="${fmt(base - 8 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.1 * s)}" />
    </g>
  `;
}

function buildCloudsSvg(
  width: number,
  height: number,
  rng: () => number,
  palette: ColorPalette,
  weather: SceneConfig['weather'],
  nightFactor: number,
): string {
  const cloudCount =
    weather === 'overcast' || weather === 'storm'
      ? 9
      : weather === 'rain' || weather === 'snow'
        ? 7
        : 4;

  const baseOpacity =
    weather === 'overcast' || weather === 'storm'
      ? 0.42
      : weather === 'rain'
        ? 0.34
        : 0.22 * (1 - nightFactor * 0.5);

  const cloudParts: string[] = [];

  for (let i = 0; i < cloudCount; i++) {
    const cx = randomRange(rng, width * 0.04, width * 0.96);
    const cy = randomRange(rng, height * 0.1, height * 0.42);
    const cw = randomRange(rng, width * 0.12, width * 0.28);
    const ch = randomRange(rng, height * 0.018, height * 0.042);

    const puff1R = ch * 1.15;
    const puff2R = ch * 1.45;
    const puff3R = ch * 0.95;

    const d = [
      `M ${fmt(cx - cw * 0.5)} ${fmt(cy)}`,
      `Q ${fmt(cx - cw * 0.42)} ${fmt(cy - puff1R)} ${fmt(cx - cw * 0.2)} ${fmt(cy - puff1R * 0.85)}`,
      `Q ${fmt(cx - cw * 0.04)} ${fmt(cy - puff2R * 1.25)} ${fmt(cx + cw * 0.16)} ${fmt(cy - puff2R * 0.75)}`,
      `Q ${fmt(cx + cw * 0.38)} ${fmt(cy - puff3R)} ${fmt(cx + cw * 0.5)} ${fmt(cy)}`,
      'Z',
    ].join(' ');

    const opacity = baseOpacity * randomRange(rng, 0.65, 1.15);
    cloudParts.push(
      `<path d="${d}" fill="${palette.mistColor}" opacity="${fmt(Math.min(0.65, opacity))}" />`,
    );
  }

  return `<g class="rc-clouds">${cloudParts.join('')}</g>`;
}

function buildStarsSvg(
  width: number,
  height: number,
  rng: () => number,
  nightFactor: number,
  weather: SceneConfig['weather'],
): string {
  if (nightFactor <= 0.12 || weather === 'overcast' || weather === 'storm') return '';
  const visibility =
    nightFactor * (weather === 'mist' || weather === 'rain' || weather === 'snow' ? 0.35 : 1);
  if (visibility <= 0.08) return '';

  const starCount = Math.round(90 + (width / 1920) * 60);
  const stars: string[] = [];

  for (let i = 0; i < starCount; i++) {
    const x = rng() * width;
    const y = Math.pow(rng(), 1.35) * height * 0.58;
    const r = randomRange(rng, 0.6, 2.0) * (width / 1920);
    const fadeByY = 1 - y / (height * 0.62);
    const op = visibility * fadeByY * randomRange(rng, 0.35, 0.95);

    stars.push(
      `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="#fffaf0" opacity="${fmt(op)}" />`,
    );
  }

  return `<g class="rc-stars">${stars.join('')}</g>`;
}

function buildBirdsSvg(
  width: number,
  height: number,
  rng: () => number,
  color: string,
  nightFactor: number,
  weather: SceneConfig['weather'],
): string {
  if (nightFactor > 0.72 || weather === 'storm' || weather === 'rain') return '';
  const centerX = randomRange(rng, width * 0.25, width * 0.75);
  const centerY = randomRange(rng, height * 0.22, height * 0.42);
  const count = Math.floor(randomRange(rng, 5, 9));
  const unit = width / 1920;
  const birds: string[] = [];

  for (let i = 0; i < count; i++) {
    const bx = centerX + (i - count / 2) * randomRange(rng, 22, 36) * unit;
    const by = centerY + Math.sin(i * 0.8) * 18 * unit + randomRange(rng, -12, 12) * unit;
    const span = randomRange(rng, 6.5, 11.5) * unit;
    const lift = span * randomRange(rng, 0.28, 0.42);

    birds.push(
      `<path d="M ${fmt(bx - span)} ${fmt(by + lift * 0.3)} Q ${fmt(bx - span * 0.45)} ${fmt(by - lift)} ${fmt(bx)} ${fmt(by)} Q ${fmt(bx + span * 0.45)} ${fmt(by - lift)} ${fmt(bx + span)} ${fmt(by + lift * 0.3)}" fill="none" stroke="${color}" stroke-width="${fmt(1.6 * unit)}" stroke-linecap="round" opacity="0.72" />`,
    );
  }

  return `<g class="rc-birds">${birds.join('')}</g>`;
}

function buildWeatherOverlaySvg(
  width: number,
  height: number,
  rng: () => number,
  weather: SceneConfig['weather'],
  palette: ColorPalette,
): string {
  const unit = width / 1920;

  if (weather === 'rain' || weather === 'storm') {
    const count = weather === 'storm' ? 210 : 140;
    const streaks: string[] = [];
    for (let i = 0; i < count; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const len = randomRange(rng, 28, 76) * unit;
      const dx = -len * 0.18;
      const op = randomRange(rng, 0.08, 0.24);
      streaks.push(
        `<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(x + dx)}" y2="${fmt(y + len)}" stroke="#dbeafe" stroke-width="${fmt(1.1 * unit)}" opacity="${fmt(op)}" />`,
      );
    }

    let lightning = '';
    if (weather === 'storm') {
      const lx = randomRange(rng, width * 0.22, width * 0.78);
      const ly0 = height * 0.06;
      const pts = [
        `${fmt(lx)},${fmt(ly0)}`,
        `${fmt(lx - 18 * unit)},${fmt(ly0 + height * 0.1)}`,
        `${fmt(lx + 10 * unit)},${fmt(ly0 + height * 0.18)}`,
        `${fmt(lx - 24 * unit)},${fmt(ly0 + height * 0.31)}`,
        `${fmt(lx - 6 * unit)},${fmt(ly0 + height * 0.44)}`,
      ].join(' ');
      lightning = `
        <polyline points="${pts}" fill="none" stroke="#e0f2fe" stroke-width="${fmt(5 * unit)}" opacity="0.22" stroke-linejoin="round" />
        <polyline points="${pts}" fill="none" stroke="#ffffff" stroke-width="${fmt(1.8 * unit)}" opacity="0.78" stroke-linejoin="round" />
      `;
    }

    return `<g class="rc-weather-rain">${lightning}${streaks.join('')}</g>`;
  }

  if (weather === 'snow') {
    const count = 160;
    const flakes: string[] = [];
    for (let i = 0; i < count; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const r = randomRange(rng, 1.1, 3.6) * unit;
      const op = randomRange(rng, 0.2, 0.72);
      flakes.push(
        `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="#f8fafc" opacity="${fmt(op)}" />`,
      );
    }
    return `<g class="rc-weather-snow">${flakes.join('')}</g>`;
  }

  if (weather === 'mist') {
    return `
      <rect x="0" y="${fmt(height * 0.42)}" width="${width}" height="${fmt(height * 0.58)}" fill="url(#rc-heavy-mist)" opacity="0.48" />
    `;
  }

  void palette;
  return '';
}

/**
 * Generates a complete, self-contained, resolution-independent Firewatch-style SVG wallpaper.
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

  const baseSeed = hashSeed(config.seed || 'ridgecraft');
  const rng = createRng(baseSeed);

  // Celestial position follows a clean arc based on time of day
  const h = ((config.timeOfDay % 24) + 24) % 24;
  const dayArc = isNight
    ? ((h >= 20 ? h - 20 : h + 4) / 10) // 20:00..06:00 -> 0..1
    : Math.max(0, Math.min(1, (h - 5.5) / 14.5)); // 05:30..20:00 -> 0..1

  const celestialX = width * (0.16 + dayArc * 0.68);
  const arcElevation = Math.sin(Math.max(0.08, Math.min(0.92, dayArc)) * Math.PI);
  const celestialY = height * (0.56 - arcElevation * 0.34);
  const celestialRadius = Math.min(width, height) * (isNight ? 0.044 : 0.068);

  // Build layered mountain ridges
  const ridgeCount = Math.max(4, Math.min(6, Math.round(config.ridgeCount)));
  const ridgeColors = palette.ridges.slice(palette.ridges.length - ridgeCount);
  const layers: RidgeLayer[] = [];

  const samples = Math.max(96, Math.round(width / 16));
  const aspectScale = Math.max(0.8, width / height / (16 / 9));

  for (let i = 0; i < ridgeCount; i++) {
    const depthRatio = ridgeCount === 1 ? 1 : i / (ridgeCount - 1);
    const noise = createNoise1D(baseSeed + (i + 1) * 7919);
    const offset = randomRange(rng, 0, 120);

    // Higher baseline in the back, stepping down cleanly toward the foreground
    const baseY = height * (0.46 + depthRatio * 0.38);
    // Taller dramatic alpine peaks in back, gentler framing ridges in front
    const amplitude = height * (0.22 - depthRatio * 0.085);
    const freq = (1.6 + depthRatio * 1.45) * aspectScale;
    const isForeground = i === ridgeCount - 1;

    const sampleY = (x: number): number => {
      const nx = x / width;
      const raw = fbm1D(noise, offset + nx * freq, i < 2 ? 5 : 4, 2.05, 0.48);
      // Ridged shaping for distant alpine mountains
      const ridgeShape = i < 2 ? 1 - Math.abs(raw * 2 - 1) * 0.85 : raw;
      // Subtle valley dip in the center on the closest ridge so desktop center breathes
      const valleyDip = isForeground
        ? Math.cos((nx - 0.5) * Math.PI * 2) * height * 0.048
        : 0;
      return baseY - (ridgeShape - 0.45) * amplitude + valleyDip;
    };

    const points: Array<{ x: number; y: number }> = [];
    for (let s = 0; s <= samples; s++) {
      const x = (s / samples) * width;
      points.push({ x, y: sampleY(x) });
    }

    layers.push({
      points,
      color: ridgeColors[i],
      depthRatio,
      sampleY,
    });
  }

  // Pick a scenic ridge crest for the optional landmark on the 2nd-closest ridge
  const landmarkLayerIndex = Math.max(0, ridgeCount - 2);
  const landmarkLayer = layers[landmarkLayerIndex];
  const landmarkRegionStart = Math.floor(samples * 0.58);
  const landmarkRegionEnd = Math.floor(samples * 0.82);
  let bestPoint = landmarkLayer.points[Math.floor(samples * 0.7)];
  for (let idx = landmarkRegionStart; idx <= landmarkRegionEnd; idx++) {
    if (landmarkLayer.points[idx].y < bestPoint.y) {
      bestPoint = landmarkLayer.points[idx];
    }
  }

  // Render each ridge layer + pine forests + mist bands + landmark
  const effectiveMist = Math.min(
    1,
    config.mistIntensity +
      (config.weather === 'mist' ? 0.42 : config.weather === 'rain' ? 0.16 : 0),
  );

  const ridgeSvgParts: string[] = [];
  const unit = Math.min(width, height) / 1080;

  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const pathCommands = [
      `M 0 ${height}`,
      ...layer.points.map((pt) => `L ${fmt(pt.x)} ${fmt(pt.y)}`),
      `L ${width} ${height}`,
      'Z',
    ].join(' ');

    // Subtle atmospheric mist band behind every ridge except the farthest
    if (i > 0 && effectiveMist > 0.03) {
      const mistTop = height * (0.36 + layer.depthRatio * 0.34);
      const mistH = height * (0.28 + effectiveMist * 0.12);
      const mistOpacity = effectiveMist * (0.48 - layer.depthRatio * 0.22);
      ridgeSvgParts.push(
        `<rect x="0" y="${fmt(mistTop)}" width="${width}" height="${fmt(mistH)}" fill="url(#rc-mist-grad)" opacity="${fmt(Math.max(0.04, mistOpacity))}" />`,
      );
    }

    // Landmark sits cleanly behind the ridge outline's trees if on landmarkLayerIndex
    if (i === landmarkLayerIndex && config.landmark !== 'none') {
      const lmScale = unit * 1.12;
      if (config.landmark === 'watchtower') {
        ridgeSvgParts.push(
          buildWatchtowerSvg(
            bestPoint.x,
            bestPoint.y + 4 * unit,
            lmScale,
            layer.color,
            palette.accentLight,
            nightFactor,
          ),
        );
      } else if (config.landmark === 'cabin') {
        ridgeSvgParts.push(
          buildCabinSvg(
            bestPoint.x,
            bestPoint.y + 4 * unit,
            lmScale,
            layer.color,
            palette.accentLight,
            palette.mistColor,
            nightFactor,
          ),
        );
      }
    }

    ridgeSvgParts.push(`<path d="${pathCommands}" fill="${layer.color}" />`);

    // Add procedural pine silhouettes on the closest 3 ridges
    const isForested = i >= ridgeCount - 3;
    if (isForested && config.treeDensity > 0.02) {
      const forestOrder = i - (ridgeCount - 3); // 0, 1, 2 (closest)
      const treeNoise = createNoise1D(baseSeed + (i + 11) * 3571);
      const treeRng = createRng(baseSeed + (i + 29) * 1009);
      const spacing = (24 - config.treeDensity * 12) * (1 + (2 - forestOrder) * 0.22) * unit;
      const treePaths: string[] = [];

      for (let x = -spacing; x <= width + spacing; x += spacing) {
        const jitterX = x + randomRange(treeRng, -spacing * 0.42, spacing * 0.42);
        const clampedX = Math.max(0, Math.min(width, jitterX));

        // Leave a clean scenic clearing right around the landmark
        if (
          i === landmarkLayerIndex &&
          config.landmark !== 'none' &&
          Math.abs(clampedX - bestPoint.x) < 34 * unit
        ) {
          continue;
        }

        const groveMask = treeNoise(clampedX / (140 * unit));
        if (groveMask < 0.34 - config.treeDensity * 0.24) continue;

        const baseY = layer.sampleY(clampedX) + 5 * unit;
        const sizeScale = (0.48 + forestOrder * 0.36) * unit;
        const treeH = randomRange(treeRng, 34, 72) * sizeScale;
        const treeW = treeH * randomRange(treeRng, 0.36, 0.48);
        const lean = randomRange(treeRng, -3, 3) * sizeScale;

        treePaths.push(buildPineTreePath(clampedX, baseY, treeH, treeW, lean));
      }

      if (treePaths.length > 0) {
        ridgeSvgParts.push(`<path d="${treePaths.join(' ')}" fill="${layer.color}" />`);
      }
    }
  }

  // Celestial body (sun with Firewatch concentric halo rings, or crescent moon)
  const celestialOpacity =
    config.weather === 'storm' ? 0.12 : config.weather === 'overcast' ? 0.28 : 1;

  const celestialSvg = isNight
    ? `
      <g class="rc-celestial" opacity="${fmt(celestialOpacity)}">
        <circle cx="${fmt(celestialX)}" cy="${fmt(celestialY)}" r="${fmt(celestialRadius * 3.4)}" fill="url(#rc-celestial-glow)" opacity="0.55" />
        <circle cx="${fmt(celestialX)}" cy="${fmt(celestialY)}" r="${fmt(celestialRadius)}" fill="${palette.celestial}" mask="url(#rc-moon-mask)" />
      </g>
    `
    : `
      <g class="rc-celestial" opacity="${fmt(celestialOpacity)}">
        <circle cx="${fmt(celestialX)}" cy="${fmt(celestialY)}" r="${fmt(celestialRadius * 4.4)}" fill="url(#rc-celestial-glow)" opacity="0.65" />
        <circle cx="${fmt(celestialX)}" cy="${fmt(celestialY)}" r="${fmt(celestialRadius * 2.1)}" fill="${palette.celestialGlow}" opacity="0.14" />
        <circle cx="${fmt(celestialX)}" cy="${fmt(celestialY)}" r="${fmt(celestialRadius * 1.45)}" fill="${palette.celestial}" opacity="0.22" />
        <circle cx="${fmt(celestialX)}" cy="${fmt(celestialY)}" r="${fmt(celestialRadius)}" fill="${palette.celestial}" />
      </g>
    `;

  const grainOpacity = Math.max(0, Math.min(1, config.grainIntensity)) * 0.085;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="rc-sky-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.skyTop}" />
      <stop offset="52%" stop-color="${palette.skyMid}" />
      <stop offset="100%" stop-color="${palette.skyHorizon}" />
    </linearGradient>

    <radialGradient id="rc-celestial-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="0.85" />
      <stop offset="40%" stop-color="${palette.celestialGlow}" stop-opacity="0.35" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="rc-lamp-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.accentLight}" stop-opacity="0.95" />
      <stop offset="45%" stop-color="${palette.accentLight}" stop-opacity="0.32" />
      <stop offset="100%" stop-color="${palette.accentLight}" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="rc-mist-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" stop-opacity="0" />
      <stop offset="45%" stop-color="${palette.mistColor}" stop-opacity="0.72" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0" />
    </linearGradient>

    <linearGradient id="rc-heavy-mist" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" stop-opacity="0" />
      <stop offset="55%" stop-color="${palette.mistColor}" stop-opacity="0.6" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0.18" />
    </linearGradient>

    <radialGradient id="rc-vignette" cx="50%" cy="48%" r="72%">
      <stop offset="55%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.34" />
    </radialGradient>

    <mask id="rc-moon-mask">
      <rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff" />
      <circle cx="${fmt(celestialX + celestialRadius * 0.42)}" cy="${fmt(celestialY - celestialRadius * 0.16)}" r="${fmt(celestialRadius * 0.88)}" fill="#000000" />
    </mask>

    ${
      grainOpacity > 0.004
        ? `<filter id="rc-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
  </defs>

  <!-- Sky -->
  <rect width="${width}" height="${height}" fill="url(#rc-sky-grad)" />

  <!-- Stars -->
  ${config.showStars ? buildStarsSvg(width, height, rng, nightFactor, config.weather) : ''}

  <!-- Sun / Moon -->
  ${celestialSvg}

  <!-- Clouds -->
  ${config.showClouds ? buildCloudsSvg(width, height, rng, palette, config.weather, nightFactor) : ''}

  <!-- Birds -->
  ${config.showBirds ? buildBirdsSvg(width, height, rng, ridgeColors[Math.max(0, ridgeColors.length - 3)], nightFactor, config.weather) : ''}

  <!-- Mountain & Forest Layers -->
  <g class="rc-terrain">
    ${ridgeSvgParts.join('\n    ')}
  </g>

  <!-- Weather Effects -->
  ${buildWeatherOverlaySvg(width, height, rng, config.weather, palette)}

  <!-- Subtle Vignette -->
  <rect width="${width}" height="${height}" fill="url(#rc-vignette)" pointer-events="none" />

  <!-- Poster Film Grain -->
  ${
    grainOpacity > 0.004
      ? `<rect width="${width}" height="${height}" filter="url(#rc-grain)" opacity="${fmt(grainOpacity)}" style="mix-blend-mode: overlay" pointer-events="none" />`
      : ''
  }
</svg>`;

  return {
    svg,
    width,
    height,
    palette,
    isNight,
    nightFactor,
  };
}

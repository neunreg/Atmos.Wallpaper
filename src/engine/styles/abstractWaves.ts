import type { ColorPalette, SceneConfig } from '../../types/scene';
import { lerpColor } from '../palettes';
import { createNoise1D, createRng, fbm1D, hashSeed, randomRange } from '../prng';

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

interface Point {
  x: number;
  y: number;
}

/**
 * Converts a sequence of control points into a smooth C1-continuous cubic-Bezier
 * SVG path segment (starting with M x0 y0 followed by C ...).
 */
function buildSmoothCurvePath(points: Point[], tension = 0.22): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${fmt(points[0].x)} ${fmt(points[0].y)}`;

  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    parts.push(`C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(cp2x)} ${fmt(cp2y)}, ${fmt(p2.x)} ${fmt(p2.y)}`);
  }
  return parts.join(' ');
}

function getWeatherAtmosphere(weather: SceneConfig['weather']): {
  mistBoost: number;
  darkenOpacity: number;
  glowScale: number;
} {
  switch (weather) {
    case 'mist':
      return { mistBoost: 0.3, darkenOpacity: 0.04, glowScale: 1.08 };
    case 'overcast':
      return { mistBoost: 0.2, darkenOpacity: 0.16, glowScale: 0.86 };
    case 'rain':
      return { mistBoost: 0.22, darkenOpacity: 0.14, glowScale: 0.88 };
    case 'snow':
      return { mistBoost: 0.26, darkenOpacity: 0.03, glowScale: 1.04 };
    case 'storm':
      return { mistBoost: 0.16, darkenOpacity: 0.26, glowScale: 0.78 };
    case 'clear':
    default:
      return { mistBoost: 0, darkenOpacity: 0, glowScale: 1 };
  }
}

function buildHalftoneDefs(palette: ColorPalette, unit: number): string {
  const cell = Math.max(4.5, 6.4 * unit);
  const dotR = cell * 0.23;
  const shadowR = cell * 0.16;
  return `
    <pattern id="aw-halftone-pat" width="${fmt(cell)}" height="${fmt(cell)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <circle cx="${fmt(cell * 0.5)}" cy="${fmt(cell * 0.5)}" r="${fmt(dotR)}" fill="${palette.celestial}" opacity="0.72" />
      <circle cx="${fmt(cell * 0.18)}" cy="${fmt(cell * 0.18)}" r="${fmt(shadowR)}" fill="${palette.ridges[5]}" opacity="0.45" />
    </pattern>
    <radialGradient id="aw-halftone-mask-grad" cx="50%" cy="50%" r="68%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95" />
      <stop offset="72%" stop-color="#ffffff" stop-opacity="0.65" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.32" />
    </radialGradient>
    <mask id="aw-halftone-mask">
      <rect width="100%" height="100%" fill="url(#aw-halftone-mask-grad)" />
    </mask>`;
}

function buildWeatherParticlesSvg(
  width: number,
  height: number,
  unit: number,
  rng: () => number,
  palette: ColorPalette,
  weather: SceneConfig['weather'],
): string {
  if (weather === 'rain' || weather === 'storm') {
    const count = weather === 'storm' ? 90 : 58;
    const lines: string[] = [];
    for (let i = 0; i < count; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const len = randomRange(rng, 26, 68) * unit;
      const slant = len * (weather === 'storm' ? 0.24 : 0.12);
      const op = randomRange(rng, 0.04, weather === 'storm' ? 0.14 : 0.1);
      const sw = randomRange(rng, 0.6, 1.2) * unit;
      lines.push(
        `<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(x - slant)}" y2="${fmt(y + len)}" stroke="${palette.celestial}" stroke-width="${fmt(sw)}" stroke-linecap="round" opacity="${fmt(op)}" />`,
      );
    }
    return `<g class="aw-weather-rain" pointer-events="none">${lines.join('')}</g>`;
  }

  if (weather === 'snow') {
    const count = 64;
    const flakes: string[] = [];
    for (let i = 0; i < count; i++) {
      const cx = rng() * width;
      const cy = rng() * height;
      const r = randomRange(rng, 1.1, 3.2) * unit;
      const op = randomRange(rng, 0.08, 0.28);
      flakes.push(
        `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}" fill="${palette.celestial}" opacity="${fmt(op)}" />`,
      );
    }
    return `<g class="aw-weather-snow" pointer-events="none">${flakes.join('')}</g>`;
  }

  return '';
}

function buildSharedOverlays(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  unit: number,
  rng: () => number,
  effectiveMist: number,
  weatherDarken: number,
  grainOpacity: number,
): string {
  const parts: string[] = [];

  if (effectiveMist > 0.03) {
    const mistOp = clamp(effectiveMist * 0.34, 0, 0.38);
    parts.push(
      `<rect width="${width}" height="${height}" fill="url(#aw-mist-veil)" opacity="${fmt(mistOp)}" pointer-events="none" />`,
    );
  }

  if (weatherDarken > 0.01) {
    parts.push(
      `<rect width="${width}" height="${height}" fill="${palette.ridges[5]}" opacity="${fmt(weatherDarken)}" pointer-events="none" />`,
    );
  }

  const weatherParticles = buildWeatherParticlesSvg(
    width,
    height,
    unit,
    rng,
    palette,
    config.weather,
  );
  if (weatherParticles) {
    parts.push(weatherParticles);
  }

  if (config.showHalftone) {
    parts.push(
      `<rect width="${width}" height="${height}" fill="url(#aw-halftone-pat)" mask="url(#aw-halftone-mask)" opacity="0.16" style="mix-blend-mode: soft-light" pointer-events="none" />`,
    );
  }

  parts.push(
    `<rect width="${width}" height="${height}" fill="url(#aw-vignette)" pointer-events="none" />`,
  );

  if (grainOpacity > 0.004) {
    parts.push(
      `<rect width="${width}" height="${height}" filter="url(#aw-grain)" opacity="${fmt(grainOpacity)}" style="mix-blend-mode: overlay" pointer-events="none" />`,
    );
  }

  return parts.join('\n  ');
}

/* ============================================================================
 * MODE 1: SILK RIBBONS — Layered glossy 3D-shaded flowing ribbons
 * ============================================================================ */
function renderSilkRibbons(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
  unit: number,
  rng: () => number,
  effectiveMist: number,
  weatherDarken: number,
  glowScale: number,
  grainOpacity: number,
): string {
  const ribbonCount = clamp(Math.round(config.ridgeCount), 4, 6);
  const isPortrait = height > width;

  // Time-of-day smoothly shifts studio light angle and bloom elevation
  const dayAngle = ((config.timeOfDay - 6) / 12) * Math.PI;
  const lightX = clamp(0.24 + Math.cos(dayAngle) * 0.14, 0.1, 0.48);
  const lightY = clamp(0.2 - Math.sin(dayAngle) * 0.08, 0.08, 0.36);

  const noise = createNoise1D(hashSeed(`${config.seed}-silk-waves`));
  const basePhase = randomRange(rng, 0, Math.PI * 2);
  const secondaryPhase = randomRange(rng, 0, Math.PI * 2);
  const waveFreq = randomRange(rng, 1.55, 2.05);
  const slopeBoost = isPortrait ? 0.24 : 0.36;

  // Color progression from luminous distant silk to deep velvety foreground silk
  const ribbonStartColors = [
    lerpColor(palette.celestialGlow, palette.skyHorizon, 0.45),
    lerpColor(palette.skyMid, palette.celestialGlow, 0.36),
    lerpColor(palette.ridges[0], palette.skyMid, 0.32),
    lerpColor(palette.ridges[1], palette.ridges[2], 0.4),
    lerpColor(palette.ridges[2], palette.ridges[3], 0.52),
    lerpColor(palette.ridges[3], palette.ridges[4], 0.6),
  ];

  const ribbonMidColors = [
    lerpColor(palette.skyMid, palette.ridges[0], 0.38),
    lerpColor(palette.ridges[0], palette.ridges[1], 0.45),
    lerpColor(palette.ridges[1], palette.ridges[2], 0.55),
    lerpColor(palette.ridges[2], palette.ridges[3], 0.6),
    lerpColor(palette.ridges[3], palette.ridges[4], 0.65),
    lerpColor(palette.ridges[4], palette.ridges[5], 0.55),
  ];

  const ribbonDeepColors = [
    palette.ridges[1],
    palette.ridges[2],
    palette.ridges[3],
    palette.ridges[4],
    palette.ridges[5],
    lerpColor(palette.ridges[5], '#05060a', 0.35),
  ];

  const defsParts: string[] = [];
  const layerParts: string[] = [];

  // Backdrop gradient & ambient bloom
  const bgTop = lerpColor(palette.skyHorizon, palette.celestialGlow, isNight ? 0.15 : 0.35);
  const bgMid = lerpColor(palette.skyMid, palette.skyTop, nightFactor * 0.45);
  const bgDeep = palette.ridges[5];

  defsParts.push(`
    <linearGradient id="aw-silk-bg" x1="${fmt(lightX * 100)}%" y1="0%" x2="${fmt((1 - lightX * 0.5) * 100)}%" y2="100%">
      <stop offset="0%" stop-color="${bgTop}" />
      <stop offset="44%" stop-color="${bgMid}" />
      <stop offset="100%" stop-color="${bgDeep}" />
    </linearGradient>
    <radialGradient id="aw-silk-bloom" cx="${fmt(lightX * 100)}%" cy="${fmt(lightY * 100)}%" r="64%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="${fmt(0.46 * glowScale * (1 - nightFactor * 0.25))}" />
      <stop offset="38%" stop-color="${palette.celestialGlow}" stop-opacity="${fmt(0.28 * glowScale)}" />
      <stop offset="100%" stop-color="${palette.skyMid}" stop-opacity="0" />
    </radialGradient>
    <filter id="aw-ribbon-shadow-soft" x="-12%" y="-24%" width="124%" height="148%">
      <feGaussianBlur stdDeviation="${fmt(18 * unit)}" />
    </filter>
    <filter id="aw-ribbon-shadow-tight" x="-8%" y="-16%" width="116%" height="132%">
      <feGaussianBlur stdDeviation="${fmt(6 * unit)}" />
    </filter>
    <filter id="aw-rim-glow" x="-6%" y="-14%" width="112%" height="128%">
      <feGaussianBlur stdDeviation="${fmt(3.2 * unit)}" />
    </filter>`);

  const sampleCount = 7;
  const xMin = -width * 0.08;
  const xMax = width * 1.08;
  const shadowColor = lerpColor(palette.ridges[5], '#020308', 0.58);

  for (let i = 0; i < ribbonCount; i++) {
    const depthT = ribbonCount === 1 ? 0.5 : i / (ribbonCount - 1);
    const colorIdx = Math.min(5, Math.round(depthT * 5));

    // Diagonal S-curve baseline rising from lower-left toward upper-right
    const leftY =
      height * (0.42 + depthT * 0.52) + randomRange(rng, -height * 0.018, height * 0.018);
    const rightY =
      height * (0.42 - slopeBoost + depthT * 0.52) +
      randomRange(rng, -height * 0.018, height * 0.018);

    const ampPrimary = height * randomRange(rng, 0.055, 0.092) * (1 - depthT * 0.16);
    const ampSecondary = height * randomRange(rng, 0.022, 0.044);
    const layerPhase = basePhase + i * randomRange(rng, 0.42, 0.64);
    const layerPhase2 = secondaryPhase + i * 0.78;
    const noiseOffset = i * 4.37;

    const pts: Point[] = [];
    for (let s = 0; s < sampleCount; s++) {
      const t = s / (sampleCount - 1);
      const x = xMin + (xMax - xMin) * t;
      const diagY = leftY + (rightY - leftY) * t;
      const sCurve =
        Math.sin(t * Math.PI * waveFreq + layerPhase) * ampPrimary +
        Math.cos(t * Math.PI * (waveFreq * 1.65) + layerPhase2) * ampSecondary;
      const organic = (fbm1D(noise, t * 2.4 + noiseOffset, 3) - 0.5) * height * 0.065;
      pts.push({ x, y: diagY + sCurve + organic });
    }

    const crestPath = buildSmoothCurvePath(pts, 0.22);
    const fillPath = `${crestPath} L ${fmt(xMax)} ${fmt(height + 90 * unit)} L ${fmt(xMin)} ${fmt(height + 90 * unit)} Z`;

    const cStart = ribbonStartColors[colorIdx];
    const cMid = ribbonMidColors[colorIdx];
    const cDeep = ribbonDeepColors[colorIdx];
    const sheenColor = lerpColor(palette.celestial, palette.accentLight, 0.35 + depthT * 0.35);

    defsParts.push(`
    <linearGradient id="aw-ribbon-grad-${i}" x1="12%" y1="0%" x2="86%" y2="100%">
      <stop offset="0%" stop-color="${cStart}" />
      <stop offset="32%" stop-color="${cMid}" />
      <stop offset="68%" stop-color="${lerpColor(cMid, cDeep, 0.55)}" />
      <stop offset="100%" stop-color="${cDeep}" />
    </linearGradient>
    <linearGradient id="aw-ribbon-sheen-${i}" x1="${fmt(lightX * 100)}%" y1="0%" x2="${fmt((lightX + 0.35) * 100)}%" y2="62%">
      <stop offset="0%" stop-color="${sheenColor}" stop-opacity="${fmt((0.32 - depthT * 0.14) * glowScale)}" />
      <stop offset="28%" stop-color="${palette.celestialGlow}" stop-opacity="${fmt((0.14 - depthT * 0.05) * glowScale)}" />
      <stop offset="65%" stop-color="${cMid}" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="aw-rim-grad-${i}" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="${fmt(0.24 + (1 - depthT) * 0.25)}" />
      <stop offset="28%" stop-color="${palette.celestial}" stop-opacity="${fmt(0.82 - depthT * 0.2)}" />
      <stop offset="62%" stop-color="${palette.accentLight}" stop-opacity="${fmt(0.92 - depthT * 0.18)}" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="${fmt(0.32 + (1 - depthT) * 0.2)}" />
    </linearGradient>`);

    const shadowShiftY = -(10 + depthT * 8) * unit;
    const shadowShiftX = -(5 + depthT * 3) * unit;
    const softShadowOp = clamp(0.36 + depthT * 0.2, 0.28, 0.58);
    const tightShadowOp = clamp(0.26 + depthT * 0.18, 0.2, 0.46);
    const rimStrokeW = (2.2 - depthT * 0.55) * unit;

    layerParts.push(`
    <g class="aw-silk-ribbon aw-silk-ribbon-${i}">
      <!-- Broad 3D cast shadow onto the ribbon beneath -->
      <path d="${fillPath}" transform="translate(${fmt(shadowShiftX)}, ${fmt(shadowShiftY)})" fill="${shadowColor}" opacity="${fmt(softShadowOp)}" filter="url(#aw-ribbon-shadow-soft)" />
      <!-- Tight contact fold shadow -->
      <path d="${fillPath}" transform="translate(${fmt(shadowShiftX * 0.35)}, ${fmt(shadowShiftY * 0.32)})" fill="${shadowColor}" opacity="${fmt(tightShadowOp)}" filter="url(#aw-ribbon-shadow-tight)" />
      <!-- Sculpted silk body -->
      <path d="${fillPath}" fill="url(#aw-ribbon-grad-${i})" />
      <!-- Volumetric satin sheen -->
      <path d="${fillPath}" fill="url(#aw-ribbon-sheen-${i})" />
      <!-- Soft specular crest bloom -->
      <path d="${crestPath}" fill="none" stroke="url(#aw-rim-grad-${i})" stroke-width="${fmt(rimStrokeW * 2.6)}" stroke-linecap="round" opacity="0.28" filter="url(#aw-rim-glow)" />
      <!-- Crisp luminous silk highlight rim -->
      <path d="${crestPath}" fill="none" stroke="url(#aw-rim-grad-${i})" stroke-width="${fmt(rimStrokeW)}" stroke-linecap="round" />
    </g>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    ${defsParts.join('\n    ')}
    <linearGradient id="aw-mist-veil" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" stop-opacity="0.65" />
      <stop offset="55%" stop-color="${palette.skyHorizon}" stop-opacity="0.25" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0.45" />
    </linearGradient>
    <radialGradient id="aw-vignette" cx="50%" cy="48%" r="74%">
      <stop offset="58%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="${palette.ridges[5]}" stop-opacity="0.34" />
    </radialGradient>
    ${config.showHalftone ? buildHalftoneDefs(palette, unit) : ''}
    ${
      grainOpacity > 0.004
        ? `<filter id="aw-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
  </defs>

  <!-- Smooth Atmospheric Backdrop -->
  <rect width="${width}" height="${height}" fill="url(#aw-silk-bg)" />
  <rect width="${width}" height="${height}" fill="url(#aw-silk-bloom)" />

  <!-- Layered 3D Sculpted Silk Ribbons -->
  <g class="aw-silk-stack">
    ${layerParts.join('\n    ')}
  </g>

  ${buildSharedOverlays(config, width, height, palette, unit, rng, effectiveMist, weatherDarken, grainOpacity)}
</svg>`;
}

/* ============================================================================
 * MODE 2: FLUTED GLASS — Vertical ribbed/fluted glass prism refraction
 * ============================================================================ */
function renderFlutedGlass(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
  unit: number,
  rng: () => number,
  effectiveMist: number,
  weatherDarken: number,
  glowScale: number,
  grainOpacity: number,
): string {
  const aspect = width / height;
  const ridgeNorm = clamp((config.ridgeCount - 4) / 2, 0, 1);

  // 24..42 vertical ribbed glass slats scaled by aspect ratio & ridgeCount
  const aspectFactor = clamp((aspect - 0.45) / 2.2, 0, 1);
  const slatCount = clamp(Math.round(24 + aspectFactor * 12 + ridgeNorm * 6), 24, 42);
  const slatW = width / slatCount;

  const minDim = Math.min(width, height);
  const dayShift = Math.cos(((config.timeOfDay - 6) / 12) * Math.PI) * 0.06;
  const horizonY = height * clamp(0.5 + randomRange(rng, -0.035, 0.035), 0.43, 0.57);
  const orbX = width * clamp(0.5 + randomRange(rng, -0.08, 0.08) + dayShift, 0.34, 0.66);
  const orbR = minDim * randomRange(rng, 0.34, 0.44);

  const secondaryOrbX = width * clamp(1 - orbX / width + randomRange(rng, -0.06, 0.06), 0.22, 0.78);
  const secondaryOrbY = horizonY + randomRange(rng, -height * 0.14, height * 0.14);

  const noise = createNoise1D(hashSeed(`${config.seed}-fluted-refract`));
  const refractPhase = randomRange(rng, 0, Math.PI * 2);

  const clipDefs: string[] = [];
  const slatElements: string[] = [];

  for (let k = 0; k < slatCount; k++) {
    const x = k * slatW;
    const t = slatCount === 1 ? 0.5 : k / (slatCount - 1);
    const centerDist = (t - 0.5) * 2; // -1..1

    // Optical cylindrical lens refraction: smooth prism wave + subtle seeded dispersion
    const lensShift =
      Math.sin(t * Math.PI * 2.4 + refractPhase) * slatW * 0.62 +
      centerDist * slatW * 0.48 +
      (fbm1D(noise, t * 5.2, 2) - 0.5) * slatW * 0.75;

    // Slight vertical prism micro-shift for tactile glass realism
    const vShift = Math.cos(t * Math.PI * 3.1 + refractPhase) * 3.5 * unit;

    clipDefs.push(
      `<clipPath id="aw-slat-clip-${k}"><rect x="${fmt(x)}" y="0" width="${fmt(slatW + 0.65)}" height="${height}" /></clipPath>`,
    );

    // Specular edge brightness intensifies near the backlit orb
    const distToOrb = Math.abs(x + slatW * 0.5 - orbX) / (width * 0.55);
    const catchOp = clamp(0.36 - distToOrb * 0.22, 0.1, 0.38) * glowScale;

    slatElements.push(`
    <g class="aw-fluted-slat-${k}" clip-path="url(#aw-slat-clip-${k})">
      <use href="#aw-fluted-scene" transform="translate(${fmt(lensShift)}, ${fmt(vShift)})" />
      <rect x="${fmt(x)}" y="0" width="${fmt(slatW + 0.5)}" height="${height}" fill="url(#aw-fluted-rib-grad)" />
      <rect x="${fmt(x + slatW * 0.06)}" y="0" width="${fmt(Math.max(1.1, slatW * 0.08))}" height="${height}" fill="url(#aw-fluted-catchlight)" opacity="${fmt(catchOp)}" />
    </g>`);
  }

  const deepTop = lerpColor(palette.ridges[5], palette.skyTop, isNight ? 0.32 : 0.58);
  const deepBot = lerpColor(palette.ridges[5], palette.ridges[4], 0.45);
  const slitH = Math.max(2.5 * unit, height * 0.0085);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <!-- Backlit Composition Gradients -->
    <linearGradient id="aw-fluted-bg" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${deepTop}" />
      <stop offset="28%" stop-color="${palette.skyTop}" />
      <stop offset="46%" stop-color="${palette.skyMid}" />
      <stop offset="50%" stop-color="${lerpColor(palette.celestialGlow, palette.skyHorizon, 0.5)}" />
      <stop offset="56%" stop-color="${palette.ridges[2]}" />
      <stop offset="78%" stop-color="${palette.ridges[4]}" />
      <stop offset="100%" stop-color="${deepBot}" />
    </linearGradient>

    <radialGradient id="aw-fluted-orb-outer" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="${fmt(0.95 * glowScale)}" />
      <stop offset="32%" stop-color="${palette.celestialGlow}" stop-opacity="${fmt(0.76 * glowScale)}" />
      <stop offset="68%" stop-color="${palette.skyMid}" stop-opacity="${fmt(0.34 * glowScale)}" />
      <stop offset="100%" stop-color="${palette.skyTop}" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="aw-fluted-orb-core" cx="50%" cy="48%" r="50%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="${fmt(0.98 * glowScale)}" />
      <stop offset="52%" stop-color="${palette.accentLight}" stop-opacity="${fmt(0.62 * glowScale)}" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="aw-fluted-prism-lobe" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.skyHorizon}" stop-opacity="${fmt(0.45 * glowScale)}" />
      <stop offset="50%" stop-color="${palette.ridges[1]}" stop-opacity="0.22" />
      <stop offset="100%" stop-color="${palette.ridges[3]}" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="aw-fluted-horizon-bloom" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.celestialGlow}" stop-opacity="0" />
      <stop offset="38%" stop-color="${palette.celestialGlow}" stop-opacity="${fmt(0.42 * glowScale)}" />
      <stop offset="50%" stop-color="${palette.celestial}" stop-opacity="${fmt(0.88 * glowScale)}" />
      <stop offset="62%" stop-color="${palette.accentLight}" stop-opacity="${fmt(0.36 * glowScale)}" />
      <stop offset="100%" stop-color="${palette.ridges[2]}" stop-opacity="0" />
    </linearGradient>

    <linearGradient id="aw-fluted-slit-grad" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="${palette.celestialGlow}" stop-opacity="0.08" />
      <stop offset="22%" stop-color="${palette.celestial}" stop-opacity="${fmt(0.75 * glowScale)}" />
      <stop offset="50%" stop-color="#ffffff" stop-opacity="${fmt(0.96 * glowScale)}" />
      <stop offset="78%" stop-color="${palette.celestial}" stop-opacity="${fmt(0.75 * glowScale)}" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0.08" />
    </linearGradient>

    <filter id="aw-fluted-soft-blur" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="${fmt(26 * unit)}" />
    </filter>
    <filter id="aw-fluted-slit-blur" x="-10%" y="-80%" width="120%" height="260%">
      <feGaussianBlur stdDeviation="${fmt(9 * unit)}" />
    </filter>

    <!-- Cylindrical Specular Glass Rib Gradient -->
    <linearGradient id="aw-fluted-rib-grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="${fmt(0.3 - nightFactor * 0.06)}" />
      <stop offset="9%" stop-color="${palette.celestial}" stop-opacity="0.16" />
      <stop offset="24%" stop-color="#ffffff" stop-opacity="0.02" />
      <stop offset="52%" stop-color="#000000" stop-opacity="0" />
      <stop offset="78%" stop-color="${palette.ridges[5]}" stop-opacity="0.14" />
      <stop offset="92%" stop-color="#000000" stop-opacity="0.34" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.46" />
    </linearGradient>

    <linearGradient id="aw-fluted-catchlight" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="0.06" />
      <stop offset="35%" stop-color="${palette.celestial}" stop-opacity="0.52" />
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.92" />
      <stop offset="65%" stop-color="${palette.accentLight}" stop-opacity="0.46" />
      <stop offset="100%" stop-color="${palette.celestial}" stop-opacity="0.04" />
    </linearGradient>

    <!-- Backlit Scene Master Group (Refracted through each vertical glass slat) -->
    <g id="aw-fluted-scene">
      <rect x="${fmt(-slatW * 2)}" y="${fmt(-20 * unit)}" width="${fmt(width + slatW * 4)}" height="${fmt(height + 40 * unit)}" fill="url(#aw-fluted-bg)" />

      <!-- Secondary atmospheric prism color lobe -->
      <ellipse cx="${fmt(secondaryOrbX)}" cy="${fmt(secondaryOrbY)}" rx="${fmt(orbR * 1.45)}" ry="${fmt(orbR * 0.92)}" fill="url(#aw-fluted-prism-lobe)" filter="url(#aw-fluted-soft-blur)" />

      <!-- Luminous dual-horizon ambient bloom -->
      <rect x="${fmt(-slatW * 2)}" y="${fmt(horizonY - height * 0.24)}" width="${fmt(width + slatW * 4)}" height="${fmt(height * 0.48)}" fill="url(#aw-fluted-horizon-bloom)" />

      <!-- Primary luminous glowing orb -->
      <circle cx="${fmt(orbX)}" cy="${fmt(horizonY)}" r="${fmt(orbR * 1.48)}" fill="url(#aw-fluted-orb-outer)" filter="url(#aw-fluted-soft-blur)" />
      <circle cx="${fmt(orbX)}" cy="${fmt(horizonY)}" r="${fmt(orbR * 0.72)}" fill="url(#aw-fluted-orb-core)" />

      <!-- Crisp glowing horizon slit + soft vertical bleed -->
      <rect x="${fmt(-slatW * 2)}" y="${fmt(horizonY - slitH * 2.4)}" width="${fmt(width + slatW * 4)}" height="${fmt(slitH * 4.8)}" fill="url(#aw-fluted-slit-grad)" opacity="0.65" filter="url(#aw-fluted-slit-blur)" />
      <rect x="${fmt(-slatW * 2)}" y="${fmt(horizonY - slitH * 0.5)}" width="${fmt(width + slatW * 4)}" height="${fmt(slitH)}" fill="url(#aw-fluted-slit-grad)" />
    </g>

    ${clipDefs.join('\n    ')}

    <linearGradient id="aw-mist-veil" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" stop-opacity="0.18" />
      <stop offset="50%" stop-color="${palette.mistColor}" stop-opacity="0.58" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0.2" />
    </linearGradient>

    <radialGradient id="aw-vignette" cx="50%" cy="50%" r="72%">
      <stop offset="54%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="${palette.ridges[5]}" stop-opacity="0.48" />
    </radialGradient>

    ${config.showHalftone ? buildHalftoneDefs(palette, unit) : ''}
    ${
      grainOpacity > 0.004
        ? `<filter id="aw-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
  </defs>

  <!-- Base Fallback Fill -->
  <rect width="${width}" height="${height}" fill="${deepTop}" />

  <!-- Procedural Vertical Fluted Glass Slats with Optical Refraction -->
  <g class="aw-fluted-slats">
    ${slatElements.join('\n    ')}
  </g>

  ${buildSharedOverlays(config, width, height, palette, unit, rng, effectiveMist, weatherDarken, grainOpacity)}
</svg>`;
}

/* ============================================================================
 * MODE 3: ECLIPSE ORB — Minimalist grainy planetary / luminous aura orb
 * ============================================================================ */
function renderEclipseOrb(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
  unit: number,
  rng: () => number,
  effectiveMist: number,
  weatherDarken: number,
  glowScale: number,
  grainOpacity: number,
): string {
  const minDim = Math.min(width, height);
  const isPortrait = height > width;

  // Off-center sculptural planetary placement, responsive to seed & timeOfDay
  const sideBias = rng() > 0.45 ? 1 : -1;
  const timeShiftX = Math.cos(((config.timeOfDay - 6) / 12) * Math.PI) * 0.06;
  const timeShiftY = -Math.sin(((config.timeOfDay - 6) / 12) * Math.PI) * 0.05;

  const orbX = isPortrait
    ? width * clamp(0.5 + sideBias * randomRange(rng, 0.08, 0.18) + timeShiftX, 0.26, 0.74)
    : width * clamp(0.5 + sideBias * randomRange(rng, 0.1, 0.2) + timeShiftX, 0.24, 0.76);
  const orbY = height * clamp(0.5 + randomRange(rng, -0.07, 0.09) + timeShiftY, 0.36, 0.64);
  const orbR = minDim * randomRange(rng, 0.37, 0.47);

  // Lit hemisphere focal point inside the sphere
  const litDirX = -sideBias; // Light sweeps inward toward canvas center
  const litFx = 50 + litDirX * 26;
  const litFy = 32;

  // Sweeping inner terminator shadow sphere offset to opposite hemisphere
  const shadowCx = orbX - litDirX * orbR * 0.38;
  const shadowCy = orbY + orbR * 0.3;
  const shadowR = orbR * 1.06;

  // Secondary ambient aura glow in opposite corner for balanced composition
  const oppX =
    sideBias > 0 ? width * randomRange(rng, 0.08, 0.2) : width * randomRange(rng, 0.8, 0.92);
  const oppY =
    orbY > height * 0.5
      ? height * randomRange(rng, 0.1, 0.24)
      : height * randomRange(rng, 0.76, 0.9);
  const oppRx = Math.max(width, height) * 0.38;
  const oppRy = minDim * 0.42;

  const obsidianDeep = lerpColor(palette.ridges[5], '#03040a', isNight ? 0.62 : 0.44);
  const twilightMid = lerpColor(palette.ridges[5], palette.skyTop, isNight ? 0.36 : 0.52);
  const terminatorColor = lerpColor(palette.ridges[5], '#020206', 0.72);

  // Subtle concentric atmospheric aura rings scaled by ridgeCount
  const ringCount = clamp(Math.round(config.ridgeCount) - 3, 1, 3);
  const auraRings: string[] = [];
  for (let r = 0; r < ringCount; r++) {
    const scale = 1.14 + r * 0.16;
    const op = clamp((0.14 - r * 0.038) * glowScale, 0.03, 0.16);
    auraRings.push(
      `<circle cx="${fmt(orbX)}" cy="${fmt(orbY)}" r="${fmt(orbR * scale)}" fill="none" stroke="${palette.celestialGlow}" stroke-width="${fmt((1.2 + r * 0.4) * unit)}" opacity="${fmt(op)}" />`,
    );
  }

  // Minimalist fine-art star dust when showStars is enabled
  const starParts: string[] = [];
  if (config.showStars) {
    const starCount = Math.round(48 + (width / 1920) * 32);
    for (let i = 0; i < starCount; i++) {
      const sx = rng() * width;
      const sy = rng() * height;
      const dist = Math.hypot(sx - orbX, sy - orbY);
      if (dist < orbR * 1.04) continue;
      const sr = randomRange(rng, 0.55, 1.55) * unit;
      const sop = randomRange(rng, 0.14, 0.56) * (0.65 + nightFactor * 0.35);
      starParts.push(
        `<circle cx="${fmt(sx)}" cy="${fmt(sy)}" r="${fmt(sr)}" fill="${palette.celestial}" opacity="${fmt(sop)}" />`,
      );
    }
  }

  // Crescent limb highlight offset
  const rimCx = orbX + litDirX * orbR * 0.04;
  const rimCy = orbY - orbR * 0.04;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="aw-eclipse-bg" x1="${sideBias > 0 ? '100%' : '0%'}" y1="0%" x2="${sideBias > 0 ? '0%' : '100%'}" y2="100%">
      <stop offset="0%" stop-color="${twilightMid}" />
      <stop offset="52%" stop-color="${palette.ridges[5]}" />
      <stop offset="100%" stop-color="${obsidianDeep}" />
    </linearGradient>

    <radialGradient id="aw-eclipse-corona-wide" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.celestialGlow}" stop-opacity="${fmt(0.56 * glowScale)}" />
      <stop offset="36%" stop-color="${palette.skyMid}" stop-opacity="${fmt(0.32 * glowScale)}" />
      <stop offset="68%" stop-color="${palette.skyTop}" stop-opacity="0.12" />
      <stop offset="100%" stop-color="${palette.ridges[5]}" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="aw-eclipse-corona-tight" cx="${fmt(litFx)}%" cy="${fmt(litFy)}%" r="58%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="${fmt(0.88 * glowScale)}" />
      <stop offset="42%" stop-color="${palette.celestialGlow}" stop-opacity="${fmt(0.54 * glowScale)}" />
      <stop offset="100%" stop-color="${palette.skyMid}" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="aw-eclipse-sphere-grad" cx="${fmt(litFx)}%" cy="${fmt(litFy)}%" r="74%" fx="${fmt(litFx)}%" fy="${fmt(litFy)}%">
      <stop offset="0%" stop-color="${palette.celestial}" />
      <stop offset="22%" stop-color="${palette.celestialGlow}" />
      <stop offset="50%" stop-color="${palette.skyMid}" />
      <stop offset="76%" stop-color="${palette.skyTop}" />
      <stop offset="100%" stop-color="${obsidianDeep}" />
    </radialGradient>

    <radialGradient id="aw-eclipse-opp-aura" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${lerpColor(palette.celestialGlow, palette.skyMid, 0.45)}" stop-opacity="${fmt(0.34 * glowScale)}" />
      <stop offset="48%" stop-color="${palette.skyTop}" stop-opacity="0.16" />
      <stop offset="100%" stop-color="${palette.ridges[5]}" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="aw-eclipse-rim-grad" x1="${litDirX > 0 ? '100%' : '0%'}" y1="0%" x2="${litDirX > 0 ? '0%' : '100%'}" y2="100%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="${fmt(0.92 * glowScale)}" />
      <stop offset="38%" stop-color="${palette.accentLight}" stop-opacity="${fmt(0.45 * glowScale)}" />
      <stop offset="72%" stop-color="${palette.skyMid}" stop-opacity="0.04" />
      <stop offset="100%" stop-color="${palette.ridges[5]}" stop-opacity="0" />
    </linearGradient>

    <clipPath id="aw-eclipse-sphere-clip">
      <circle cx="${fmt(orbX)}" cy="${fmt(orbY)}" r="${fmt(orbR)}" />
    </clipPath>

    <filter id="aw-orb-corona-blur" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="${fmt(34 * unit)}" />
    </filter>
    <filter id="aw-orb-shadow-blur" x="-35%" y="-35%" width="170%" height="170%">
      <feGaussianBlur stdDeviation="${fmt(42 * unit)}" />
    </filter>
    <filter id="aw-orb-rim-blur" x="-15%" y="-15%" width="130%" height="130%">
      <feGaussianBlur stdDeviation="${fmt(4.5 * unit)}" />
    </filter>

    <linearGradient id="aw-mist-veil" x1="0%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="${palette.mistColor}" stop-opacity="0.48" />
      <stop offset="55%" stop-color="${palette.skyMid}" stop-opacity="0.14" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0" />
    </linearGradient>

    <radialGradient id="aw-vignette" cx="50%" cy="50%" r="74%">
      <stop offset="56%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.42" />
    </radialGradient>

    ${config.showHalftone ? buildHalftoneDefs(palette, unit) : ''}
    ${
      grainOpacity > 0.004
        ? `<filter id="aw-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.86" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
  </defs>

  <!-- Deep Obsidian / Twilight Canvas -->
  <rect width="${width}" height="${height}" fill="url(#aw-eclipse-bg)" />

  <!-- Subtle Opposite-Corner Ambient Aura Glow -->
  <ellipse cx="${fmt(oppX)}" cy="${fmt(oppY)}" rx="${fmt(oppRx)}" ry="${fmt(oppRy)}" fill="url(#aw-eclipse-opp-aura)" filter="url(#aw-orb-corona-blur)" />

  <!-- Minimalist Starlight Dust -->
  ${starParts.length > 0 ? `<g class="aw-eclipse-stars">${starParts.join('')}</g>` : ''}

  <!-- Atmospheric Concentric Aura Rings -->
  <g class="aw-eclipse-rings">
    ${auraRings.join('\n    ')}
  </g>

  <!-- Outer Planetary Corona Scatter -->
  <circle cx="${fmt(orbX)}" cy="${fmt(orbY)}" r="${fmt(orbR * 2.08)}" fill="url(#aw-eclipse-corona-wide)" />
  <circle cx="${fmt(orbX + litDirX * orbR * 0.1)}" cy="${fmt(orbY - orbR * 0.08)}" r="${fmt(orbR * 1.24)}" fill="url(#aw-eclipse-corona-tight)" filter="url(#aw-orb-corona-blur)" />

  <!-- Giant Luminous Atmospheric Sphere with Sculptural Inner Terminator Shadow -->
  <g class="aw-eclipse-sphere" clip-path="url(#aw-eclipse-sphere-clip)">
    <circle cx="${fmt(orbX)}" cy="${fmt(orbY)}" r="${fmt(orbR)}" fill="url(#aw-eclipse-sphere-grad)" />
    <!-- Sweeping Soft Inner Terminator Shadow for 3D Volume -->
    <circle cx="${fmt(shadowCx)}" cy="${fmt(shadowCy)}" r="${fmt(shadowR)}" fill="${terminatorColor}" opacity="${fmt(0.84 + nightFactor * 0.08)}" filter="url(#aw-orb-shadow-blur)" />
  </g>

  <!-- Luminous Eclipse Rim Light -->
  <circle cx="${fmt(rimCx)}" cy="${fmt(rimCy)}" r="${fmt(orbR)}" fill="none" stroke="url(#aw-eclipse-rim-grad)" stroke-width="${fmt(3.2 * unit)}" opacity="0.65" filter="url(#aw-orb-rim-blur)" />
  <circle cx="${fmt(orbX)}" cy="${fmt(orbY)}" r="${fmt(orbR)}" fill="none" stroke="url(#aw-eclipse-rim-grad)" stroke-width="${fmt(1.35 * unit)}" opacity="0.82" />

  ${buildSharedOverlays(config, width, height, palette, unit, rng, effectiveMist, weatherDarken, grainOpacity)}
</svg>`;
}

export function renderAbstractWavesSvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  const unit = Math.min(width, height) / 1080;
  const rng = createRng(`${config.seed}|abstract-waves|${config.abstractMode}`);
  const weatherAtmos = getWeatherAtmosphere(config.weather);
  const effectiveMist = clamp(config.mistIntensity + weatherAtmos.mistBoost, 0, 1);

  // Analog film grain — slightly richer on eclipse-orb for the signature grainy aura look
  const rawGrain = clamp(config.grainIntensity, 0, 1);
  const grainOpacity =
    rawGrain <= 0.005
      ? 0
      : config.abstractMode === 'eclipse-orb'
        ? clamp(rawGrain * 0.28 + 0.045, 0, 0.36)
        : clamp(rawGrain * 0.18, 0, 0.24);

  switch (config.abstractMode) {
    case 'fluted-glass':
      return renderFlutedGlass(
        config,
        width,
        height,
        palette,
        nightFactor,
        isNight,
        unit,
        rng,
        effectiveMist,
        weatherAtmos.darkenOpacity,
        weatherAtmos.glowScale,
        grainOpacity,
      );
    case 'eclipse-orb':
      return renderEclipseOrb(
        config,
        width,
        height,
        palette,
        nightFactor,
        isNight,
        unit,
        rng,
        effectiveMist,
        weatherAtmos.darkenOpacity,
        weatherAtmos.glowScale,
        grainOpacity,
      );
    case 'silk-ribbons':
    default:
      return renderSilkRibbons(
        config,
        width,
        height,
        palette,
        nightFactor,
        isNight,
        unit,
        rng,
        effectiveMist,
        weatherAtmos.darkenOpacity,
        weatherAtmos.glowScale,
        grainOpacity,
      );
  }
}

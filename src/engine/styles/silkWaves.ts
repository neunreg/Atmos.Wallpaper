import type { ColorPalette, SceneConfig } from '../../types/scene';
import { createRng, randomRange } from '../prng';

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

interface Point {
  x: number;
  y: number;
}

/**
 * Builds a smooth C1-continuous cubic Bezier SVG path through the given points
 * using Catmull-Rom tangent estimation.
 */
function buildSmoothCurvePath(points: Point[]): string {
  if (points.length < 2) return '';
  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    parts.push(
      `C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(cp2x)} ${fmt(cp2y)}, ${fmt(p2.x)} ${fmt(p2.y)}`,
    );
  }

  return parts.join(' ');
}

/**
 * Renders an ultra-clean dark Velvet & Cobalt Silk Waves wallpaper with
 * sweeping cubic-Bezier satin folds, luminous directional gradients,
 * soft Gaussian glow ribbons, and deep shadow troughs.
 */
export function renderSilkWavesSvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  void nightFactor;
  void isNight;

  const rng = createRng(`${config.seed}::silk-waves`);
  const foldCount = Math.max(4, Math.min(6, Math.round(config.ridgeCount)));
  const softness = Math.max(0, Math.min(1, config.softness));
  const minDim = Math.min(width, height);

  // Resolution-independent blur radii scaled by softness
  const ambientBlur = minDim * (0.045 + softness * 0.085);
  const glowBlur = minDim * (0.014 + softness * 0.042);
  const highlightBlur = minDim * (0.004 + softness * 0.014);
  const shadowBlur = minDim * (0.018 + softness * 0.036);

  // Global diagonal sweep direction (+1 slopes down-right, -1 slopes up-right)
  const sweepSign = rng() > 0.45 ? -1 : 1;
  const globalTilt = sweepSign * randomRange(rng, 0.14, 0.28);
  const phaseBase = randomRange(rng, 0, Math.PI * 2);

  // Build luminous fold color stops cycling through palette accents and ridges
  const crestColors = [
    palette.skyHorizon,
    palette.celestial,
    palette.accentLight,
    palette.mistColor,
    palette.celestial,
    palette.skyHorizon,
  ];
  const midColors = [
    palette.celestialGlow,
    palette.ridges[0],
    palette.ridges[1],
    palette.ridges[2],
    palette.ridges[3],
    palette.ridges[4],
  ];
  const troughColors = [
    palette.ridges[3],
    palette.ridges[4],
    palette.ridges[4],
    palette.ridges[5],
    palette.ridges[5],
    palette.ridges[5],
  ];

  const defs: string[] = [];
  const foldMarkup: string[] = [];

  // Ambient bloom focal points behind the waves
  const bloom1X = width * randomRange(rng, 0.22, 0.78);
  const bloom1Y = height * randomRange(rng, 0.18, 0.45);
  const bloom2X = width * randomRange(rng, 0.2, 0.8);
  const bloom2Y = height * randomRange(rng, 0.52, 0.82);

  const marginX = width * 0.18;
  const spanX = width + marginX * 2;
  const segments = 5;

  for (let i = 0; i < foldCount; i++) {
    const t = foldCount === 1 ? 0.5 : i / (foldCount - 1);
    // Distribute folds from upper-mid to lower-foreground with generous breathing room
    const baseY = height * (0.2 + t * 0.64);
    const waveAmp = height * randomRange(rng, 0.065, 0.125) * (1 - t * 0.18);
    const waveFreq = randomRange(rng, 1.05, 1.65);
    const phase = phaseBase + i * randomRange(rng, 0.85, 1.35);
    const layerTilt = globalTilt * randomRange(rng, 0.78, 1.22);

    const points: Point[] = [];
    for (let s = 0; s <= segments; s++) {
      const u = s / segments;
      const x = -marginX + u * spanX;
      const centered = u - 0.5;
      const tiltOffset = centered * height * layerTilt;
      const primaryWave = Math.sin(u * Math.PI * waveFreq + phase) * waveAmp;
      const secondaryWave =
        Math.cos(u * Math.PI * (waveFreq * 1.85) + phase * 0.65) * (waveAmp * 0.28);
      const y = baseY + tiltOffset + primaryWave + secondaryWave;
      points.push({ x, y });
    }

    const crestPath = buildSmoothCurvePath(points);
    const lastPt = points[points.length - 1];
    const firstPt = points[0];
    const closedFoldPath = `${crestPath} L ${fmt(lastPt.x)} ${fmt(height * 1.32)} L ${fmt(firstPt.x)} ${fmt(height * 1.32)} Z`;

    const crestColor = crestColors[i % crestColors.length];
    const midColor = midColors[i % midColors.length];
    const troughColor = troughColors[i % troughColors.length];

    // Directional satin body gradient angled slightly perpendicular to the fold
    const gradX1 = sweepSign < 0 ? '36%' : '64%';
    const gradX2 = sweepSign < 0 ? '58%' : '42%';
    defs.push(`
    <linearGradient id="sw-fold-grad-${i}" x1="${gradX1}" y1="0%" x2="${gradX2}" y2="100%">
      <stop offset="0%" stop-color="${crestColor}" stop-opacity="${fmt(0.92 - t * 0.1)}" />
      <stop offset="16%" stop-color="${midColor}" stop-opacity="0.96" />
      <stop offset="48%" stop-color="${troughColor}" stop-opacity="0.99" />
      <stop offset="100%" stop-color="${palette.ridges[5]}" stop-opacity="1" />
    </linearGradient>`);

    // Horizontal luminous sheen gradient along the silk ridge crest
    const sheenCenter = randomRange(rng, 28, 72);
    defs.push(`
    <linearGradient id="sw-sheen-grad-${i}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${palette.skyHorizon}" stop-opacity="0.08" />
      <stop offset="${fmt(Math.max(12, sheenCenter - 24))}%" stop-color="${crestColor}" stop-opacity="0.72" />
      <stop offset="${fmt(sheenCenter)}%" stop-color="${palette.accentLight}" stop-opacity="0.95" />
      <stop offset="${fmt(Math.min(88, sheenCenter + 26))}%" stop-color="${palette.celestial}" stop-opacity="0.62" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0.06" />
    </linearGradient>`);

    const shadowStrokeWidth = minDim * (0.045 + softness * 0.035);
    const glowStrokeWidth = minDim * (0.022 + softness * 0.026);
    const highlightStrokeWidth = minDim * (0.004 + softness * 0.005);

    foldMarkup.push(`
    <g class="rc-silk-fold-${i}">
      <!-- Deep shadow trough behind fold crest -->
      <path d="${crestPath}" fill="none" stroke="${palette.ridges[5]}" stroke-width="${fmt(shadowStrokeWidth)}" stroke-linecap="round" opacity="0.78" transform="translate(0, ${fmt(-minDim * 0.014)})" filter="url(#sw-shadow-blur)" />
      <!-- Velvet satin fold body -->
      <path d="${closedFoldPath}" fill="url(#sw-fold-grad-${i})" />
      <!-- Broad luminous silk glow ribbon -->
      <path d="${crestPath}" fill="none" stroke="url(#sw-sheen-grad-${i})" stroke-width="${fmt(glowStrokeWidth)}" stroke-linecap="round" opacity="${fmt(0.46 + (1 - t) * 0.16)}" transform="translate(0, ${fmt(minDim * 0.006)})" filter="url(#sw-glow-blur)" />
      <!-- Crisp satin crest highlight -->
      <path d="${crestPath}" fill="none" stroke="url(#sw-sheen-grad-${i})" stroke-width="${fmt(highlightStrokeWidth)}" stroke-linecap="round" opacity="${fmt(0.62 - t * 0.08)}" filter="url(#sw-highlight-blur)" />
    </g>`);
  }

  // Ultra-subtle dithering grain to prevent 8-bit gradient banding
  const grainOpacity = Math.max(0, Math.min(1, config.grainIntensity)) * 0.075;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="sw-bg-grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.skyTop}" />
      <stop offset="48%" stop-color="${palette.skyMid}" />
      <stop offset="100%" stop-color="${palette.ridges[5]}" />
    </linearGradient>

    <radialGradient id="sw-ambient-1" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.skyHorizon}" stop-opacity="0.52" />
      <stop offset="45%" stop-color="${palette.celestialGlow}" stop-opacity="0.22" />
      <stop offset="100%" stop-color="${palette.skyTop}" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="sw-ambient-2" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="0.34" />
      <stop offset="52%" stop-color="${palette.ridges[0]}" stop-opacity="0.14" />
      <stop offset="100%" stop-color="${palette.ridges[5]}" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="sw-vignette" cx="50%" cy="50%" r="74%">
      <stop offset="52%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.42" />
    </radialGradient>

    <filter id="sw-ambient-blur" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="${fmt(ambientBlur)}" />
    </filter>

    <filter id="sw-glow-blur" x="-25%" y="-40%" width="150%" height="180%">
      <feGaussianBlur stdDeviation="${fmt(glowBlur)}" />
    </filter>

    <filter id="sw-highlight-blur" x="-20%" y="-30%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="${fmt(highlightBlur)}" />
    </filter>

    <filter id="sw-shadow-blur" x="-25%" y="-40%" width="150%" height="180%">
      <feGaussianBlur stdDeviation="${fmt(shadowBlur)}" />
    </filter>

    ${defs.join('\n')}

    ${
      grainOpacity > 0.003
        ? `<filter id="sw-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
  </defs>

  <!-- Deep Velvet Canvas -->
  <rect width="${width}" height="${height}" fill="url(#sw-bg-grad)" />

  <!-- Soft Ambient Color Blooms -->
  <g filter="url(#sw-ambient-blur)" opacity="0.85">
    <ellipse cx="${fmt(bloom1X)}" cy="${fmt(bloom1Y)}" rx="${fmt(width * 0.48)}" ry="${fmt(height * 0.36)}" fill="url(#sw-ambient-1)" />
    <ellipse cx="${fmt(bloom2X)}" cy="${fmt(bloom2Y)}" rx="${fmt(width * 0.44)}" ry="${fmt(height * 0.32)}" fill="url(#sw-ambient-2)" />
  </g>

  <!-- Sweeping Satin Wave Folds -->
  <g class="rc-silk-waves">
    ${foldMarkup.join('\n')}
  </g>

  <!-- Soft Edge Vignette -->
  <rect width="${width}" height="${height}" fill="url(#sw-vignette)" pointer-events="none" />

  <!-- Anti-Banding Dithering Grain -->
  ${
    grainOpacity > 0.003
      ? `<rect width="${width}" height="${height}" filter="url(#sw-grain)" opacity="${fmt(grainOpacity)}" style="mix-blend-mode: overlay" pointer-events="none" />`
      : ''
  }
</svg>`;
}

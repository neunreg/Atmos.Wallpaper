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
 * Generates a smooth closed-loop Catmull-Rom / cubic Bezier spline around
 * harmonically modulated radial control points to form a sculptural fluid blob.
 */
function buildClosedOrganicBlobPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotationRad: number,
  rng: () => number,
): string {
  const numPoints = 10;
  const p2 = randomRange(rng, 0, Math.PI * 2);
  const p3 = randomRange(rng, 0, Math.PI * 2);
  const p4 = randomRange(rng, 0, Math.PI * 2);
  const a2 = randomRange(rng, 0.08, 0.17);
  const a3 = randomRange(rng, 0.05, 0.13);
  const a4 = randomRange(rng, 0.02, 0.06);

  const cosR = Math.cos(rotationRad);
  const sinR = Math.sin(rotationRad);
  const pts: Point[] = [];

  for (let i = 0; i < numPoints; i++) {
    const theta = (i / numPoints) * Math.PI * 2;
    const mod =
      1 +
      a2 * Math.cos(2 * theta + p2) +
      a3 * Math.cos(3 * theta + p3) +
      a4 * Math.cos(4 * theta + p4);

    const lx = Math.cos(theta) * rx * mod;
    const ly = Math.sin(theta) * ry * mod;

    pts.push({
      x: cx + lx * cosR - ly * sinR,
      y: cy + lx * sinR + ly * cosR,
    });
  }

  const parts: string[] = [`M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`];
  for (let i = 0; i < numPoints; i++) {
    const p0 = pts[(i - 1 + numPoints) % numPoints];
    const p1 = pts[i];
    const p2Pt = pts[(i + 1) % numPoints];
    const p3Pt = pts[(i + 2) % numPoints];

    const cp1x = p1.x + (p2Pt.x - p0.x) / 6;
    const cp1y = p1.y + (p2Pt.y - p0.y) / 6;
    const cp2x = p2Pt.x - (p3Pt.x - p1.x) / 6;
    const cp2y = p2Pt.y - (p3Pt.y - p1.y) / 6;

    parts.push(
      `C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(cp2x)} ${fmt(cp2y)}, ${fmt(p2Pt.x)} ${fmt(p2Pt.y)}`,
    );
  }
  parts.push('Z');
  return parts.join(' ');
}

interface BlobPlacement {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rotation: number;
}

/**
 * Renders a minimalist OLED Liquid Obsidian / Dark Glass Blobs wallpaper
 * featuring matte dark organic forms with luminous frosted rim-lighting
 * and generous negative space for clean desktop icons.
 */
export function renderLiquidObsidianSvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  void nightFactor;
  void isNight;

  const rng = createRng(`${config.seed}::liquid-obsidian`);
  // Map ridgeCount (4..6) cleanly to 2..4 sculptural blobs
  const blobCount = Math.max(2, Math.min(4, Math.round(config.ridgeCount) - 2));
  const softness = Math.max(0, Math.min(1, config.softness));
  const minDim = Math.min(width, height);

  // Coherent studio key-light direction across all sculpted forms
  const lightAngle = randomRange(rng, -Math.PI * 0.85, -Math.PI * 0.15);
  const lightDirX = Math.cos(lightAngle);
  const lightDirY = Math.sin(lightAngle);

  // Gradient endpoints aligned with key light
  const lx1 = 50 + lightDirX * 48;
  const ly1 = 50 + lightDirY * 48;
  const lx2 = 50 - lightDirX * 48;
  const ly2 = 50 - lightDirY * 48;

  // Blur scales proportional to viewport
  const outerAuraBlur = minDim * (0.025 + softness * 0.05);
  const rimSoftBlur = minDim * (0.01 + softness * 0.03);
  const rimCrispBlur = minDim * (0.002 + softness * 0.007);
  const coreShadowBlur = minDim * (0.018 + softness * 0.032);

  // Asymmetric sculptural anchor presets with generous negative space
  const flipX = rng() > 0.5 ? 1 : -1;
  const anchorX = (u: number) => width * (flipX > 0 ? u : 1 - u);

  const placements: BlobPlacement[] = [
    // Primary hero obsidian sculpture
    {
      cx: anchorX(randomRange(rng, 0.58, 0.7)),
      cy: height * randomRange(rng, 0.44, 0.58),
      rx: minDim * randomRange(rng, 0.3, 0.38),
      ry: minDim * randomRange(rng, 0.22, 0.29),
      rotation: randomRange(rng, -0.55, 0.55),
    },
    // Secondary balancing form across the diagonal
    {
      cx: anchorX(randomRange(rng, 0.22, 0.34)),
      cy: height * randomRange(rng, 0.26, 0.4),
      rx: minDim * randomRange(rng, 0.18, 0.25),
      ry: minDim * randomRange(rng, 0.14, 0.2),
      rotation: randomRange(rng, -0.7, 0.7),
    },
    // Third subtle lower-edge sculptural accent
    {
      cx: anchorX(randomRange(rng, 0.28, 0.42)),
      cy: height * randomRange(rng, 0.72, 0.84),
      rx: minDim * randomRange(rng, 0.13, 0.18),
      ry: minDim * randomRange(rng, 0.1, 0.14),
      rotation: randomRange(rng, -0.8, 0.8),
    },
    // Fourth small satellite glass droplet
    {
      cx: anchorX(randomRange(rng, 0.76, 0.88)),
      cy: height * randomRange(rng, 0.16, 0.28),
      rx: minDim * randomRange(rng, 0.09, 0.13),
      ry: minDim * randomRange(rng, 0.075, 0.11),
      rotation: randomRange(rng, -0.9, 0.9),
    },
  ].slice(0, blobCount);

  const defs: string[] = [];
  const blobLayers: string[] = [];

  // Render smallest/farthest first so the hero sculpture sits cleanly in front
  for (let idx = placements.length - 1; idx >= 0; idx--) {
    const p = placements[idx];
    const pathD = buildClosedOrganicBlobPath(p.cx, p.cy, p.rx, p.ry, p.rotation, rng);
    const id = `lo-blob-${idx}`;
    const clipId = `lo-clip-${idx}`;

    // Offset for inner dark core so the lit side exposes a crescent of frosted rim light
    const coreShiftX = -lightDirX * (minDim * (0.012 + softness * 0.014));
    const coreShiftY = -lightDirY * (minDim * (0.012 + softness * 0.014));
    const rimStrokeBroad = minDim * (0.028 + softness * 0.024);
    const rimStrokeCrisp = minDim * (0.0055 + softness * 0.0045);
    const counterStroke = minDim * (0.01 + softness * 0.01);

    defs.push(`
    <path id="${id}" d="${pathD}" />
    <clipPath id="${clipId}">
      <use href="#${id}" />
    </clipPath>

    <!-- Matte dark obsidian interior gradient -->
    <linearGradient id="lo-body-${idx}" x1="${fmt(lx1)}%" y1="${fmt(ly1)}%" x2="${fmt(lx2)}%" y2="${fmt(ly2)}%">
      <stop offset="0%" stop-color="${palette.ridges[4]}" />
      <stop offset="28%" stop-color="${palette.ridges[5]}" />
      <stop offset="72%" stop-color="#05070a" />
      <stop offset="100%" stop-color="#020305" />
    </linearGradient>

    <!-- Directional frosted silver/accent rim light -->
    <linearGradient id="lo-rim-${idx}" x1="${fmt(lx1)}%" y1="${fmt(ly1)}%" x2="${fmt(lx2)}%" y2="${fmt(ly2)}%">
      <stop offset="0%" stop-color="${palette.accentLight}" stop-opacity="0.98" />
      <stop offset="28%" stop-color="${palette.celestial}" stop-opacity="0.72" />
      <stop offset="56%" stop-color="${palette.celestialGlow}" stop-opacity="0.16" />
      <stop offset="84%" stop-color="${palette.ridges[3]}" stop-opacity="0.04" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0.28" />
    </linearGradient>

    <!-- Subtle opposite-side ambient bounce rim -->
    <linearGradient id="lo-counter-${idx}" x1="${fmt(lx2)}%" y1="${fmt(ly2)}%" x2="${fmt(lx1)}%" y2="${fmt(ly1)}%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="0.42" />
      <stop offset="32%" stop-color="${palette.celestialGlow}" stop-opacity="0.14" />
      <stop offset="70%" stop-color="${palette.celestialGlow}" stop-opacity="0" />
    </linearGradient>`);

    blobLayers.push(`
    <g class="rc-obsidian-blob-${idx}">
      <!-- Faint outer atmospheric edge separation -->
      <use href="#${id}" fill="none" stroke="url(#lo-rim-${idx})" stroke-width="${fmt(minDim * 0.014)}" opacity="0.22" filter="url(#lo-outer-aura)" />

      <!-- Matte obsidian base silhouette -->
      <use href="#${id}" fill="url(#lo-body-${idx})" />

      <!-- Clipped internal frosted rim lighting -->
      <g clip-path="url(#${clipId})">
        <!-- Broad frosted inner rim glow -->
        <use href="#${id}" fill="none" stroke="url(#lo-rim-${idx})" stroke-width="${fmt(rimStrokeBroad)}" opacity="0.78" filter="url(#lo-rim-soft)" />

        <!-- Offset matte dark core to carve 3D glass thickness -->
        <use href="#${id}" fill="#040609" opacity="0.86" transform="translate(${fmt(coreShiftX)}, ${fmt(coreShiftY)})" filter="url(#lo-core-shadow)" />

        <!-- Subtle cool bounce light on opposite edge -->
        <use href="#${id}" fill="none" stroke="url(#lo-counter-${idx})" stroke-width="${fmt(counterStroke)}" opacity="0.55" filter="url(#lo-rim-soft)" />

        <!-- Razor-crisp specular rim catchlight -->
        <use href="#${id}" fill="none" stroke="url(#lo-rim-${idx})" stroke-width="${fmt(rimStrokeCrisp)}" opacity="0.92" filter="url(#lo-rim-crisp)" />
      </g>
    </g>`);
  }

  const grainOpacity = Math.max(0, Math.min(1, config.grainIntensity)) * 0.065;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="lo-bg-grad" cx="${fmt(50 + lightDirX * 22)}%" cy="${fmt(50 + lightDirY * 22)}%" r="85%">
      <stop offset="0%" stop-color="${palette.skyMid}" stop-opacity="0.45" />
      <stop offset="48%" stop-color="${palette.skyTop}" />
      <stop offset="100%" stop-color="${palette.ridges[5]}" />
    </radialGradient>

    <radialGradient id="lo-vignette" cx="50%" cy="50%" r="72%">
      <stop offset="55%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.52" />
    </radialGradient>

    <filter id="lo-outer-aura" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="${fmt(outerAuraBlur)}" />
    </filter>

    <filter id="lo-rim-soft" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="${fmt(rimSoftBlur)}" />
    </filter>

    <filter id="lo-rim-crisp" x="-15%" y="-15%" width="130%" height="130%">
      <feGaussianBlur stdDeviation="${fmt(rimCrispBlur)}" />
    </filter>

    <filter id="lo-core-shadow" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="${fmt(coreShadowBlur)}" />
    </filter>

    ${defs.join('\n')}

    ${
      grainOpacity > 0.003
        ? `<filter id="lo-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
  </defs>

  <!-- OLED Pitch-Black Studio Canvas -->
  <rect width="${width}" height="${height}" fill="#040609" />
  <rect width="${width}" height="${height}" fill="url(#lo-bg-grad)" opacity="0.88" />

  <!-- Sculpted Liquid Obsidian Forms -->
  <g class="rc-liquid-obsidian">
    ${blobLayers.join('\n')}
  </g>

  <!-- Subtle Edge Vignette -->
  <rect width="${width}" height="${height}" fill="url(#lo-vignette)" pointer-events="none" />

  <!-- Anti-Banding Dithering Grain -->
  ${
    grainOpacity > 0.003
      ? `<rect width="${width}" height="${height}" filter="url(#lo-grain)" opacity="${fmt(grainOpacity)}" style="mix-blend-mode: overlay" pointer-events="none" />`
      : ''
  }
</svg>`;
}

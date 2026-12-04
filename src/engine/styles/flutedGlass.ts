import type { ColorPalette, SceneConfig } from '../../types/scene';
import { createRng, randomRange } from '../prng';

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

/**
 * Renders an Architectural Fluted / Ribbed Glass Prism wallpaper:
 * - Lower clean matte studio zone (y = 0.55*h..h) with bold angled geometric
 *   prism planes and floating tilted accent diamonds/squares.
 * - Upper fluted glass pane (y = 0..0.55*h) where the same geometry continues
 *   upward behind vertical ribbed glass reeds with optical refraction shifts,
 *   frosted blur, and repeating cylindrical specular/shadow highlights.
 */
export function renderFlutedGlassSvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  void nightFactor;
  void isNight;

  const rng = createRng(`${config.seed}::fluted-glass`);
  const fluteCount = Math.max(8, Math.min(32, Math.round(config.fluteCount)));
  const softness = Math.max(0, Math.min(1, config.softness));
  const minDim = Math.min(width, height);

  const splitY = height * 0.55;
  const fluteWidth = width / fluteCount;

  // Anisotropic frost blur: stronger horizontally to emulate cylindrical vertical glass lenses
  const frostBlurX = minDim * (0.007 + softness * 0.022);
  const frostBlurY = minDim * (0.002 + softness * 0.008);

  // Seeded composition flip and prism geometry
  const mirror = rng() > 0.5 ? 1 : -1;
  const px = (u: number) => width * (mirror > 0 ? u : 1 - u);

  // Primary bold angled prism plane 1 (celestial / vermilion)
  const p1TopL = px(randomRange(rng, 0.14, 0.3));
  const p1TopR = px(randomRange(rng, 0.42, 0.58));
  const p1BotR = px(randomRange(rng, 0.52, 0.68));
  const p1BotL = px(randomRange(rng, 0.24, 0.4));

  // Primary bold angled prism plane 2 (celestialGlow / cobalt)
  const p2TopL = px(randomRange(rng, 0.48, 0.62));
  const p2TopR = px(randomRange(rng, 0.78, 0.94));
  const p2BotR = px(randomRange(rng, 0.66, 0.82));
  const p2BotL = px(randomRange(rng, 0.38, 0.54));

  // Secondary deep architectural wedge (ridges[1] / ridges[2])
  const p3TopL = px(randomRange(rng, 0.68, 0.8));
  const p3TopR = px(randomRange(rng, 0.88, 1.04));
  const p3BotR = px(randomRange(rng, 0.82, 0.98));
  const p3BotL = px(randomRange(rng, 0.58, 0.74));

  // Subtle architectural triangle / diagonal beam crossing the composition
  const beamX1 = px(randomRange(rng, 0.06, 0.2));
  const beamX2 = px(randomRange(rng, 0.24, 0.36));
  const beamBotX = px(randomRange(rng, 0.14, 0.28));

  const geometryMarkup = `
    <!-- Bold Angled Prism Plane A -->
    <polygon points="${fmt(p1TopL)},${fmt(-height * 0.08)} ${fmt(p1TopR)},${fmt(-height * 0.08)} ${fmt(p1BotR)},${fmt(height * 1.08)} ${fmt(p1BotL)},${fmt(height * 1.08)}" fill="url(#fg-prism-a)" />
    <!-- Bold Angled Prism Plane B -->
    <polygon points="${fmt(p2TopL)},${fmt(-height * 0.08)} ${fmt(p2TopR)},${fmt(-height * 0.08)} ${fmt(p2BotR)},${fmt(height * 1.08)} ${fmt(p2BotL)},${fmt(height * 1.08)}" fill="url(#fg-prism-b)" opacity="0.94" />
    <!-- Secondary Deep Architectural Facet -->
    <polygon points="${fmt(p3TopL)},${fmt(-height * 0.08)} ${fmt(p3TopR)},${fmt(-height * 0.08)} ${fmt(p3BotR)},${fmt(height * 1.08)} ${fmt(p3BotL)},${fmt(height * 1.08)}" fill="url(#fg-prism-c)" opacity="0.88" />
    <!-- Crisp Geometric Accent Wedge -->
    <polygon points="${fmt(beamX1)},${fmt(-height * 0.05)} ${fmt(beamX2)},${fmt(-height * 0.05)} ${fmt(beamBotX)},${fmt(height * 0.92)}" fill="${palette.accentLight}" opacity="0.42" />
  `;

  // 4 to 7 tiny tilted geometric accent squares/diamonds scattered tastefully for depth
  const accentCount = Math.floor(randomRange(rng, 4, 8));
  const accentColors = [
    palette.celestial,
    palette.celestialGlow,
    palette.ridges[0],
    palette.ridges[1],
    palette.accentLight,
  ];
  const accentsMarkup: string[] = [];

  for (let i = 0; i < accentCount; i++) {
    const size = minDim * randomRange(rng, 0.011, 0.026);
    const ax = width * randomRange(rng, 0.1, 0.9);
    const ay = height * randomRange(rng, 0.61, 0.91);
    const angle = randomRange(rng, 12, 78);
    const fill = accentColors[i % accentColors.length];
    const opacity = randomRange(rng, 0.72, 0.96);
    accentsMarkup.push(
      `<rect x="${fmt(ax - size / 2)}" y="${fmt(ay - size / 2)}" width="${fmt(size)}" height="${fmt(size)}" rx="${fmt(size * 0.08)}" fill="${fill}" opacity="${fmt(opacity)}" transform="rotate(${fmt(angle)} ${fmt(ax)} ${fmt(ay)})" />`,
    );
  }

  // Build per-flute optical refraction strips + repeating glass reed specular cylinders
  const fluteClipDefs: string[] = [];
  const refractedStrips: string[] = [];
  const glassCylinderOverlays: string[] = [];

  for (let i = 0; i < fluteCount; i++) {
    const x = i * fluteWidth;
    const clipId = `fg-flute-clip-${i}`;
    // Slight overlap (+0.6px) eliminates sub-pixel hairline seams between reeds
    fluteClipDefs.push(
      `<clipPath id="${clipId}"><rect x="${fmt(x)}" y="0" width="${fmt(fluteWidth + 0.6)}" height="${fmt(splitY)}" /></clipPath>`,
    );

    // Optical refraction shift: alternating/wave cylindrical horizontal offset per reed
    const refractionShift =
      ((i % 2 === 0 ? 1 : -1) * 0.24 + Math.sin(i * 0.85) * 0.14) * fluteWidth;

    refractedStrips.push(
      `<g clip-path="url(#${clipId})"><use href="#fg-scene-geometry" transform="translate(${fmt(refractionShift)}, 0)" /></g>`,
    );

    glassCylinderOverlays.push(
      `<rect x="${fmt(x)}" y="0" width="${fmt(fluteWidth + 0.5)}" height="${fmt(splitY)}" fill="url(#fg-reed-cylinder)" />`,
    );
  }

  const grainOpacity = Math.max(0, Math.min(1, config.grainIntensity)) * 0.055;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <!-- Matte Architectural Studio Backdrop -->
    <linearGradient id="fg-studio-bg" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" />
      <stop offset="55%" stop-color="${palette.skyTop}" />
      <stop offset="100%" stop-color="${palette.skyMid}" />
    </linearGradient>

    <!-- Prism Plane Gradients -->
    <linearGradient id="fg-prism-a" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.celestial}" />
      <stop offset="100%" stop-color="${palette.ridges[0]}" />
    </linearGradient>

    <linearGradient id="fg-prism-b" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.celestialGlow}" />
      <stop offset="100%" stop-color="${palette.ridges[1]}" />
    </linearGradient>

    <linearGradient id="fg-prism-c" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.ridges[1]}" />
      <stop offset="100%" stop-color="${palette.ridges[2]}" />
    </linearGradient>

    <!-- Repeating Vertical Fluted Glass Cylinder Specular & Shadow Profile -->
    <linearGradient id="fg-reed-cylinder" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.24" />
      <stop offset="7%" stop-color="#ffffff" stop-opacity="0.48" />
      <stop offset="22%" stop-color="#ffffff" stop-opacity="0.14" />
      <stop offset="48%" stop-color="#ffffff" stop-opacity="0.02" />
      <stop offset="76%" stop-color="#000000" stop-opacity="0.09" />
      <stop offset="91%" stop-color="#ffffff" stop-opacity="0.26" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.28" />
    </linearGradient>

    <!-- Soft Vertical Glass Surface Reflection -->
    <linearGradient id="fg-glass-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.2" />
      <stop offset="45%" stop-color="#ffffff" stop-opacity="0.04" />
      <stop offset="92%" stop-color="#ffffff" stop-opacity="0.08" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.32" />
    </linearGradient>

    <!-- Crisp Cast Shadow Below Glass Pane Boundary -->
    <linearGradient id="fg-boundary-shadow" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.22" />
      <stop offset="35%" stop-color="#000000" stop-opacity="0.07" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0" />
    </linearGradient>

    <!-- Anisotropic Frosted Glass Blur -->
    <filter id="fg-frost-blur" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="${fmt(frostBlurX)} ${fmt(frostBlurY)}" />
    </filter>

    <!-- Shared Architectural Prism Geometry -->
    <g id="fg-scene-geometry">
      <rect width="${width}" height="${height}" fill="url(#fg-studio-bg)" />
      ${geometryMarkup}
    </g>

    <clipPath id="fg-lower-clip">
      <rect x="0" y="${fmt(splitY)}" width="${width}" height="${fmt(height - splitY)}" />
    </clipPath>

    <clipPath id="fg-upper-clip">
      <rect x="0" y="0" width="${width}" height="${fmt(splitY)}" />
    </clipPath>

    ${fluteClipDefs.join('\n    ')}

    ${
      grainOpacity > 0.003
        ? `<filter id="fg-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
  </defs>

  <!-- Lower Clean Architectural Zone -->
  <g class="rc-fluted-lower" clip-path="url(#fg-lower-clip)">
    <use href="#fg-scene-geometry" />
    <!-- Floating Tilted Geometric Accents -->
    <g class="rc-fluted-accents">
      ${accentsMarkup.join('\n      ')}
    </g>
    <!-- Subtle Cast Shadow from Upper Glass Edge -->
    <rect x="0" y="${fmt(splitY)}" width="${width}" height="${fmt(height * 0.028)}" fill="url(#fg-boundary-shadow)" />
  </g>

  <!-- Upper Fluted / Ribbed Glass Pane -->
  <g class="rc-fluted-upper" clip-path="url(#fg-upper-clip)">
    <!-- Refracted & Frosted Prism Geometry Behind Vertical Reeds -->
    <g filter="url(#fg-frost-blur)">
      ${refractedStrips.join('\n      ')}
    </g>
    <!-- Repeating Vertical Cylindrical Glass Ribs -->
    <g class="rc-fluted-ribs">
      ${glassCylinderOverlays.join('\n      ')}
    </g>
    <!-- Glass Surface Grazing Sheen -->
    <rect x="0" y="0" width="${width}" height="${fmt(splitY)}" fill="url(#fg-glass-sheen)" />
  </g>

  <!-- Crisp Horizontal Glass Shelf Edge -->
  <line x1="0" y1="${fmt(splitY - 1)}" x2="${width}" y2="${fmt(splitY - 1)}" stroke="#ffffff" stroke-width="${fmt(Math.max(1.2, minDim * 0.0014))}" opacity="0.68" />
  <line x1="0" y1="${fmt(splitY + 0.5)}" x2="${width}" y2="${fmt(splitY + 0.5)}" stroke="#000000" stroke-width="${fmt(Math.max(1, minDim * 0.001))}" opacity="0.22" />

  <!-- Ultra-Subtle Studio Film Grain -->
  ${
    grainOpacity > 0.003
      ? `<rect width="${width}" height="${height}" filter="url(#fg-grain)" opacity="${fmt(grainOpacity)}" style="mix-blend-mode: overlay" pointer-events="none" />`
      : ''
  }
</svg>`;
}

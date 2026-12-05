import type { ColorPalette, SceneConfig } from '../../types/scene';
import { createRng, hashSeed, randomRange } from '../prng';

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function isDarkWeather(weather: SceneConfig['weather']): boolean {
  return weather === 'storm' || weather === 'overcast' || weather === 'rain';
}

/**
 * Twinkling starfield across the upper sky, fading softly near the horizon haze.
 */
function buildStarsSvg(
  width: number,
  skyHeight: number,
  moonX: number,
  moonY: number,
  moonR: number,
  rng: () => number,
  nightFactor: number,
  weather: SceneConfig['weather'],
  unit: number,
): string {
  if (nightFactor <= 0.1 || weather === 'overcast' || weather === 'storm') return '';
  const visibility =
    nightFactor * (weather === 'mist' || weather === 'rain' || weather === 'snow' ? 0.38 : 1);
  if (visibility <= 0.06) return '';

  const starCount = Math.round(90 + (width / 1920) * 65);
  const stars: string[] = [];

  for (let i = 0; i < starCount; i++) {
    const x = rng() * width;
    const y = Math.pow(rng(), 1.25) * skyHeight * 0.92;

    // Keep stars softly faded inside the moon's immediate bright halo
    const dx = x - moonX;
    const dy = y - moonY;
    const dist = Math.hypot(dx, dy);
    if (dist < moonR * 1.12) continue;

    const haloFade = clamp((dist - moonR * 1.12) / (moonR * 0.9), 0.15, 1);
    const heightFade = clamp(1 - y / (skyHeight * 1.02), 0.1, 1);
    const op = visibility * haloFade * heightFade * randomRange(rng, 0.28, 0.92);
    const r = randomRange(rng, 0.55, 1.75) * unit;

    if (rng() > 0.92 && r > 1.05 * unit) {
      // Occasional subtle 4-point star glint
      const arm = r * 3.1;
      const core = r * 0.65;
      const d = `M ${fmt(x)} ${fmt(y - arm)} Q ${fmt(x)} ${fmt(y)} ${fmt(x + arm)} ${fmt(y)} Q ${fmt(x)} ${fmt(y)} ${fmt(x)} ${fmt(y + arm)} Q ${fmt(x)} ${fmt(y)} ${fmt(x - arm)} ${fmt(y)} Q ${fmt(x)} ${fmt(y)} ${fmt(x)} ${fmt(y - arm)} Z`;
      stars.push(
        `<path d="${d}" fill="#fffdf5" opacity="${fmt(op * 0.9)}" /><circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(core)}" fill="#ffffff" opacity="${fmt(op)}" />`,
      );
    } else {
      stars.push(
        `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="#fffaf0" opacity="${fmt(op)}" />`,
      );
    }
  }

  return `<g class="mc-stars">${stars.join('')}</g>`;
}

/**
 * Soft drifting atmospheric cloud bands catching subtle moonlight along their rims.
 */
function buildDriftingCloudsSvg(
  width: number,
  height: number,
  moonX: number,
  moonY: number,
  rng: () => number,
  palette: ColorPalette,
  weather: SceneConfig['weather'],
  nightFactor: number,
): string {
  const count =
    weather === 'overcast' || weather === 'storm'
      ? 8
      : weather === 'rain' || weather === 'snow'
        ? 6
        : 5;

  const baseOpacity =
    weather === 'overcast' || weather === 'storm'
      ? 0.42
      : weather === 'rain'
        ? 0.34
        : 0.24 * (1 - nightFactor * 0.22);

  const clouds: string[] = [];
  for (let i = 0; i < count; i++) {
    const bandStart = (i / count) * 0.9 - 0.04;
    const bandEnd = ((i + 1) / count) * 0.9 + 0.06;
    const cx = width * randomRange(rng, bandStart, bandEnd);
    const cy = height * randomRange(rng, 0.12, 0.48);
    const cw = width * randomRange(rng, 0.16, 0.34);
    const ch = height * randomRange(rng, 0.022, 0.048);

    const puffs: string[] = [];
    const rimPuffs: string[] = [];
    const lobeCount = Math.floor(randomRange(rng, 5, 8));
    const lightDirX = moonX >= cx ? 1 : -1;
    const lightDirY = moonY >= cy ? 1 : -1;

    for (let l = 0; l < lobeCount; l++) {
      const t = lobeCount === 1 ? 0.5 : l / (lobeCount - 1);
      const bell = Math.sin(t * Math.PI);
      const px = cx + (t - 0.5) * cw * 0.85 + randomRange(rng, -cw * 0.03, cw * 0.03);
      const py = cy - bell * ch * 0.35 + randomRange(rng, -ch * 0.12, ch * 0.15);
      const rx = ch * (1.2 + bell * 1.45) * randomRange(rng, 0.85, 1.18);
      const ry = ch * (0.36 + bell * 0.45) * randomRange(rng, 0.85, 1.12);

      puffs.push(`<ellipse cx="${fmt(px)}" cy="${fmt(py)}" rx="${fmt(rx)}" ry="${fmt(ry)}" />`);
      if (bell > 0.28) {
        rimPuffs.push(
          `<ellipse cx="${fmt(px + lightDirX * ch * 0.18)}" cy="${fmt(py + lightDirY * ch * 0.14)}" rx="${fmt(rx * 0.92)}" ry="${fmt(ry * 0.72)}" />`,
        );
      }
    }

    const op = clamp(baseOpacity * randomRange(rng, 0.75, 1.2), 0.08, 0.55);
    const bodyFill = isDarkWeather(weather) ? palette.skyMid : palette.mistColor;

    clouds.push(`
      <g class="mc-cloud" filter="url(#mc-cloud-blur)">
        <g fill="${palette.celestial}" opacity="${fmt(op * 0.48)}">
          ${rimPuffs.join('')}
        </g>
        <g fill="${bodyFill}" opacity="${fmt(op)}">
          ${puffs.join('')}
        </g>
      </g>
    `);
  }

  return `<g class="mc-clouds">${clouds.join('')}</g>`;
}

/**
 * Distant minimalist bird silhouettes gliding across the upper moonlit sky.
 */
function buildBirdsSvg(
  moonX: number,
  moonY: number,
  moonR: number,
  rng: () => number,
  color: string,
  nightFactor: number,
  weather: SceneConfig['weather'],
  unit: number,
): string {
  if (weather === 'storm' || weather === 'rain') return '';

  const flockCount = Math.floor(randomRange(rng, 5, 9));
  const flockCenterX = moonX + randomRange(rng, -moonR * 0.55, moonR * 0.55);
  const flockCenterY = moonY - moonR * randomRange(rng, 0.18, 0.62);
  const birds: string[] = [];

  for (let i = 0; i < flockCount; i++) {
    const bx = flockCenterX + randomRange(rng, -moonR * 0.68, moonR * 0.68);
    const by = flockCenterY + randomRange(rng, -moonR * 0.24, moonR * 0.24);
    const span = randomRange(rng, 6.5, 12.5) * unit;
    const lift = span * randomRange(rng, 0.26, 0.46);
    const tilt = randomRange(rng, -12, 12);
    const strokeW = Math.max(1.1, span * 0.13);
    const op = clamp(0.72 - nightFactor * 0.18, 0.45, 0.8);

    const d = `M ${fmt(-span)} ${fmt(lift * 0.35)} Q ${fmt(-span * 0.45)} ${fmt(-lift)} 0 0 Q ${fmt(span * 0.45)} ${fmt(-lift)} ${fmt(span)} ${fmt(lift * 0.35)}`;
    birds.push(
      `<path d="${d}" transform="translate(${fmt(bx)}, ${fmt(by)}) rotate(${fmt(tilt)})" fill="none" stroke="${color}" stroke-width="${fmt(strokeW)}" stroke-linecap="round" opacity="${fmt(op)}" />`,
    );
  }

  return `<g class="mc-birds">${birds.join('')}</g>`;
}

type BuildingArchetype =
  'setback' | 'twin-spire' | 'slanted' | 'water-tower' | 'crowned' | 'flat-mech';

interface BuildingSpec {
  x: number;
  w: number;
  topY: number;
  baseY: number;
  archetype: BuildingArchetype;
  isHero: boolean;
}

/**
 * Generates an architectural skyscraper silhouette + optional glowing window grid.
 */
function buildSkyscraper(
  b: BuildingSpec,
  layerIdx: number,
  layerCount: number,
  rng: () => number,
  palette: ColorPalette,
  config: SceneConfig,
  nightFactor: number,
  unit: number,
): { silhouette: string; lights: string; beacons: string } {
  const { x, w, topY, baseY, archetype } = b;
  const h = baseY - topY;
  const shapes: string[] = [];
  const beacons: string[] = [];

  // Main tower shaft & crown by architectural archetype
  let windowTopY = topY + Math.max(6 * unit, h * 0.04);
  const windowLeftX = x + Math.max(3 * unit, w * 0.11);
  const windowWidth = w - Math.max(6 * unit, w * 0.22);

  if (archetype === 'setback') {
    // Classic Art-Deco stepped setbacks + needle spire
    const tier1H = h * randomRange(rng, 0.11, 0.18);
    const tier2H = h * randomRange(rng, 0.08, 0.14);
    const tier1W = w * 0.72;
    const tier2W = w * 0.44;
    const tier1X = x + (w - tier1W) * 0.5;
    const tier2X = x + (w - tier2W) * 0.5;
    const spireH = h * randomRange(rng, 0.12, 0.22) * (0.7 + config.treeDensity * 0.5);

    shapes.push(
      `<rect x="${fmt(x)}" y="${fmt(topY + tier1H + tier2H)}" width="${fmt(w)}" height="${fmt(h - tier1H - tier2H + 4)}" />`,
    );
    shapes.push(
      `<rect x="${fmt(tier1X)}" y="${fmt(topY + tier2H)}" width="${fmt(tier1W)}" height="${fmt(tier1H + 2)}" />`,
    );
    shapes.push(
      `<rect x="${fmt(tier2X)}" y="${fmt(topY)}" width="${fmt(tier2W)}" height="${fmt(tier2H + 2)}" />`,
    );

    const cx = x + w * 0.5;
    const spireBaseW = Math.max(2.2 * unit, tier2W * 0.16);
    shapes.push(
      `<polygon points="${fmt(cx - spireBaseW * 0.5)},${fmt(topY + 1)} ${fmt(cx)},${fmt(topY - spireH)} ${fmt(cx + spireBaseW * 0.5)},${fmt(topY + 1)}" />`,
    );

    if (config.showCityLights && nightFactor > 0.25 && layerIdx >= layerCount - 2) {
      beacons.push(
        `<circle cx="${fmt(cx)}" cy="${fmt(topY - spireH)}" r="${fmt(1.6 * unit)}" fill="${palette.accentLight}" opacity="${fmt(clamp(nightFactor * 0.9, 0.2, 0.95))}" />`,
      );
    }

    windowTopY = topY + tier1H + tier2H + Math.max(5 * unit, h * 0.03);
  } else if (archetype === 'twin-spire') {
    // Broad modern tower with recessed crown + twin antenna masts
    const crownH = h * randomRange(rng, 0.05, 0.09);
    const crownW = w * 0.82;
    const crownX = x + (w - crownW) * 0.5;
    const spireH = h * randomRange(rng, 0.14, 0.26) * (0.75 + config.treeDensity * 0.45);
    const mastW = Math.max(1.5 * unit, w * 0.035);

    shapes.push(
      `<rect x="${fmt(x)}" y="${fmt(topY + crownH)}" width="${fmt(w)}" height="${fmt(h - crownH + 4)}" />`,
    );
    shapes.push(
      `<rect x="${fmt(crownX)}" y="${fmt(topY)}" width="${fmt(crownW)}" height="${fmt(crownH + 2)}" />`,
    );

    const leftMastX = crownX + crownW * 0.28;
    const rightMastX = crownX + crownW * 0.72;
    shapes.push(
      `<rect x="${fmt(leftMastX - mastW * 0.5)}" y="${fmt(topY - spireH)}" width="${fmt(mastW)}" height="${fmt(spireH + 2)}" />`,
    );
    shapes.push(
      `<rect x="${fmt(rightMastX - mastW * 0.5)}" y="${fmt(topY - spireH * 0.86)}" width="${fmt(mastW)}" height="${fmt(spireH * 0.86 + 2)}" />`,
    );

    if (config.showCityLights && nightFactor > 0.28 && layerIdx >= layerCount - 2) {
      beacons.push(
        `<circle cx="${fmt(leftMastX)}" cy="${fmt(topY - spireH)}" r="${fmt(1.45 * unit)}" fill="${palette.accentLight}" opacity="${fmt(nightFactor * 0.85)}" />`,
      );
    }

    windowTopY = topY + crownH + Math.max(5 * unit, h * 0.035);
  } else if (archetype === 'slanted') {
    // Modernist diagonal slanted roof crown
    const slantRight = rng() > 0.5;
    const slantDrop = Math.min(w * 0.72, h * randomRange(rng, 0.1, 0.2));
    const yLeft = slantRight ? topY : topY + slantDrop;
    const yRight = slantRight ? topY + slantDrop : topY;

    shapes.push(
      `<polygon points="${fmt(x)},${fmt(baseY + 4)} ${fmt(x)},${fmt(yLeft)} ${fmt(x + w)},${fmt(yRight)} ${fmt(x + w)},${fmt(baseY + 4)}" />`,
    );

    // Optional slender edge antenna on the high peak
    if (rng() < 0.45 + config.treeDensity * 0.3) {
      const antX = slantRight ? x + w * 0.12 : x + w * 0.88;
      const antH = h * randomRange(rng, 0.08, 0.16);
      const antW = Math.max(1.3 * unit, w * 0.025);
      shapes.push(
        `<rect x="${fmt(antX - antW * 0.5)}" y="${fmt(topY - antH)}" width="${fmt(antW)}" height="${fmt(antH + 4)}" />`,
      );
    }

    windowTopY = topY + slantDrop + Math.max(6 * unit, h * 0.035);
  } else if (archetype === 'water-tower') {
    // Classic metropolitan mid-rise with rooftop water tank on stilts + stair bulkhead
    shapes.push(`<rect x="${fmt(x)}" y="${fmt(topY)}" width="${fmt(w)}" height="${fmt(h + 4)}" />`);

    // Subtle cornice lip
    const corniceH = Math.max(2 * unit, h * 0.015);
    shapes.push(
      `<rect x="${fmt(x - 1.5 * unit)}" y="${fmt(topY)}" width="${fmt(w + 3 * unit)}" height="${fmt(corniceH)}" />`,
    );

    // Rooftop water tower on stilts
    const tankW = clamp(w * 0.24, 7 * unit, 18 * unit);
    const tankH = tankW * 1.15;
    const legH = tankW * 0.72;
    const tankX = x + w * randomRange(rng, 0.18, 0.34);
    const tankY = topY - legH - tankH;
    const legW = Math.max(1.2 * unit, tankW * 0.12);

    // Stilts
    shapes.push(
      `<rect x="${fmt(tankX + tankW * 0.12)}" y="${fmt(topY - legH)}" width="${fmt(legW)}" height="${fmt(legH + 2)}" />`,
    );
    shapes.push(
      `<rect x="${fmt(tankX + tankW * 0.88 - legW)}" y="${fmt(topY - legH)}" width="${fmt(legW)}" height="${fmt(legH + 2)}" />`,
    );
    shapes.push(
      `<rect x="${fmt(tankX + tankW * 0.5 - legW * 0.4)}" y="${fmt(topY - legH)}" width="${fmt(legW * 0.8)}" height="${fmt(legH + 2)}" />`,
    );
    // Tank drum + conical cap
    shapes.push(
      `<rect x="${fmt(tankX)}" y="${fmt(tankY)}" width="${fmt(tankW)}" height="${fmt(tankH + 1)}" />`,
    );
    shapes.push(
      `<polygon points="${fmt(tankX - 1 * unit)},${fmt(tankY + 0.5)} ${fmt(tankX + tankW * 0.5)},${fmt(tankY - tankW * 0.42)} ${fmt(tankX + tankW + 1 * unit)},${fmt(tankY + 0.5)}" />`,
    );

    // Small rooftop penthouse bulkhead on the other side
    const bulkW = w * randomRange(rng, 0.24, 0.34);
    const bulkH = Math.max(6 * unit, h * 0.045);
    shapes.push(
      `<rect x="${fmt(x + w * 0.6)}" y="${fmt(topY - bulkH)}" width="${fmt(bulkW)}" height="${fmt(bulkH + 2)}" />`,
    );

    windowTopY = topY + corniceH + Math.max(6 * unit, h * 0.04);
  } else if (archetype === 'crowned') {
    // Tall hero skyscraper with notched gothic/neo-deco crown + central mast
    const crownH = h * randomRange(rng, 0.08, 0.14);
    const notchW = w * 0.18;
    const peakW = w * 0.56;
    const peakX = x + (w - peakW) * 0.5;
    const spireH = h * randomRange(rng, 0.14, 0.25) * (0.75 + config.treeDensity * 0.45);

    shapes.push(
      `<rect x="${fmt(x)}" y="${fmt(topY + crownH)}" width="${fmt(w)}" height="${fmt(h - crownH + 4)}" />`,
    );
    // Flank fins
    shapes.push(
      `<rect x="${fmt(x + notchW * 0.3)}" y="${fmt(topY + crownH * 0.42)}" width="${fmt(notchW * 0.7)}" height="${fmt(crownH * 0.62)}" />`,
    );
    shapes.push(
      `<rect x="${fmt(x + w - notchW)}" y="${fmt(topY + crownH * 0.42)}" width="${fmt(notchW * 0.7)}" height="${fmt(crownH * 0.62)}" />`,
    );
    // Central tapering crown
    shapes.push(
      `<polygon points="${fmt(peakX)},${fmt(topY + crownH + 2)} ${fmt(peakX + peakW * 0.14)},${fmt(topY)} ${fmt(peakX + peakW * 0.86)},${fmt(topY)} ${fmt(peakX + peakW)},${fmt(topY + crownH + 2)}" />`,
    );
    // Needle spire
    const cx = x + w * 0.5;
    const sw = Math.max(1.8 * unit, w * 0.04);
    shapes.push(
      `<polygon points="${fmt(cx - sw * 0.5)},${fmt(topY + 1)} ${fmt(cx)},${fmt(topY - spireH)} ${fmt(cx + sw * 0.5)},${fmt(topY + 1)}" />`,
    );

    if (config.showCityLights && nightFactor > 0.22 && layerIdx >= layerCount - 2) {
      beacons.push(
        `<circle cx="${fmt(cx)}" cy="${fmt(topY - spireH)}" r="${fmt(1.7 * unit)}" fill="${palette.accentLight}" opacity="${fmt(clamp(nightFactor * 0.92, 0.25, 0.95))}" />`,
      );
    }

    windowTopY = topY + crownH + Math.max(6 * unit, h * 0.035);
  } else {
    // Clean modernist flat-roof tower with mechanical penthouse & small antenna
    shapes.push(`<rect x="${fmt(x)}" y="${fmt(topY)}" width="${fmt(w)}" height="${fmt(h + 4)}" />`);

    const mechW = w * randomRange(rng, 0.45, 0.7);
    const mechH = Math.max(4 * unit, h * randomRange(rng, 0.025, 0.055));
    const mechX = x + (w - mechW) * randomRange(rng, 0.2, 0.8);
    shapes.push(
      `<rect x="${fmt(mechX)}" y="${fmt(topY - mechH)}" width="${fmt(mechW)}" height="${fmt(mechH + 2)}" />`,
    );

    if (rng() < 0.38 + config.treeDensity * 0.35) {
      const antX = mechX + mechW * randomRange(rng, 0.2, 0.8);
      const antH = h * randomRange(rng, 0.07, 0.15);
      const antW = Math.max(1.2 * unit, w * 0.022);
      shapes.push(
        `<rect x="${fmt(antX - antW * 0.5)}" y="${fmt(topY - mechH - antH)}" width="${fmt(antW)}" height="${fmt(antH + 2)}" />`,
      );
    }

    windowTopY = topY + Math.max(6 * unit, h * 0.035);
  }

  // Crisp glowing rectangular window grids on mid & foreground buildings
  const lights: string[] = [];
  const depthRatio = layerCount <= 1 ? 1 : layerIdx / (layerCount - 1);
  const canHaveLights = config.showCityLights && layerIdx >= 1 && windowWidth > 8 * unit;

  if (canHaveLights) {
    // Brightness scales smoothly with nightFactor (subtle daytime glint -> luminous dusk/night)
    const layerAttenuation = 0.42 + depthRatio * 0.58;
    const baseLightOpacity = (0.14 + nightFactor * 0.78) * layerAttenuation;

    // Window dimensions scale subtly with depth layer for crisp perspective
    const depthScale = 0.62 + depthRatio * 0.44;
    const winW = clamp(3.4 * unit * depthScale, 1.5, 6.5);
    const winH = clamp(4.8 * unit * depthScale, 2.0, 8.5);
    const gapX = winW * randomRange(rng, 0.85, 1.35);
    const gapY = winH * randomRange(rng, 0.85, 1.4);

    const colStep = winW + gapX;
    const rowStep = winH + gapY;
    const cols = Math.max(1, Math.floor((windowWidth + gapX) / colStep));
    const usableH = baseY - windowTopY - Math.max(10 * unit, h * 0.06);
    const rows = usableH > winH ? Math.max(1, Math.floor(usableH / rowStep)) : 0;

    const actualGridW = cols * colStep - gapX;
    const startX = windowLeftX + (windowWidth - actualGridW) * 0.5;

    // Decide lighting pattern: office strip bands vs scattered residential apartments
    const isOfficePattern = rng() > 0.45;
    const litDensity = (0.16 + nightFactor * 0.24) * (0.75 + depthRatio * 0.35);

    // Cap maximum windows per building to keep SVG crisp and lightweight at 4K/ultrawide
    const maxRows = Math.min(rows, 26);
    const maxCols = Math.min(cols, 14);

    for (let r = 0; r < maxRows; r++) {
      const wy = windowTopY + r * rowStep;
      const floorActive = isOfficePattern ? rng() < litDensity * 1.45 : true;
      if (!floorActive) continue;

      const rowProb = isOfficePattern ? randomRange(rng, 0.45, 0.85) : litDensity;

      for (let c = 0; c < maxCols; c++) {
        if (rng() > rowProb) continue;

        const wx = startX + c * colStep;
        const warmTint = rng() > 0.28 ? palette.accentLight : palette.celestial;
        const winOp = clamp(baseLightOpacity * randomRange(rng, 0.52, 1.05), 0.06, 0.96);

        lights.push(
          `<rect x="${fmt(wx)}" y="${fmt(wy)}" width="${fmt(winW)}" height="${fmt(winH)}" rx="${fmt(0.45 * unit)}" fill="${warmTint}" opacity="${fmt(winOp)}" />`,
        );
      }
    }
  }

  return {
    silhouette: shapes.join(''),
    lights: lights.join(''),
    beacons: beacons.join(''),
  };
}

/**
 * Generates one complete skyline depth layer spanning the full viewport width.
 */
function buildSkylineLayer(
  width: number,
  height: number,
  layerIdx: number,
  layerCount: number,
  rng: () => number,
  palette: ColorPalette,
  config: SceneConfig,
  nightFactor: number,
  unit: number,
  isPortrait: boolean,
): { silhouettes: string; lights: string; beacons: string } {
  const depth = layerCount <= 1 ? 1 : layerIdx / (layerCount - 1); // 0 = farthest, 1 = foreground
  const density = clamp(config.treeDensity, 0.05, 1);

  // Skyline height envelope: back layers reach higher softly; foreground frames the flanks dramatically
  const maxLayerHeight = height * (isPortrait ? 0.38 - depth * 0.05 : 0.46 - depth * 0.07);
  const minLayerHeight = height * (isPortrait ? 0.14 - depth * 0.025 : 0.15 - depth * 0.03);

  // Building width scales with viewport & inverse density
  const baseBuildingW =
    (isPortrait ? width * 0.088 : Math.min(width * 0.048, 120 * unit)) *
    (0.75 + depth * 0.42) *
    (1.38 - density * 0.62);

  const silhouettes: string[] = [];
  const lights: string[] = [];
  const beacons: string[] = [];

  let cursorX = -baseBuildingW * 0.35;

  while (cursorX < width + baseBuildingW * 0.25) {
    const bw = baseBuildingW * randomRange(rng, 0.62, 1.48);
    const centerNorm = clamp((cursorX + bw * 0.5) / width, 0, 1);

    // Dramatic amphitheater framing around the centered giant moon:
    // Flanks rise tall (0.14..0.36 and 0.64..0.86), center dips softly so the moon shines majestically
    const distFromCenter = Math.abs(centerNorm - 0.5) * 2; // 0 at center, 1 at edges
    const flankBoost = Math.sin(clamp(distFromCenter * 1.18, 0, 1) * Math.PI); // peaks around 0.22 & 0.78
    const centerDip = 0.58 + 0.42 * clamp(distFromCenter / 0.46, 0, 1);

    // Occasional hero skyscraper on flanks (and rare slender spire near moon edge)
    const isHero =
      (flankBoost > 0.55 && rng() < 0.26 + density * 0.16) ||
      (depth > 0.35 && distFromCenter > 0.24 && distFromCenter < 0.42 && rng() < 0.18);

    const heightFactor = clamp(
      centerDip * (0.48 + flankBoost * 0.42) * randomRange(rng, 0.72, 1.18) + (isHero ? 0.28 : 0),
      0.22,
      1.26,
    );

    const bh = clamp(
      minLayerHeight + (maxLayerHeight - minLayerHeight) * heightFactor,
      height * 0.07,
      height * (isPortrait ? 0.48 : 0.58),
    );
    const topY = height - bh;

    // Pick diverse architectural archetype
    const roll = rng();
    let archetype: BuildingArchetype;
    if (isHero) {
      archetype = roll < 0.42 ? 'setback' : roll < 0.74 ? 'crowned' : 'twin-spire';
    } else if (roll < 0.2) {
      archetype = 'setback';
    } else if (roll < 0.34) {
      archetype = 'twin-spire';
    } else if (roll < 0.52) {
      archetype = 'slanted';
    } else if (roll < 0.68 && depth >= 0.45 && bw > 22 * unit) {
      archetype = 'water-tower';
    } else if (roll < 0.8) {
      archetype = 'crowned';
    } else {
      archetype = 'flat-mech';
    }

    const built = buildSkyscraper(
      {
        x: cursorX,
        w: bw,
        topY,
        baseY: height,
        archetype,
        isHero,
      },
      layerIdx,
      layerCount,
      rng,
      palette,
      config,
      nightFactor,
      unit,
    );

    silhouettes.push(built.silhouette);
    if (built.lights) lights.push(built.lights);
    if (built.beacons) beacons.push(built.beacons);

    // Advance cursor: tight overlap at high density, airy street gaps at low density
    const gapFactor =
      rng() < 0.24 * (1.15 - density)
        ? randomRange(rng, 0.08, 0.34)
        : randomRange(rng, -0.14, 0.06);
    cursorX += bw * (1 + gapFactor);
  }

  return {
    silhouettes: silhouettes.join(''),
    lights: lights.join(''),
    beacons: beacons.join(''),
  };
}

/**
 * Weather overlays: rain streaks, snowflakes, and storm lightning + gloom veil.
 */
function buildWeatherOverlaySvg(
  width: number,
  height: number,
  rng: () => number,
  weather: SceneConfig['weather'],
  palette: ColorPalette,
  unit: number,
): string {
  if (weather === 'clear' || weather === 'mist' || weather === 'overcast') return '';

  if (weather === 'rain' || weather === 'storm') {
    const streakCount = Math.round(
      (weather === 'storm' ? 190 : 120) * clamp(width / 1920, 0.75, 2.2),
    );
    const streaks: string[] = [];

    for (let i = 0; i < streakCount; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const len = randomRange(rng, 22, 54) * unit;
      const dx = -len * 0.22;
      const sw = randomRange(rng, 0.65, 1.35) * unit;
      const op = randomRange(rng, 0.1, weather === 'storm' ? 0.32 : 0.22);
      streaks.push(
        `<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(x + dx)}" y2="${fmt(y + len)}" stroke="${palette.mistColor}" stroke-width="${fmt(sw)}" stroke-linecap="round" opacity="${fmt(op)}" />`,
      );
    }

    let stormExtra = '';
    if (weather === 'storm') {
      // Subtle atmospheric storm darkening + distant forked lightning bolt
      const lx = width * randomRange(rng, 0.14, 0.86);
      const ly0 = 0;
      const pts: string[] = [`${fmt(lx)},${fmt(ly0)}`];
      let cx = lx;
      let cy = ly0;
      const steps = 6;
      const stepH = (height * 0.42) / steps;
      for (let s = 0; s < steps; s++) {
        cx += randomRange(rng, -36, 36) * unit;
        cy += stepH * randomRange(rng, 0.8, 1.2);
        pts.push(`${fmt(cx)},${fmt(cy)}`);
      }
      stormExtra = `
        <rect width="${width}" height="${height}" fill="${palette.skyTop}" opacity="0.2" pointer-events="none" />
        <polyline points="${pts.join(' ')}" fill="none" stroke="${palette.celestial}" stroke-width="${fmt(2.2 * unit)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.58" filter="url(#mc-light-glow)" />
        <polyline points="${pts.join(' ')}" fill="none" stroke="#ffffff" stroke-width="${fmt(1.0 * unit)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.82" />
      `;
    }

    return `<g class="mc-weather" pointer-events="none">${stormExtra}${streaks.join('')}</g>`;
  }

  if (weather === 'snow') {
    const flakeCount = Math.round(135 * clamp(width / 1920, 0.75, 2.2));
    const flakes: string[] = [];
    for (let i = 0; i < flakeCount; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const r = randomRange(rng, 1.0, 3.1) * unit;
      const op = randomRange(rng, 0.24, 0.72);
      flakes.push(
        `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="#ffffff" opacity="${fmt(op)}" />`,
      );
    }
    return `<g class="mc-weather" pointer-events="none">${flakes.join('')}</g>`;
  }

  return '';
}

/**
 * Renders the "Moonrise Skyline" (`midnight-city`) procedural SVG wallpaper.
 */
export function renderMidnightCitySvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  const rng = createRng(hashSeed(`${config.seed}:midnight-city`));
  const aspect = width / height;
  const isPortrait = aspect < 0.9;
  const minDim = Math.min(width, height);
  const unit = minDim / 1080;

  // Giant luminous full moon / sun disc centered horizontally behind the skyline
  const moonX = width * 0.5;
  const moonR = minDim * 0.27;
  const moonY = isPortrait ? height * 0.43 : height * 0.48;

  const celestialOpacity =
    config.weather === 'storm'
      ? 0.42
      : config.weather === 'overcast'
        ? 0.56
        : config.weather === 'rain'
          ? 0.72
          : 0.98;

  // Map config.ridgeCount (4..6) -> 3..5 city depth layers
  const layerCount = clamp(Math.round(config.ridgeCount) - 1, 3, 5);
  const effectiveMist = clamp(
    config.mistIntensity +
      (config.weather === 'mist' ? 0.36 : config.weather === 'rain' ? 0.12 : 0),
    0,
    1,
  );
  const grainOpacity = clamp(config.grainIntensity, 0, 1) * 0.075;

  // Pick evenly distributed ridge colors from farthest (index 0) to deep crisp foreground (index 5)
  const layerColors: string[] = [];
  for (let i = 0; i < layerCount; i++) {
    const t = layerCount === 1 ? 1 : i / (layerCount - 1);
    const idx = Math.round(t * (palette.ridges.length - 1));
    layerColors.push(palette.ridges[idx]);
  }

  // Subtle vertical gradient per skyline layer so bases fade gently into street mist
  const layerGradDefs = layerColors.map((col, idx) => {
    const depth = layerCount === 1 ? 1 : idx / (layerCount - 1);
    const baseCol = idx < layerCount - 1 ? palette.mistColor : col;
    const baseMixOpacity = idx < layerCount - 1 ? 0.18 * (1 - depth) : 0;
    return `
      <linearGradient id="mc-layer-grad-${idx}" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${col}" />
        <stop offset="78%" stop-color="${col}" />
        <stop offset="100%" stop-color="${baseMixOpacity > 0.02 ? baseCol : col}" stop-opacity="${fmt(1 - baseMixOpacity * 0.35)}" />
      </linearGradient>`;
  });

  // Generate subtle moon surface craters (visible only at night)
  const moonCraters: string[] = [];
  if (isNight) {
    const craterSpecs = [
      { dx: -0.32, dy: -0.22, r: 0.19, op: 0.07 },
      { dx: 0.24, dy: -0.34, r: 0.14, op: 0.06 },
      { dx: -0.1, dy: 0.18, r: 0.22, op: 0.055 },
      { dx: 0.36, dy: 0.14, r: 0.16, op: 0.065 },
      { dx: -0.46, dy: 0.22, r: 0.11, op: 0.05 },
      { dx: 0.08, dy: -0.06, r: 0.12, op: 0.045 },
    ];
    for (const c of craterSpecs) {
      moonCraters.push(
        `<circle cx="${fmt(moonX + c.dx * moonR)}" cy="${fmt(moonY + c.dy * moonR)}" r="${fmt(c.r * moonR)}" fill="${palette.skyMid}" opacity="${fmt(c.op * nightFactor)}" />`,
      );
    }
  }

  // Build skyline layers back-to-front with interleaved atmospheric mist bands
  const skylineGroups: string[] = [];
  for (let i = 0; i < layerCount; i++) {
    const depth = layerCount === 1 ? 1 : i / (layerCount - 1);
    const layer = buildSkylineLayer(
      width,
      height,
      i,
      layerCount,
      rng,
      palette,
      config,
      nightFactor,
      unit,
      isPortrait,
    );

    const layerOpacity = 0.84 + depth * 0.16;
    skylineGroups.push(`
      <g class="mc-skyline-layer-${i}">
        <g fill="url(#mc-layer-grad-${i})" opacity="${fmt(layerOpacity)}">
          ${layer.silhouettes}
        </g>
        ${layer.lights ? `<g class="mc-window-lights-${i}">${layer.lights}</g>` : ''}
        ${layer.beacons ? `<g class="mc-beacons-${i}" filter="url(#mc-light-glow)">${layer.beacons}</g>` : ''}
      </g>
    `);

    // Interleaved atmospheric mist band between depth layers
    if (effectiveMist > 0.04 && i < layerCount - 1) {
      const mistBandH = height * (0.16 + (1 - depth) * 0.1);
      const mistY = height - mistBandH * (0.95 + (1 - depth) * 0.38);
      const mistOp = clamp(effectiveMist * (0.34 - depth * 0.12), 0.03, 0.42);
      skylineGroups.push(
        `<rect x="0" y="${fmt(mistY)}" width="${width}" height="${fmt(mistBandH)}" fill="url(#mc-mist-band)" opacity="${fmt(mistOp)}" pointer-events="none" />`,
      );
    }
  }

  // Low foreground atmospheric haze along the bottom street level
  const groundMistSvg =
    effectiveMist > 0.08
      ? `<rect x="0" y="${fmt(height * 0.84)}" width="${width}" height="${fmt(height * 0.16)}" fill="url(#mc-ground-haze)" opacity="${fmt(effectiveMist * 0.36)}" pointer-events="none" />`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <!-- Sky vertical gradient -->
    <linearGradient id="mc-sky-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.skyTop}" />
      <stop offset="52%" stop-color="${palette.skyMid}" />
      <stop offset="100%" stop-color="${palette.skyHorizon}" />
    </linearGradient>

    <!-- Atmospheric horizon haze glow behind the skyline -->
    <linearGradient id="mc-horizon-haze" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.skyHorizon}" stop-opacity="0" />
      <stop offset="55%" stop-color="${palette.celestialGlow}" stop-opacity="0.28" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0.52" />
    </linearGradient>

    <!-- Giant full moon / sun disc gradient -->
    <linearGradient id="mc-moon-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.celestial}" />
      <stop offset="68%" stop-color="${isNight ? palette.celestial : palette.accentLight}" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" />
    </linearGradient>

    <!-- Soft outer radial halo around the giant celestial disc -->
    <radialGradient id="mc-moon-halo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="0.62" />
      <stop offset="38%" stop-color="${palette.celestialGlow}" stop-opacity="0.3" />
      <stop offset="72%" stop-color="${palette.celestialGlow}" stop-opacity="0.09" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0" />
    </radialGradient>

    <clipPath id="mc-moon-clip">
      <circle cx="${fmt(moonX)}" cy="${fmt(moonY)}" r="${fmt(moonR)}" />
    </clipPath>

    <!-- Interleaved skyline mist band gradient -->
    <linearGradient id="mc-mist-band" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" stop-opacity="0" />
      <stop offset="48%" stop-color="${palette.mistColor}" stop-opacity="0.72" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0" />
    </linearGradient>

    <linearGradient id="mc-ground-haze" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" stop-opacity="0" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0.68" />
    </linearGradient>

    <!-- Skyline depth layer gradients -->
    ${layerGradDefs.join('')}

    <!-- Soft cloud atmospheric blur -->
    <filter id="mc-cloud-blur" x="-16%" y="-24%" width="132%" height="148%">
      <feGaussianBlur stdDeviation="${fmt(4.2 * unit)}" />
    </filter>

    <!-- Subtle glow for aviation beacons & storm lightning -->
    <filter id="mc-light-glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="${fmt(2.2 * unit)}" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>

    <!-- Subtle cinematic vignette -->
    <radialGradient id="mc-vignette" cx="50%" cy="50%" r="74%">
      <stop offset="58%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.34" />
    </radialGradient>

    ${
      grainOpacity > 0.004
        ? `<filter id="mc-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.74" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
  </defs>

  <!-- Sky Backdrop -->
  <rect width="${width}" height="${height}" fill="url(#mc-sky-grad)" />

  <!-- Atmospheric Horizon Haze -->
  <rect x="0" y="${fmt(height * 0.34)}" width="${width}" height="${fmt(height * 0.66)}" fill="url(#mc-horizon-haze)" opacity="${fmt(0.55 + effectiveMist * 0.35)}" />

  <!-- Starfield -->
  ${config.showStars ? buildStarsSvg(width, height * 0.72, moonX, moonY, moonR, rng, nightFactor, config.weather, unit) : ''}

  <!-- Giant Luminous Full Moon / Sun Disc -->
  <g class="mc-celestial" opacity="${fmt(celestialOpacity)}">
    <circle cx="${fmt(moonX)}" cy="${fmt(moonY)}" r="${fmt(moonR * 2.35)}" fill="url(#mc-moon-halo)" />
    <circle cx="${fmt(moonX)}" cy="${fmt(moonY)}" r="${fmt(moonR)}" fill="url(#mc-moon-grad)" />
    ${moonCraters.length > 0 ? `<g clip-path="url(#mc-moon-clip)">${moonCraters.join('')}</g>` : ''}
  </g>

  <!-- Soft Drifting Clouds -->
  ${config.showClouds ? buildDriftingCloudsSvg(width, height, moonX, moonY, rng, palette, config.weather, nightFactor) : ''}

  <!-- Distant Silhouetted Birds -->
  ${config.showBirds ? buildBirdsSvg(moonX, moonY, moonR, rng, palette.ridges[palette.ridges.length - 2], nightFactor, config.weather, unit) : ''}

  <!-- Layered Procedural Metropolitan Skylines & Glowing Windows -->
  <g class="mc-skylines">
    ${skylineGroups.join('\n    ')}
  </g>

  <!-- Subtle Street-Level Mist -->
  ${groundMistSvg}

  <!-- Weather Overlay -->
  ${buildWeatherOverlaySvg(width, height, rng, config.weather, palette, unit)}

  <!-- Subtle Vignette -->
  <rect width="${width}" height="${height}" fill="url(#mc-vignette)" pointer-events="none" />

  <!-- Poster Film Grain -->
  ${
    grainOpacity > 0.004
      ? `<rect width="${width}" height="${height}" filter="url(#mc-grain)" opacity="${fmt(grainOpacity)}" style="mix-blend-mode: overlay" pointer-events="none" />`
      : ''
  }
</svg>`;
}

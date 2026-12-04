import type { ColorPalette, SceneConfig } from '../../types/scene';
import { createNoise1D, createRng, fbm1D, hashSeed, randomRange } from '../prng';

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function isDarkWeather(weather: SceneConfig['weather']): boolean {
  return weather === 'storm' || weather === 'overcast' || weather === 'rain';
}

interface RidgeLayerData {
  points: Array<{ x: number; y: number }>;
  color: string;
  depthRatio: number;
  sampleY: (x: number) => number;
}

/**
 * Picks a ridge color from the 6-stop palette for any layer index in [0..total-1].
 */
function pickRidgeColor(palette: ColorPalette, layerIndex: number, totalLayers: number): string {
  const maxIdx = palette.ridges.length - 1;
  if (totalLayers <= 1) return palette.ridges[maxIdx];
  const t = layerIndex / (totalLayers - 1);
  const idx = Math.round(t * maxIdx);
  return palette.ridges[clamp(idx, 0, maxIdx)];
}

/**
 * Builds an organic, slender Japanese cedar (sugi) / alpine pine silhouette path
 * with drooping irregular boughs, natural left/right asymmetry, and a grounded trunk.
 */
function buildCedarTreePath(
  cx: number,
  baseY: number,
  height: number,
  width: number,
  lean: number,
  tiers: number,
  rng: () => number,
): string {
  const topX = cx + lean;
  const topY = baseY - height;
  const crownHeight = height * 0.88;
  const spireDrop = height * randomRange(rng, 0.055, 0.085);
  const tierSpan = crownHeight - spireDrop;
  const tierStep = tierSpan / tiers;

  const spineX = (y: number): number => {
    const frac = clamp((baseY - y) / height, 0, 1);
    return cx + lean * frac;
  };

  interface Bough {
    ctrlX: number;
    ctrlY: number;
    tipX: number;
    tipY: number;
    notchX: number;
    notchY: number;
  }

  const buildSide = (dir: 1 | -1): Bough[] => {
    const segs: Bough[] = [];
    let prevX = topX;
    let prevY = topY;

    for (let i = 0; i < tiers; i++) {
      const u = (i + 1) / tiers;
      const baseProfile = 0.08 + Math.pow(u, 1.12) * 0.92;
      const skirtTuck = u > 0.84 ? 1 - ((u - 0.84) / 0.16) * 0.16 : 1;
      const isGap = i > 0 && i < tiers - 1 && rng() < 0.16;
      const lengthVar = isGap ? randomRange(rng, 0.62, 0.8) : randomRange(rng, 0.84, 1.18);
      const halfW = width * 0.5 * baseProfile * skirtTuck * lengthVar;

      const idealTipY = topY + spireDrop + (i + 1) * tierStep;
      const jitterY = randomRange(rng, -tierStep * 0.18, tierStep * 0.22);
      const tipY = clamp(idealTipY + jitterY, prevY + tierStep * 0.42, topY + crownHeight);
      const tipX = spineX(tipY) + dir * halfW;

      const ctrlX = prevX + (tipX - prevX) * randomRange(rng, 0.5, 0.66);
      const ctrlY = prevY + (tipY - prevY) * randomRange(rng, 0.16, 0.34);

      const insetRatio = randomRange(rng, 0.24, 0.4) * (1 - u * 0.14);
      const tuckLift = tierStep * randomRange(rng, 0.04, 0.18);
      const notchY = Math.max(prevY + tierStep * 0.25, tipY - tuckLift);
      const notchX = spineX(notchY) + dir * halfW * insetRatio;

      segs.push({ ctrlX, ctrlY, tipX, tipY, notchX, notchY });
      prevX = notchX;
      prevY = notchY;
    }

    return segs;
  };

  const rightBoughs = buildSide(1);
  const leftBoughs = buildSide(-1);
  const parts: string[] = [`M ${fmt(topX)} ${fmt(topY)}`];

  for (let i = 0; i < rightBoughs.length; i++) {
    const b = rightBoughs[i];
    parts.push(`Q ${fmt(b.ctrlX)} ${fmt(b.ctrlY)} ${fmt(b.tipX)} ${fmt(b.tipY)}`);
    if (i < rightBoughs.length - 1) {
      parts.push(`L ${fmt(b.notchX)} ${fmt(b.notchY)}`);
    }
  }

  const trunkHalfW = Math.max(0.9, width * 0.075);
  const trunkTopY = topY + height * 0.86;
  const trunkBottomY = baseY + height * 0.16;
  parts.push(`L ${fmt(spineX(trunkTopY) + trunkHalfW)} ${fmt(trunkTopY)}`);
  parts.push(`L ${fmt(cx + trunkHalfW * 1.15)} ${fmt(trunkBottomY)}`);
  parts.push(`L ${fmt(cx - trunkHalfW * 1.15)} ${fmt(trunkBottomY)}`);
  parts.push(`L ${fmt(spineX(trunkTopY) - trunkHalfW)} ${fmt(trunkTopY)}`);

  for (let i = leftBoughs.length - 1; i >= 0; i--) {
    const b = leftBoughs[i];
    parts.push(`L ${fmt(b.tipX)} ${fmt(b.tipY)}`);
    if (i > 0) {
      const prev = leftBoughs[i - 1];
      parts.push(`Q ${fmt(b.ctrlX)} ${fmt(b.ctrlY)} ${fmt(prev.notchX)} ${fmt(prev.notchY)}`);
    } else {
      parts.push(`Q ${fmt(b.ctrlX)} ${fmt(b.ctrlY)} ${fmt(topX)} ${fmt(topY)}`);
    }
  }

  parts.push('Z');
  return parts.join(' ');
}

/**
 * Generates a mountain ridge polyline with deterministic fBm terrain and custom shaping envelope.
 */
function buildRidgeLayer(
  width: number,
  height: number,
  segments: number,
  seed: number,
  color: string,
  depthRatio: number,
  shapeFn: (u: number, noiseVal: number) => number,
): RidgeLayerData {
  const noise = createNoise1D(seed);
  const points: Array<{ x: number; y: number }> = [];
  const freq = 2.4 + depthRatio * 1.8;
  const offset = (seed % 97) * 0.37;

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const x = u * width;
    const n = fbm1D(noise, offset + u * freq, 5, 2.08, 0.48);
    const y = clamp(shapeFn(u, n), height * 0.12, height * 1.04);
    points.push({ x, y });
  }

  const sampleY = (x: number): number => {
    const u = clamp(x / width, 0, 1);
    const scaled = u * segments;
    const i0 = Math.floor(scaled);
    const i1 = Math.min(segments, i0 + 1);
    const frac = scaled - i0;
    return lerp(points[i0].y, points[i1].y, frac);
  };

  return { points, color, depthRatio, sampleY };
}

/**
 * Converts ridge points into a closed mountain polygon SVG path.
 */
function ridgeToPath(
  points: Array<{ x: number; y: number }>,
  width: number,
  height: number,
): string {
  if (points.length === 0) return '';
  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];
  for (let i = 1; i < points.length; i++) {
    parts.push(`L ${fmt(points[i].x)} ${fmt(points[i].y)}`);
  }
  parts.push(`L ${fmt(width)} ${fmt(height + 12)} L 0 ${fmt(height + 12)} Z`);
  return parts.join(' ');
}

/**
 * Builds subtle sunlit alpine facet/snow highlights along the upper peaks of a distant ridge.
 */
function buildAlpineFacetHighlights(
  ridge: RidgeLayerData,
  lightFromRight: boolean,
  highlightColor: string,
  opacity: number,
  unit: number,
): string {
  const pts = ridge.points;
  const facets: string[] = [];

  for (let i = 3; i < pts.length - 3; i += 2) {
    const p = pts[i];
    const left = pts[i - 2];
    const right = pts[i + 2];

    // Detect local peak crest
    if (p.y < left.y - 4 * unit && p.y < right.y - 4 * unit) {
      const litSide = lightFromRight
        ? pts[Math.min(pts.length - 1, i + 5)]
        : pts[Math.max(0, i - 5)];
      const spineDrop = Math.max(24 * unit, Math.abs(litSide.y - p.y) * 1.45);
      const midX = lerp(p.x, litSide.x, 0.42);
      const midY = p.y + spineDrop * 0.72;
      const tailX = lerp(p.x, litSide.x, 0.85);
      const tailY = lerp(p.y, litSide.y, 0.85) + spineDrop * 0.12;

      facets.push(
        `<path d="M ${fmt(p.x)} ${fmt(p.y)} L ${fmt(tailX)} ${fmt(tailY)} L ${fmt(midX)} ${fmt(midY)} Z" fill="${highlightColor}" opacity="${fmt(opacity)}" />`,
      );
    }
  }

  return facets.length > 0 ? `<g class="ts-alpine-facets">${facets.join('')}</g>` : '';
}

/**
 * Builds a starfield for dusk/night skies.
 */
function buildStarsSvg(
  width: number,
  skyLimitY: number,
  rng: () => number,
  nightFactor: number,
  weather: SceneConfig['weather'],
  unit: number,
): string {
  if (nightFactor <= 0.12 || weather === 'overcast' || weather === 'storm') return '';
  const weatherAtten = weather === 'mist' || weather === 'rain' || weather === 'snow' ? 0.35 : 1;
  const visibility = nightFactor * weatherAtten;
  if (visibility <= 0.08) return '';

  const starCount = Math.round(70 + (width / 1920) * 65);
  const stars: string[] = [];

  for (let i = 0; i < starCount; i++) {
    const x = rng() * width;
    const y = Math.pow(rng(), 1.35) * skyLimitY;
    const r = randomRange(rng, 0.55, 1.75) * unit;
    const fadeByY = clamp(1 - y / (skyLimitY * 1.05), 0.08, 1);
    const op = visibility * fadeByY * randomRange(rng, 0.3, 0.92);

    stars.push(
      `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="#fffaf0" opacity="${fmt(op)}" />`,
    );

    if (r > 1.45 * unit && rng() < 0.25) {
      const arm = r * 3.1;
      stars.push(
        `<path d="M ${fmt(x - arm)} ${fmt(y)} L ${fmt(x + arm)} ${fmt(y)} M ${fmt(x)} ${fmt(y - arm)} L ${fmt(x)} ${fmt(y + arm)}" stroke="#fffaf0" stroke-width="${fmt(0.55 * unit)}" opacity="${fmt(op * 0.55)}" />`,
      );
    }
  }

  return `<g class="ts-stars">${stars.join('')}</g>`;
}

/**
 * Builds layered atmospheric clouds with sunlit crowns and soft shaded undersides.
 */
function buildCloudsSvg(
  width: number,
  skyLimitY: number,
  sunX: number,
  rng: () => number,
  palette: ColorPalette,
  weather: SceneConfig['weather'],
  nightFactor: number,
  unit: number,
): string {
  const count =
    weather === 'overcast' || weather === 'storm'
      ? 7
      : weather === 'rain' || weather === 'snow'
        ? 6
        : 4;

  const baseOpacity =
    weather === 'overcast' || weather === 'storm'
      ? 0.44
      : weather === 'rain'
        ? 0.36
        : 0.26 * (1 - nightFactor * 0.34);

  const clouds: string[] = [];

  for (let i = 0; i < count; i++) {
    const bandStart = (i / count) * 0.86 + 0.05;
    const bandEnd = ((i + 1) / count) * 0.86 + 0.07;
    const cx = width * randomRange(rng, bandStart, bandEnd);
    const cy = randomRange(rng, skyLimitY * 0.14, skyLimitY * 0.68);
    const cw = randomRange(rng, width * 0.14, width * 0.28);
    const ch = randomRange(rng, 32 * unit, 68 * unit);

    const lightDir = sunX >= cx ? 1 : -1;
    const crownDx = lightDir * ch * 0.12;
    const crownDy = -ch * 0.14;

    const lobes = Math.floor(randomRange(rng, 5, 8));
    const crownPuffs: string[] = [];
    const bodyPuffs: string[] = [];
    const shadowPuffs: string[] = [];

    for (let l = 0; l < lobes; l++) {
      const t = lobes === 1 ? 0.5 : l / (lobes - 1);
      const bell = Math.sin(t * Math.PI);
      const px = cx + (t - 0.5) * cw * 0.82 + randomRange(rng, -cw * 0.03, cw * 0.03);
      const puffR = ch * (0.42 + bell * 0.54) * randomRange(rng, 0.86, 1.15);
      const py = cy - bell * ch * 0.4 + randomRange(rng, -ch * 0.07, ch * 0.07);
      const rx = puffR * randomRange(rng, 1.25, 1.65);
      const ry = puffR * randomRange(rng, 0.7, 0.94);

      bodyPuffs.push(`<ellipse cx="${fmt(px)}" cy="${fmt(py)}" rx="${fmt(rx)}" ry="${fmt(ry)}" />`);
      if (bell > 0.28) {
        crownPuffs.push(
          `<ellipse cx="${fmt(px + crownDx)}" cy="${fmt(py + crownDy)}" rx="${fmt(rx * 1.02)}" ry="${fmt(ry * 0.96)}" />`,
        );
      }
      shadowPuffs.push(
        `<ellipse cx="${fmt(px)}" cy="${fmt(py + ry * 0.42)}" rx="${fmt(rx * 0.92)}" ry="${fmt(ry * 0.56)}" />`,
      );
    }

    const op = clamp(baseOpacity * randomRange(rng, 0.8, 1.14), 0.08, 0.58);
    const crownFill = isDarkWeather(weather) ? palette.skyHorizon : palette.celestial;
    const bodyFill = isDarkWeather(weather) ? palette.skyMid : palette.skyHorizon;
    const shadowFill = palette.ridges[0];

    clouds.push(`
      <g class="ts-cloud" filter="url(#ts-cloud-blur)">
        <g fill="${crownFill}" opacity="${fmt(op * 0.78)}">${crownPuffs.join('')}</g>
        <g fill="${bodyFill}" opacity="${fmt(op)}">${bodyPuffs.join('')}</g>
        <g fill="${shadowFill}" opacity="${fmt(op * 0.42)}">${shadowPuffs.join('')}</g>
      </g>`);
  }

  return `<g class="ts-clouds">${clouds.join('')}</g>`;
}

/**
 * Builds a graceful flock of soaring mountain birds.
 */
function buildBirdsSvg(
  centerX: number,
  centerY: number,
  spreadX: number,
  spreadY: number,
  count: number,
  rng: () => number,
  color: string,
  opacity: number,
  unit: number,
): string {
  const birds: string[] = [];

  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const bx = centerX + (t - 0.5) * spreadX + randomRange(rng, -spreadX * 0.08, spreadX * 0.08);
    const arc = Math.sin(t * Math.PI) * spreadY * 0.45;
    const by = centerY - arc + randomRange(rng, -spreadY * 0.28, spreadY * 0.28);
    const span = randomRange(rng, 9.5, 19.5) * unit * (0.78 + Math.sin(t * Math.PI) * 0.35);
    const lift = span * randomRange(rng, 0.24, 0.42);
    const dip = span * randomRange(rng, 0.05, 0.14);
    const tilt = randomRange(rng, -11, 11);
    const strokeW = Math.max(1.1 * unit, span * 0.11);
    const birdOp = clamp(opacity * randomRange(rng, 0.68, 1.0), 0.15, 0.95);

    birds.push(
      `<path d="M ${fmt(-span)} ${fmt(-lift * 0.4)} Q ${fmt(-span * 0.46)} ${fmt(-lift * 1.15)} 0 ${fmt(dip)} Q ${fmt(span * 0.46)} ${fmt(-lift * 1.15)} ${fmt(span)} ${fmt(-lift * 0.4)}" fill="none" stroke="${color}" stroke-width="${fmt(strokeW)}" stroke-linecap="round" stroke-linejoin="round" opacity="${fmt(birdOp)}" transform="translate(${fmt(bx)} ${fmt(by)}) rotate(${fmt(tilt)})" />`,
    );
  }

  return `<g class="ts-birds">${birds.join('')}</g>`;
}

/**
 * Builds an iconic, museum-grade Myojin-style Japanese Torii gate.
 * Supports solid silhouette (for summit shrine) or mist-dissolving vertical gradient (for valley monument).
 */
function buildToriiGateSvg(opts: {
  cx: number;
  baseY: number;
  height: number;
  fill: string;
  rimColor: string;
  rimOpacity: number;
  accentColor: string;
  nightFactor: number;
  showLantern?: boolean;
  unit: number;
}): string {
  const {
    cx,
    baseY,
    height,
    fill,
    rimColor,
    rimOpacity,
    accentColor,
    nightFactor,
    showLantern,
    unit,
  } = opts;

  const h = height;
  const topY = baseY - h;

  // Classic Myojin Torii proportions
  const pillarSpreadTop = h * 0.36;
  const pillarSpreadBottom = h * 0.41; // Subtle inward lean (korobi)
  const pillarWTop = h * 0.068;
  const pillarWBot = h * 0.082;

  const kasagiHalfW = h * 0.66;
  const kasagiY = topY + h * 0.075;
  const kasagiThickCenter = h * 0.052;
  const kasagiThickTip = h * 0.068;
  const kasagiUpturn = h * 0.072;

  const shimakiHalfW = h * 0.57;
  const shimakiTopY = kasagiY + kasagiThickCenter * 0.88;
  const shimakiThick = h * 0.036;
  const shimakiUpturn = h * 0.044;

  const nukiHalfW = h * 0.54;
  const nukiY = topY + h * 0.255;
  const nukiH = h * 0.046;

  // Gakuzuka (central framed name tablet)
  const gakuW = h * 0.076;
  const gakuTopY = shimakiTopY + shimakiThick * 0.7;
  const gakuBotY = nukiY + nukiH * 0.35;

  // Left & Right pillars (trapezoids with inward korobi lean)
  const lTopX = cx - pillarSpreadTop;
  const lBotX = cx - pillarSpreadBottom;
  const rTopX = cx + pillarSpreadTop;
  const rBotX = cx + pillarSpreadBottom;
  const pillarTopY = shimakiTopY + shimakiThick * 0.4;

  const leftPillar = `M ${fmt(lTopX - pillarWTop * 0.5)} ${fmt(pillarTopY)} L ${fmt(lTopX + pillarWTop * 0.5)} ${fmt(pillarTopY)} L ${fmt(lBotX + pillarWBot * 0.5)} ${fmt(baseY)} L ${fmt(lBotX - pillarWBot * 0.5)} ${fmt(baseY)} Z`;
  const rightPillar = `M ${fmt(rTopX - pillarWTop * 0.5)} ${fmt(pillarTopY)} L ${fmt(rTopX + pillarWTop * 0.5)} ${fmt(pillarTopY)} L ${fmt(rBotX + pillarWBot * 0.5)} ${fmt(baseY)} L ${fmt(rBotX - pillarWBot * 0.5)} ${fmt(baseY)} Z`;

  // Daiwa (top collar rings on pillars just below shimaki)
  const daiwaH = h * 0.026;
  const daiwaW = pillarWTop * 1.32;
  const daiwaY = pillarTopY + h * 0.008;

  // Kasagi (gracefully upturned sweeping top lintel)
  const kasagiPath = [
    `M ${fmt(cx - kasagiHalfW)} ${fmt(kasagiY - kasagiUpturn)}`,
    `C ${fmt(cx - kasagiHalfW * 0.62)} ${fmt(kasagiY + kasagiUpturn * 0.14)}, ${fmt(cx - kasagiHalfW * 0.28)} ${fmt(kasagiY)}, ${fmt(cx)} ${fmt(kasagiY)}`,
    `C ${fmt(cx + kasagiHalfW * 0.28)} ${fmt(kasagiY)}, ${fmt(cx + kasagiHalfW * 0.62)} ${fmt(kasagiY + kasagiUpturn * 0.14)}, ${fmt(cx + kasagiHalfW)} ${fmt(kasagiY - kasagiUpturn)}`,
    `L ${fmt(cx + kasagiHalfW * 0.94)} ${fmt(kasagiY - kasagiUpturn * 0.65 + kasagiThickTip)}`,
    `C ${fmt(cx + kasagiHalfW * 0.56)} ${fmt(kasagiY + kasagiThickCenter * 1.12)}, ${fmt(cx + kasagiHalfW * 0.25)} ${fmt(kasagiY + kasagiThickCenter)}, ${fmt(cx)} ${fmt(kasagiY + kasagiThickCenter)}`,
    `C ${fmt(cx - kasagiHalfW * 0.25)} ${fmt(kasagiY + kasagiThickCenter)}, ${fmt(cx - kasagiHalfW * 0.56)} ${fmt(kasagiY + kasagiThickCenter * 1.12)}, ${fmt(cx - kasagiHalfW * 0.94)} ${fmt(kasagiY - kasagiUpturn * 0.65 + kasagiThickTip)}`,
    'Z',
  ].join(' ');

  // Top rim highlight along kasagi crest
  const kasagiRim = [
    `M ${fmt(cx - kasagiHalfW)} ${fmt(kasagiY - kasagiUpturn)}`,
    `C ${fmt(cx - kasagiHalfW * 0.62)} ${fmt(kasagiY + kasagiUpturn * 0.14)}, ${fmt(cx - kasagiHalfW * 0.28)} ${fmt(kasagiY)}, ${fmt(cx)} ${fmt(kasagiY)}`,
    `C ${fmt(cx + kasagiHalfW * 0.28)} ${fmt(kasagiY)}, ${fmt(cx + kasagiHalfW * 0.62)} ${fmt(kasagiY + kasagiUpturn * 0.14)}, ${fmt(cx + kasagiHalfW)} ${fmt(kasagiY - kasagiUpturn)}`,
  ].join(' ');

  // Shimaki (secondary curved beam under kasagi)
  const shimakiPath = [
    `M ${fmt(cx - shimakiHalfW)} ${fmt(shimakiTopY - shimakiUpturn)}`,
    `Q ${fmt(cx)} ${fmt(shimakiTopY + shimakiUpturn * 0.28)} ${fmt(cx + shimakiHalfW)} ${fmt(shimakiTopY - shimakiUpturn)}`,
    `L ${fmt(cx + shimakiHalfW * 0.95)} ${fmt(shimakiTopY - shimakiUpturn * 0.7 + shimakiThick)}`,
    `Q ${fmt(cx)} ${fmt(shimakiTopY + shimakiThick + shimakiUpturn * 0.22)} ${fmt(cx - shimakiHalfW * 0.95)} ${fmt(shimakiTopY - shimakiUpturn * 0.7 + shimakiThick)}`,
    'Z',
  ].join(' ');

  // Nuki (horizontal tie beam with subtle tapered ends)
  const nukiPath = [
    `M ${fmt(cx - nukiHalfW)} ${fmt(nukiY + nukiH * 0.12)}`,
    `L ${fmt(cx + nukiHalfW)} ${fmt(nukiY + nukiH * 0.12)}`,
    `L ${fmt(cx + nukiHalfW * 0.97)} ${fmt(nukiY + nukiH)}`,
    `L ${fmt(cx - nukiHalfW * 0.97)} ${fmt(nukiY + nukiH)}`,
    'Z',
  ].join(' ');

  // Kusabi wedges flanking pillar/nuki intersections
  const wedgeW = pillarWTop * 1.48;
  const wedgeH = nukiH * 1.38;
  const nukiCenterFrac = clamp((nukiY - pillarTopY) / (baseY - pillarTopY), 0, 1);
  const lNukiX = lerp(lTopX, lBotX, nukiCenterFrac);
  const rNukiX = lerp(rTopX, rBotX, nukiCenterFrac);

  // Optional warm stone lantern (toro) beside summit Torii
  let lanternSvg = '';
  if (showLantern) {
    const lx = cx - pillarSpreadBottom * 1.75;
    const ly = baseY + h * 0.06;
    const lh = h * 0.26;
    const lw = lh * 0.42;
    const glowOp = clamp(0.18 + nightFactor * 0.72, 0.18, 0.9);
    lanternSvg = `
      <g class="ts-stone-lantern">
        <rect x="${fmt(lx - lw * 0.18)}" y="${fmt(ly - lh * 0.56)}" width="${fmt(lw * 0.36)}" height="${fmt(lh * 0.62)}" fill="${fill}" />
        <rect x="${fmt(lx - lw * 0.42)}" y="${fmt(ly - lh * 0.08)}" width="${fmt(lw * 0.84)}" height="${fmt(lh * 0.12)}" fill="${fill}" />
        <rect x="${fmt(lx - lw * 0.36)}" y="${fmt(ly - lh * 0.82)}" width="${fmt(lw * 0.72)}" height="${fmt(lh * 0.28)}" fill="${fill}" />
        <path d="M ${fmt(lx - lw * 0.62)} ${fmt(ly - lh * 0.82)} Q ${fmt(lx)} ${fmt(ly - lh * 1.15)} ${fmt(lx + lw * 0.62)} ${fmt(ly - lh * 0.82)} Z" fill="${fill}" />
        <circle cx="${fmt(lx)}" cy="${fmt(ly - lh * 0.68)}" r="${fmt(lw * 0.95)}" fill="${accentColor}" opacity="${fmt(glowOp * 0.28)}" filter="url(#ts-soft-glow)" />
        <rect x="${fmt(lx - lw * 0.16)}" y="${fmt(ly - lh * 0.76)}" width="${fmt(lw * 0.32)}" height="${fmt(lh * 0.16)}" rx="${fmt(0.6 * unit)}" fill="${accentColor}" opacity="${fmt(glowOp)}" />
      </g>`;
  }

  return `
    <g class="ts-torii-gate">
      <path d="${leftPillar}" fill="${fill}" />
      <path d="${rightPillar}" fill="${fill}" />
      <rect x="${fmt(lTopX - daiwaW * 0.5)}" y="${fmt(daiwaY)}" width="${fmt(daiwaW)}" height="${fmt(daiwaH)}" rx="${fmt(0.8 * unit)}" fill="${fill}" />
      <rect x="${fmt(rTopX - daiwaW * 0.5)}" y="${fmt(daiwaY)}" width="${fmt(daiwaW)}" height="${fmt(daiwaH)}" rx="${fmt(0.8 * unit)}" fill="${fill}" />
      <path d="${nukiPath}" fill="${fill}" />
      <rect x="${fmt(lNukiX - wedgeW * 0.5)}" y="${fmt(nukiY - (wedgeH - nukiH) * 0.45)}" width="${fmt(wedgeW)}" height="${fmt(wedgeH)}" rx="${fmt(0.6 * unit)}" fill="${fill}" />
      <rect x="${fmt(rNukiX - wedgeW * 0.5)}" y="${fmt(nukiY - (wedgeH - nukiH) * 0.45)}" width="${fmt(wedgeW)}" height="${fmt(wedgeH)}" rx="${fmt(0.6 * unit)}" fill="${fill}" />
      <rect x="${fmt(cx - gakuW * 0.5)}" y="${fmt(gakuTopY)}" width="${fmt(gakuW)}" height="${fmt(gakuBotY - gakuTopY)}" rx="${fmt(0.8 * unit)}" fill="${fill}" />
      <path d="${shimakiPath}" fill="${fill}" />
      <path d="${kasagiPath}" fill="${fill}" />
      ${
        rimOpacity > 0.02
          ? `<path d="${kasagiRim}" fill="none" stroke="${rimColor}" stroke-width="${fmt(Math.max(1.1 * unit, h * 0.008))}" stroke-linecap="round" opacity="${fmt(rimOpacity)}" />`
          : ''
      }
      ${lanternSvg}
    </g>`;
}

/**
 * Builds a traditional multi-tiered Japanese cliffside pagoda silhouette
 * with gracefully upturned concave roof eaves, central sorin spire, and subtle lit shoji windows.
 */
function buildPagodaSvg(opts: {
  cx: number;
  baseY: number;
  height: number;
  fill: string;
  rimColor: string;
  accentColor: string;
  nightFactor: number;
  unit: number;
}): string {
  const { cx, baseY, height, fill, rimColor, accentColor, nightFactor, unit } = opts;
  const tiers = 4;
  const spireH = height * 0.2;
  const basePlinthH = height * 0.1;
  const bodyH = height - spireH - basePlinthH;
  const tierStep = bodyH / tiers;

  const parts: string[] = [];
  const winGlowOp = clamp(0.14 + nightFactor * 0.72, 0.14, 0.86);

  // Stone foundation plinth seated firmly into the cliff
  const plinthTopW = height * 0.4;
  const plinthBotW = height * 0.48;
  parts.push(
    `<path d="M ${fmt(cx - plinthTopW * 0.5)} ${fmt(baseY - basePlinthH)} L ${fmt(cx + plinthTopW * 0.5)} ${fmt(baseY - basePlinthH)} L ${fmt(cx + plinthBotW * 0.5)} ${fmt(baseY + height * 0.08)} L ${fmt(cx - plinthBotW * 0.5)} ${fmt(baseY + height * 0.08)} Z" fill="${fill}" />`,
  );

  let currentY = baseY - basePlinthH;

  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const scale = lerp(1.0, 0.58, t);
    const wallW = height * 0.3 * scale;
    const wallH = tierStep * 0.56;
    const roofHalfW = height * 0.34 * scale;
    const roofH = tierStep * 0.54;
    const eaveLift = roofH * 0.36;

    const wallTopY = currentY - wallH;
    const roofTopY = wallTopY - roofH * 0.72;

    // Tier wall core
    parts.push(
      `<rect x="${fmt(cx - wallW * 0.5)}" y="${fmt(wallTopY)}" width="${fmt(wallW)}" height="${fmt(wallH + 1)}" fill="${fill}" />`,
    );

    // Subtle glowing shoji window slits
    const winW = wallW * 0.16;
    const winH = wallH * 0.44;
    const winY = wallTopY + wallH * 0.28;
    parts.push(
      `<rect x="${fmt(cx - winW * 0.5)}" y="${fmt(winY)}" width="${fmt(winW)}" height="${fmt(winH)}" fill="${accentColor}" opacity="${fmt(winGlowOp)}" />`,
    );
    if (i < 2) {
      parts.push(
        `<rect x="${fmt(cx - wallW * 0.32)}" y="${fmt(winY)}" width="${fmt(winW * 0.75)}" height="${fmt(winH)}" fill="${accentColor}" opacity="${fmt(winGlowOp * 0.75)}" />`,
        `<rect x="${fmt(cx + wallW * 0.32 - winW * 0.75)}" y="${fmt(winY)}" width="${fmt(winW * 0.75)}" height="${fmt(winH)}" fill="${accentColor}" opacity="${fmt(winGlowOp * 0.75)}" />`,
      );
    }

    // Sweeping upturned roof eaves (concave cubic Bezier curves)
    const roofInnerHalfW = wallW * 0.52;
    const roofPath = [
      `M ${fmt(cx - roofInnerHalfW)} ${fmt(roofTopY)}`,
      `L ${fmt(cx + roofInnerHalfW)} ${fmt(roofTopY)}`,
      `C ${fmt(cx + roofHalfW * 0.65)} ${fmt(wallTopY + roofH * 0.04)}, ${fmt(cx + roofHalfW * 0.9)} ${fmt(wallTopY + roofH * 0.05)}, ${fmt(cx + roofHalfW)} ${fmt(wallTopY - eaveLift)}`,
      `L ${fmt(cx + roofHalfW * 0.92)} ${fmt(wallTopY + roofH * 0.18)}`,
      `Q ${fmt(cx + roofHalfW * 0.52)} ${fmt(wallTopY + roofH * 0.2)} ${fmt(cx + wallW * 0.48)} ${fmt(wallTopY + roofH * 0.08)}`,
      `L ${fmt(cx - wallW * 0.48)} ${fmt(wallTopY + roofH * 0.08)}`,
      `Q ${fmt(cx - roofHalfW * 0.52)} ${fmt(wallTopY + roofH * 0.2)} ${fmt(cx - roofHalfW * 0.92)} ${fmt(wallTopY + roofH * 0.18)}`,
      `L ${fmt(cx - roofHalfW)} ${fmt(wallTopY - eaveLift)}`,
      `C ${fmt(cx - roofHalfW * 0.9)} ${fmt(wallTopY + roofH * 0.05)}, ${fmt(cx - roofHalfW * 0.65)} ${fmt(wallTopY + roofH * 0.04)}, ${fmt(cx - roofInnerHalfW)} ${fmt(roofTopY)}`,
      'Z',
    ].join(' ');
    parts.push(`<path d="${roofPath}" fill="${fill}" />`);

    // Subtle sunlit top eave rim
    parts.push(
      `<path d="M ${fmt(cx - roofHalfW)} ${fmt(wallTopY - eaveLift)} C ${fmt(cx - roofHalfW * 0.68)} ${fmt(wallTopY + roofH * 0.03)}, ${fmt(cx - roofInnerHalfW * 1.15)} ${fmt(roofTopY + roofH * 0.1)}, ${fmt(cx - roofInnerHalfW)} ${fmt(roofTopY)} L ${fmt(cx + roofInnerHalfW)} ${fmt(roofTopY)} C ${fmt(cx + roofInnerHalfW * 1.15)} ${fmt(roofTopY + roofH * 0.1)}, ${fmt(cx + roofHalfW * 0.68)} ${fmt(wallTopY + roofH * 0.03)}, ${fmt(cx + roofHalfW)} ${fmt(wallTopY - eaveLift)}" fill="none" stroke="${rimColor}" stroke-width="${fmt(Math.max(0.8 * unit, height * 0.005))}" opacity="0.28" />`,
    );

    currentY = roofTopY + roofH * 0.08;
  }

  // Sorin spire finial on the top roof
  const spireBaseY = currentY + tierStep * 0.04;
  const spireTopY = spireBaseY - spireH;
  const spireW = Math.max(1.4 * unit, height * 0.016);
  parts.push(
    `<path d="M ${fmt(cx - spireW * 1.5)} ${fmt(spireBaseY)} L ${fmt(cx)} ${fmt(spireTopY)} L ${fmt(cx + spireW * 1.5)} ${fmt(spireBaseY)} Z" fill="${fill}" />`,
  );
  // Decorative kurin rings along the spire
  for (let r = 0; r < 4; r++) {
    const ry = lerp(spireBaseY - spireH * 0.22, spireTopY + spireH * 0.24, r / 3);
    const rw = spireW * lerp(3.1, 1.8, r / 3);
    parts.push(
      `<line x1="${fmt(cx - rw)}" y1="${fmt(ry)}" x2="${fmt(cx + rw)}" y2="${fmt(ry)}" stroke="${fill}" stroke-width="${fmt(Math.max(0.9 * unit, spireW * 0.7))}" stroke-linecap="round" />`,
    );
  }

  return `<g class="ts-pagoda">${parts.join('')}</g>`;
}

/**
 * Builds a sweeping parabolic stone/steel arch viaduct bridge spanning a forested gorge.
 */
function buildArchBridgeSvg(opts: {
  xLeft: number;
  xRight: number;
  deckY: number;
  springY: number;
  fill: string;
  highlightColor: string;
  accentColor: string;
  nightFactor: number;
  unit: number;
}): string {
  const { xLeft, xRight, deckY, springY, fill, highlightColor, accentColor, nightFactor, unit } =
    opts;
  const span = xRight - xLeft;
  const archRise = Math.max(48 * unit, (springY - deckY) * 0.86);
  const crownY = deckY + Math.max(12 * unit, (springY - deckY) * 0.14);

  const deckH = Math.max(8 * unit, span * 0.014);
  const parapetH = Math.max(3.2 * unit, deckH * 0.42);
  const ribCrownThick = Math.max(7.5 * unit, span * 0.013);
  const ribSpringThick = ribCrownThick * 2.15;

  // Parabolic arch centerlines (extrados & intrados)
  const samples = 48;
  const upperPts: Array<{ x: number; y: number }> = [];
  const lowerPts: Array<{ x: number; y: number }> = [];

  const archCenterY = (t: number): number => {
    const u = 2 * t - 1; // -1..1
    return crownY + archRise * u * u;
  };

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = lerp(xLeft, xRight, t);
    const u = Math.abs(2 * t - 1);
    const thick = lerp(ribCrownThick, ribSpringThick, u * u);
    const cy = archCenterY(t);
    upperPts.push({ x, y: cy - thick * 0.35 });
    lowerPts.push({ x, y: cy + thick * 0.65 });
  }

  const archRibParts: string[] = [`M ${fmt(upperPts[0].x)} ${fmt(upperPts[0].y)}`];
  for (let i = 1; i <= samples; i++) {
    archRibParts.push(`L ${fmt(upperPts[i].x)} ${fmt(upperPts[i].y)}`);
  }
  for (let i = samples; i >= 0; i--) {
    archRibParts.push(`L ${fmt(lowerPts[i].x)} ${fmt(lowerPts[i].y)}`);
  }
  archRibParts.push('Z');

  // Rim highlight along the upper edge of the parabolic arch
  const archRimParts: string[] = [`M ${fmt(upperPts[0].x)} ${fmt(upperPts[0].y)}`];
  for (let i = 1; i <= samples; i++) {
    archRimParts.push(`L ${fmt(upperPts[i].x)} ${fmt(upperPts[i].y)}`);
  }

  // Evenly spaced vertical spandrel piers connecting arch rib to deck
  const pierCount = clamp(Math.round(span / (48 * unit)), 10, 18);
  const pierW = Math.max(3.2 * unit, span * 0.0068);
  const piers: string[] = [];

  for (let i = 1; i < pierCount; i++) {
    const t = i / pierCount;
    const px = lerp(xLeft, xRight, t);
    const pyBot = archCenterY(t) + ribCrownThick * 0.15;
    const pyTop = deckY + deckH * 0.5;
    const ph = Math.max(0, pyBot - pyTop);
    if (ph > 2 * unit) {
      piers.push(
        `<rect x="${fmt(px - pierW * 0.5)}" y="${fmt(pyTop)}" width="${fmt(pierW)}" height="${fmt(ph)}" fill="${fill}" />`,
      );
    }
  }

  // Sturdy cliffside abutment piers anchored deep into left & right gorge walls
  const abutW = Math.max(18 * unit, span * 0.036);
  const abutH = (springY - deckY) * 1.45;
  const abutments = `
    <rect x="${fmt(xLeft - abutW * 0.55)}" y="${fmt(deckY)}" width="${fmt(abutW)}" height="${fmt(abutH)}" fill="${fill}" />
    <rect x="${fmt(xRight - abutW * 0.45)}" y="${fmt(deckY)}" width="${fmt(abutW)}" height="${fmt(abutH)}" fill="${fill}" />
  `;

  // Roadway deck extending cleanly into both cliffs + parapet railing
  const deckExt = span * 0.14;
  const deckX0 = xLeft - deckExt;
  const deckX1 = xRight + deckExt;
  const deckRect = `
    <rect x="${fmt(deckX0)}" y="${fmt(deckY)}" width="${fmt(deckX1 - deckX0)}" height="${fmt(deckH)}" fill="${fill}" />
    <line x1="${fmt(deckX0)}" y1="${fmt(deckY - parapetH)}" x2="${fmt(deckX1)}" y2="${fmt(deckY - parapetH)}" stroke="${fill}" stroke-width="${fmt(Math.max(1.6 * unit, parapetH * 0.45))}" />
    <line x1="${fmt(deckX0)}" y1="${fmt(deckY + 0.8 * unit)}" x2="${fmt(deckX1)}" y2="${fmt(deckY + 0.8 * unit)}" stroke="${highlightColor}" stroke-width="${fmt(Math.max(1.0 * unit, deckH * 0.14))}" opacity="0.28" />
  `;

  // Parapet vertical posts + optional warm viaduct lamps at twilight/night
  const railPosts: string[] = [];
  const lamps: string[] = [];
  const postStep = Math.max(18 * unit, span / 26);
  const lampOp = clamp((nightFactor - 0.2) * 1.1, 0, 0.85);
  let postIdx = 0;

  for (let x = deckX0 + postStep * 0.5; x < deckX1; x += postStep) {
    railPosts.push(
      `<line x1="${fmt(x)}" y1="${fmt(deckY - parapetH)}" x2="${fmt(x)}" y2="${fmt(deckY)}" stroke="${fill}" stroke-width="${fmt(Math.max(1.0 * unit, 1.3 * unit))}" />`,
    );
    if (lampOp > 0.08 && postIdx % 4 === 2 && x > xLeft && x < xRight) {
      const ly = deckY - parapetH - 5 * unit;
      lamps.push(
        `<line x1="${fmt(x)}" y1="${fmt(deckY - parapetH)}" x2="${fmt(x)}" y2="${fmt(ly)}" stroke="${fill}" stroke-width="${fmt(1.1 * unit)}" />`,
        `<circle cx="${fmt(x)}" cy="${fmt(ly)}" r="${fmt(5.5 * unit)}" fill="${accentColor}" opacity="${fmt(lampOp * 0.35)}" filter="url(#ts-soft-glow)" />`,
        `<circle cx="${fmt(x)}" cy="${fmt(ly)}" r="${fmt(1.6 * unit)}" fill="${accentColor}" opacity="${fmt(lampOp)}" />`,
      );
    }
    postIdx++;
  }

  return `
    <g class="ts-arch-bridge">
      ${abutments}
      ${piers.join('')}
      <path d="${archRibParts.join(' ')}" fill="${fill}" />
      <path d="${archRimParts.join(' ')}" fill="none" stroke="${highlightColor}" stroke-width="${fmt(Math.max(1.0 * unit, ribCrownThick * 0.16))}" opacity="0.24" />
      ${deckRect}
      <g class="ts-bridge-rail">${railPosts.join('')}</g>
      ${lamps.length > 0 ? `<g class="ts-bridge-lamps">${lamps.join('')}</g>` : ''}
    </g>`;
}

/**
 * Populates a ridge with Japanese cedar/pine silhouettes, optionally excluding a clear zone
 * (e.g. around a Torii gate or pagoda).
 */
function buildRidgeForestSvg(opts: {
  ridge: RidgeLayerData;
  width: number;
  treeDensity: number;
  minHeight: number;
  maxHeight: number;
  rng: () => number;
  unit: number;
  xStartRatio?: number;
  xEndRatio?: number;
  excludeZones?: Array<{ xMin: number; xMax: number }>;
  opacity?: number;
}): string {
  const {
    ridge,
    width,
    treeDensity,
    minHeight,
    maxHeight,
    rng,
    unit,
    xStartRatio = 0,
    xEndRatio = 1,
    excludeZones = [],
    opacity = 1,
  } = opts;

  if (treeDensity <= 0.02) return '';

  const xStart = width * xStartRatio;
  const xEnd = width * xEndRatio;
  const avgH = (minHeight + maxHeight) * 0.5;
  const baseSpacing = clamp(avgH * 0.36, 9 * unit, 38 * unit);
  const spacing = baseSpacing / clamp(treeDensity, 0.18, 1.0);

  const paths: string[] = [];
  let x = xStart + rng() * spacing * 0.5;

  while (x < xEnd) {
    const excluded = excludeZones.some((z) => x >= z.xMin && x <= z.xMax);
    if (!excluded && rng() < 0.72 + treeDensity * 0.25) {
      const h = randomRange(rng, minHeight, maxHeight);
      const w = h * randomRange(rng, 0.25, 0.36);
      const lean = randomRange(rng, -w * 0.12, w * 0.12);
      const tiers = Math.floor(randomRange(rng, 6, 9));
      const baseY = ridge.sampleY(x) + h * 0.05;
      paths.push(`<path d="${buildCedarTreePath(x, baseY, h, w, lean, tiers, rng)}" />`);
    }
    x += spacing * randomRange(rng, 0.58, 1.38);
  }

  if (paths.length === 0) return '';
  return `<g class="ts-forest-layer" fill="${ridge.color}"${opacity < 0.99 ? ` opacity="${fmt(opacity)}"` : ''}>${paths.join('')}</g>`;
}

/**
 * Builds weather overlay: rain streaks, snowflakes, overcast haze, or dramatic storm lightning.
 */
function buildWeatherOverlaySvg(
  width: number,
  height: number,
  rng: () => number,
  weather: SceneConfig['weather'],
  palette: ColorPalette,
  unit: number,
): string {
  if (weather === 'clear' || weather === 'mist') return '';

  if (weather === 'overcast') {
    return `<rect width="${width}" height="${height}" fill="${palette.skyTop}" opacity="0.12" pointer-events="none" />`;
  }

  if (weather === 'rain' || weather === 'storm') {
    const streakCount = Math.round(
      (weather === 'storm' ? 210 : 145) * clamp(width / 1920, 0.75, 1.8),
    );
    const streaks: string[] = [];
    const windDx = weather === 'storm' ? -22 * unit : -12 * unit;

    for (let i = 0; i < streakCount; i++) {
      const x1 = rng() * (width + 120 * unit) - 40 * unit;
      const y1 = rng() * height;
      const len = randomRange(rng, 32, weather === 'storm' ? 78 : 56) * unit;
      const x2 = x1 + windDx * (len / (55 * unit));
      const y2 = y1 + len;
      const op = randomRange(rng, 0.08, weather === 'storm' ? 0.28 : 0.22);
      const sw = randomRange(rng, 0.7, 1.35) * unit;
      streaks.push(
        `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="#e6f0ff" stroke-width="${fmt(sw)}" opacity="${fmt(op)}" />`,
      );
    }

    let lightningSvg = '';
    if (weather === 'storm') {
      const lx = width * randomRange(rng, 0.22, 0.78);
      let cx = lx;
      let cy = 0;
      const mainPts: string[] = [`M ${fmt(cx)} ${fmt(cy)}`];
      const branchPts: string[] = [];
      const steps = 9;
      const targetY = height * randomRange(rng, 0.42, 0.56);

      for (let s = 1; s <= steps; s++) {
        cy = (s / steps) * targetY;
        cx += randomRange(rng, -26, 26) * unit;
        mainPts.push(`L ${fmt(cx)} ${fmt(cy)}`);
        if (s === 3 || s === 5) {
          const bx1 = cx + randomRange(rng, 18, 42) * unit * (s === 3 ? 1 : -1);
          const by1 = cy + randomRange(rng, 22, 46) * unit;
          const bx2 = bx1 + randomRange(rng, 10, 26) * unit * (s === 3 ? 1 : -1);
          const by2 = by1 + randomRange(rng, 18, 34) * unit;
          branchPts.push(
            `M ${fmt(cx)} ${fmt(cy)} L ${fmt(bx1)} ${fmt(by1)} L ${fmt(bx2)} ${fmt(by2)}`,
          );
        }
      }

      lightningSvg = `
        <g class="ts-storm-lightning" opacity="0.72">
          <path d="${mainPts.join(' ')}" fill="none" stroke="${palette.celestial}" stroke-width="${fmt(4.2 * unit)}" opacity="0.45" filter="url(#ts-soft-glow)" />
          <path d="${mainPts.join(' ')}" fill="none" stroke="#ffffff" stroke-width="${fmt(1.6 * unit)}" stroke-linecap="round" stroke-linejoin="round" />
          ${branchPts.map((b) => `<path d="${b}" fill="none" stroke="#eef6ff" stroke-width="${fmt(1.0 * unit)}" opacity="0.75" />`).join('')}
        </g>`;
    }

    return `
      <g class="ts-weather-rain" pointer-events="none">
        ${weather === 'storm' ? `<rect width="${width}" height="${height}" fill="${palette.skyTop}" opacity="0.16" />` : ''}
        ${lightningSvg}
        ${streaks.join('')}
      </g>`;
  }

  if (weather === 'snow') {
    const flakeCount = Math.round(165 * clamp(width / 1920, 0.75, 1.8));
    const flakes: string[] = [];
    for (let i = 0; i < flakeCount; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const r = randomRange(rng, 0.9, 3.2) * unit;
      const op = randomRange(rng, 0.24, 0.78);
      flakes.push(
        `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="#f8fbff" opacity="${fmt(op)}" />`,
      );
    }
    return `<g class="ts-weather-snow" pointer-events="none">${flakes.join('')}</g>`;
  }

  return '';
}

/**
 * Renders a billowing atmospheric valley mist band.
 */
function buildMistBandSvg(
  width: number,
  topY: number,
  bandHeight: number,
  opacity: number,
  rng: () => number,
  mistColor: string,
): string {
  if (opacity <= 0.025) return '';
  const wisps: string[] = [];
  const wispCount = 5;

  for (let i = 0; i < wispCount; i++) {
    const wx = width * ((i + 0.5) / wispCount) + randomRange(rng, -width * 0.08, width * 0.08);
    const wy = topY + bandHeight * randomRange(rng, 0.35, 0.72);
    const rx = width * randomRange(rng, 0.16, 0.32);
    const ry = bandHeight * randomRange(rng, 0.22, 0.42);
    wisps.push(
      `<ellipse cx="${fmt(wx)}" cy="${fmt(wy)}" rx="${fmt(rx)}" ry="${fmt(ry)}" fill="${mistColor}" opacity="${fmt(opacity * randomRange(rng, 0.28, 0.55))}" />`,
    );
  }

  return `
    <g class="ts-mist-band">
      <rect x="0" y="${fmt(topY)}" width="${width}" height="${fmt(bandHeight)}" fill="url(#ts-mist-grad)" opacity="${fmt(opacity)}" />
      <g filter="url(#ts-mist-blur)">${wisps.join('')}</g>
    </g>`;
}

/**
 * Main renderer for the Torii & Valley Bridge ('torii-sanctuary') style.
 * Supports all three sanctuaryLandmark modes:
 *   1. 'valley-torii' — Monumental Torii emerging from a misty cedar valley
 *   2. 'summit-torii' — Stately Torii gate perched atop a sweeping mountain peak
 *   3. 'arch-bridge'  — Sweeping parabolic arch viaduct spanning a forested gorge + cliffside pagoda
 */
export function renderToriiSanctuarySvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  const unit = Math.min(width, height) / 1080;
  const landmark = config.sanctuaryLandmark ?? 'valley-torii';
  const ridgeCount = clamp(Math.round(config.ridgeCount), 4, 6);

  const baseSeed = hashSeed(`${config.seed}|torii-sanctuary|${landmark}`);
  const skyRng = createRng(baseSeed ^ 0x11a3b7c1);
  const cloudRng = createRng(baseSeed ^ 0x22b4c8d2);
  const birdRng = createRng(baseSeed ^ 0x33c5d9e3);
  const terrainRng = createRng(baseSeed ^ 0x44d6eaf4);
  const treeRng = createRng(baseSeed ^ 0x55e7fb05);
  const weatherRng = createRng(baseSeed ^ 0x66f80c16);

  const effectiveMist = clamp(
    config.mistIntensity +
      (config.weather === 'mist' ? 0.34 : config.weather === 'rain' ? 0.12 : 0),
    0,
    1,
  );
  const grainOpacity = clamp(config.grainIntensity * 0.14, 0, 0.18);

  // Celestial disc position responsive to timeOfDay and landmark composition
  const hourNorm = ((config.timeOfDay % 24) + 24) % 24;
  const dayPhase = isNight ? ((hourNorm + 6) % 24) / 12 : clamp((hourNorm - 6) / 12, 0, 1);

  let sunX = width * lerp(0.28, 0.72, clamp(dayPhase, 0, 1));
  let sunY = height * (0.28 - Math.sin(clamp(dayPhase, 0, 1) * Math.PI) * 0.1);
  if (landmark === 'valley-torii') {
    sunX = width * lerp(0.36, 0.64, clamp(dayPhase, 0, 1));
    sunY = height * lerp(0.26, 0.19, Math.sin(clamp(dayPhase, 0, 1) * Math.PI));
  } else if (landmark === 'summit-torii') {
    // Frame the glowing sun/moon near the summit shrine for dramatic backlighting
    sunX = width * lerp(0.46, 0.66, clamp(dayPhase, 0, 1));
    sunY = height * lerp(0.31, 0.21, Math.sin(clamp(dayPhase, 0, 1) * Math.PI));
  } else {
    // Arch bridge: radiant sky above the gorge
    sunX = width * lerp(0.38, 0.66, clamp(dayPhase, 0, 1));
    sunY = height * lerp(0.24, 0.17, Math.sin(clamp(dayPhase, 0, 1) * Math.PI));
  }

  const sunR = (isNight ? 46 : 58) * unit;
  const celestialOpacity =
    config.weather === 'storm'
      ? 0.18
      : config.weather === 'overcast'
        ? 0.28
        : config.weather === 'rain'
          ? 0.42
          : config.weather === 'mist'
            ? 0.68
            : 0.94;
  const lightFromRight = sunX >= width * 0.5;

  // Build subtle lunar craters for night mode
  const moonCraters = isNight
    ? `
      <circle cx="${fmt(sunX - sunR * 0.26)}" cy="${fmt(sunY - sunR * 0.18)}" r="${fmt(sunR * 0.16)}" fill="${palette.skyTop}" opacity="0.14" />
      <circle cx="${fmt(sunX + sunR * 0.22)}" cy="${fmt(sunY + sunR * 0.15)}" r="${fmt(sunR * 0.22)}" fill="${palette.skyTop}" opacity="0.12" />
      <circle cx="${fmt(sunX - sunR * 0.08)}" cy="${fmt(sunY + sunR * 0.3)}" r="${fmt(sunR * 0.12)}" fill="${palette.skyTop}" opacity="0.11" />`
    : '';

  // Compose terrain, architecture, mist, and birds per landmark mode
  const sceneLayers: string[] = [];
  const extraDefs: string[] = [];
  const segments = Math.max(72, Math.round(width / 22));

  if (landmark === 'valley-torii') {
    // --- MODE 1: MONUMENTAL VALLEY TORII IN MISTY CEDAR VALLEY ---
    const bgCount = Math.max(2, ridgeCount - 2);
    const bgRidges: RidgeLayerData[] = [];

    for (let i = 0; i < bgCount; i++) {
      const depth = i / Math.max(1, ridgeCount - 1);
      const color = pickRidgeColor(palette, i, ridgeCount);
      const baseH = height * lerp(0.46, 0.64, i / Math.max(1, bgCount - 1));
      const amp = height * lerp(0.18, 0.12, i / Math.max(1, bgCount - 1));
      const ridgeSeed = (baseSeed + (i + 1) * 7919) >>> 0;

      const ridge = buildRidgeLayer(width, height, segments, ridgeSeed, color, depth, (u, n) => {
        // Natural alpine valley saddle near center (u = 0.5) so peaks frame the Torii
        const valleyDip = Math.exp(-Math.pow((u - 0.5) / 0.24, 2)) * height * 0.11;
        const flankRise = Math.pow(Math.abs(u - 0.5) * 2, 1.35) * height * 0.06;
        return baseH - (n - 0.38) * amp + valleyDip - flankRise;
      });
      bgRidges.push(ridge);

      sceneLayers.push(
        `<path class="ts-ridge ts-ridge-${i}" d="${ridgeToPath(ridge.points, width, height)}" fill="${ridge.color}" />`,
      );

      if (i <= 1) {
        sceneLayers.push(
          buildAlpineFacetHighlights(
            ridge,
            lightFromRight,
            palette.celestial,
            (i === 0 ? 0.14 : 0.09) * (1 - nightFactor * 0.35),
            unit,
          ),
        );
      }

      if (i >= bgCount - 1 && config.treeDensity > 0.1) {
        sceneLayers.push(
          buildRidgeForestSvg({
            ridge,
            width,
            treeDensity: config.treeDensity * 0.55,
            minHeight: 16 * unit,
            maxHeight: 34 * unit,
            rng: treeRng,
            unit,
          }),
        );
      }

      // Luminous mist band between distant valley layers
      if (effectiveMist > 0.04) {
        const mistY = baseH - height * 0.04;
        sceneLayers.push(
          buildMistBandSvg(
            width,
            mistY,
            height * 0.22,
            effectiveMist * lerp(0.36, 0.58, i / Math.max(1, bgCount - 1)),
            terrainRng,
            palette.mistColor,
          ),
        );
      }
    }

    // Monumental Valley Torii emerging from the misty center valley
    const toriiColor = pickRidgeColor(palette, ridgeCount - 2, ridgeCount);
    const toriiHeight = Math.min(height * 0.52, width * 0.52);
    const toriiCx = width * 0.5;
    const toriiBaseY = height * 0.89;

    extraDefs.push(`
      <linearGradient id="ts-torii-fade-grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${toriiColor}" stop-opacity="0.98" />
        <stop offset="62%" stop-color="${toriiColor}" stop-opacity="0.94" />
        <stop offset="86%" stop-color="${toriiColor}" stop-opacity="0.52" />
        <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0.06" />
      </linearGradient>`);

    sceneLayers.push(
      buildToriiGateSvg({
        cx: toriiCx,
        baseY: toriiBaseY,
        height: toriiHeight,
        fill: 'url(#ts-torii-fade-grad)',
        rimColor: palette.celestial,
        rimOpacity: 0.36 * (1 - nightFactor * 0.25),
        accentColor: palette.accentLight,
        nightFactor,
        unit,
      }),
    );

    // Thick serene mist pooling around the Torii pillars
    if (effectiveMist > 0.04) {
      sceneLayers.push(
        buildMistBandSvg(
          width,
          height * 0.67,
          height * 0.28,
          clamp(effectiveMist * 0.72 + 0.14, 0.14, 0.82),
          terrainRng,
          palette.mistColor,
        ),
      );
    }

    // Framing foreground left/right slopes with dense cedar silhouettes
    const fgLayers = ridgeCount - bgCount;
    for (let f = 0; f < fgLayers; f++) {
      const idx = bgCount + f;
      const isLast = f === fgLayers - 1;
      const color = pickRidgeColor(palette, idx, ridgeCount);
      const ridgeSeed = (baseSeed + (idx + 5) * 104729) >>> 0;

      const fgRidge = buildRidgeLayer(
        width,
        height,
        segments,
        ridgeSeed,
        color,
        0.8 + f * 0.2,
        (u, n) => {
          // Deep U-bowl framing the left and right edges while staying low under the Torii
          const edgeDist = Math.abs(u - 0.5) * 2; // 0 at center, 1 at edges
          const sideWall = Math.pow(edgeDist, isLast ? 2.1 : 1.75) * height * (isLast ? 0.26 : 0.2);
          const baseFloor = height * (isLast ? 0.94 : 0.85);
          return baseFloor - sideWall - (n - 0.45) * height * 0.065;
        },
      );

      sceneLayers.push(
        `<path class="ts-ridge ts-ridge-fg-${f}" d="${ridgeToPath(fgRidge.points, width, height)}" fill="${fgRidge.color}" />`,
      );

      // Keep the center Torii unobstructed while framing both sides with lush cedars
      const clearHalf = Math.min(width * 0.24, toriiHeight * 0.68);
      sceneLayers.push(
        buildRidgeForestSvg({
          ridge: fgRidge,
          width,
          treeDensity: config.treeDensity * (isLast ? 1.05 : 0.82),
          minHeight: (isLast ? 62 : 34) * unit,
          maxHeight: (isLast ? 155 : 78) * unit,
          rng: treeRng,
          unit,
          excludeZones: [{ xMin: toriiCx - clearHalf, xMax: toriiCx + clearHalf }],
        }),
      );
    }

    if (config.showBirds) {
      sceneLayers.push(
        buildBirdsSvg(
          width * 0.34,
          height * 0.3,
          width * 0.24,
          height * 0.09,
          7,
          birdRng,
          palette.ridges[palette.ridges.length - 2],
          0.74 * (1 - nightFactor * 0.32),
          unit,
        ),
      );
    }
  } else if (landmark === 'summit-torii') {
    // --- MODE 2: STATELY TORII GATE PERCHED ATOP A SWEEPING MOUNTAIN SUMMIT ---
    const summitLayerIdx = Math.min(1, ridgeCount - 3);
    const summitU = 0.62;
    let summitX = width * summitU;
    let summitY = height * 0.46;

    for (let i = 0; i < ridgeCount; i++) {
      const depth = i / Math.max(1, ridgeCount - 1);
      const color = pickRidgeColor(palette, i, ridgeCount);
      const ridgeSeed = (baseSeed + (i + 1) * 13337) >>> 0;

      const baseY = height * lerp(0.45, 0.88, Math.pow(depth, 1.05));
      const amp = height * lerp(0.18, 0.1, depth);

      const ridge = buildRidgeLayer(width, height, segments, ridgeSeed, color, depth, (u, n) => {
        if (i === summitLayerIdx) {
          // Sweeping dramatic summit peak at summitU = 0.62 with a broad, graceful crest
          const peakBell = Math.exp(-Math.pow((u - summitU) / 0.16, 2)) * height * 0.22;
          const secondaryShoulder = Math.exp(-Math.pow((u - 0.22) / 0.22, 2)) * height * 0.09;
          return height * 0.62 - peakBell - secondaryShoulder - (n - 0.48) * height * 0.075;
        }
        if (i < summitLayerIdx) {
          // Farther background range staying gracefully lower around the summit so the Torii stands against sky
          const clearance = Math.exp(-Math.pow((u - summitU) / 0.2, 2)) * height * 0.1;
          return baseY - (n - 0.42) * amp + clearance;
        }
        // Foreground sweeping diagonal mountain ridges below the summit
        const sweepDir = i % 2 === 0 ? 1 : -1;
        const slope = sweepDir * (u - 0.5) * height * 0.11;
        const dipAtSummit =
          i === summitLayerIdx + 1
            ? Math.exp(-Math.pow((u - summitU) / 0.26, 2)) * height * 0.06
            : 0;
        return baseY + slope + dipAtSummit - (n - 0.46) * amp;
      });

      if (i === summitLayerIdx) {
        // Find exact highest point near summitU for crisp Torii seating
        let bestX = width * summitU;
        let bestY = height;
        for (const p of ridge.points) {
          if (Math.abs(p.x - width * summitU) < width * 0.09 && p.y < bestY) {
            bestY = p.y;
            bestX = p.x;
          }
        }
        summitX = bestX;
        summitY = bestY;
      }

      sceneLayers.push(
        `<path class="ts-ridge ts-ridge-${i}" d="${ridgeToPath(ridge.points, width, height)}" fill="${ridge.color}" />`,
      );

      if (i <= summitLayerIdx) {
        sceneLayers.push(
          buildAlpineFacetHighlights(
            ridge,
            lightFromRight,
            palette.celestial,
            (i === summitLayerIdx ? 0.16 : 0.1) * (1 - nightFactor * 0.35),
            unit,
          ),
        );
      }

      // Place the crisp Summit Torii Gate + stone lantern right atop the summit peak!
      if (i === summitLayerIdx) {
        const summitToriiH = clamp(Math.min(width, height) * 0.175, 110 * unit, 210 * unit);
        sceneLayers.push(
          buildToriiGateSvg({
            cx: summitX,
            baseY: summitY + summitToriiH * 0.08,
            height: summitToriiH,
            fill: ridge.color,
            rimColor: palette.celestial,
            rimOpacity: 0.44 * (1 - nightFactor * 0.2),
            accentColor: palette.accentLight,
            nightFactor,
            showLantern: true,
            unit,
          }),
        );

        // Subtle mountain pines flanking the lower shoulders of the summit
        sceneLayers.push(
          buildRidgeForestSvg({
            ridge,
            width,
            treeDensity: config.treeDensity * 0.55,
            minHeight: 16 * unit,
            maxHeight: 36 * unit,
            rng: treeRng,
            unit,
            excludeZones: [
              { xMin: summitX - summitToriiH * 1.05, xMax: summitX + summitToriiH * 0.9 },
            ],
          }),
        );

        if (config.showBirds) {
          sceneLayers.push(
            buildBirdsSvg(
              summitX - summitToriiH * 1.15,
              summitY - summitToriiH * 0.85,
              width * 0.22,
              height * 0.09,
              6,
              birdRng,
              palette.ridges[palette.ridges.length - 2],
              0.76 * (1 - nightFactor * 0.3),
              unit,
            ),
          );
        }
      } else if (i > summitLayerIdx) {
        const isFront = i === ridgeCount - 1;
        sceneLayers.push(
          buildRidgeForestSvg({
            ridge,
            width,
            treeDensity:
              config.treeDensity *
              lerp(0.58, 1.0, (i - summitLayerIdx) / Math.max(1, ridgeCount - 1 - summitLayerIdx)),
            minHeight: lerp(22, 54, depth) * unit,
            maxHeight: lerp(46, 130, depth) * unit,
            rng: treeRng,
            unit,
            excludeZones: isFront ? [] : [],
          }),
        );
      }

      // Atmospheric valley mist between mountain layers
      if (effectiveMist > 0.04 && i < ridgeCount - 1) {
        const mistOp = effectiveMist * lerp(0.28, 0.52, depth);
        sceneLayers.push(
          buildMistBandSvg(
            width,
            baseY - height * 0.04,
            height * 0.2,
            mistOp,
            terrainRng,
            palette.mistColor,
          ),
        );
      }
    }
  } else {
    // --- MODE 3: ALPINE ARCH VIADUCT BRIDGE + CLIFFSIDE PAGODA ---
    const bgCount = Math.max(2, ridgeCount - 2);

    // 1. Distant snow-hinted faceted alpine peaks framing a deep central gorge
    for (let i = 0; i < bgCount; i++) {
      const depth = i / Math.max(1, ridgeCount - 1);
      const color = pickRidgeColor(palette, i, ridgeCount);
      const ridgeSeed = (baseSeed + (i + 1) * 24593) >>> 0;
      const baseH = height * lerp(0.42, 0.58, i / Math.max(1, bgCount - 1));
      const amp = height * lerp(0.2, 0.13, i / Math.max(1, bgCount - 1));

      const ridge = buildRidgeLayer(width, height, segments, ridgeSeed, color, depth, (u, n) => {
        const gorgeDip = Math.exp(-Math.pow((u - 0.52) / 0.22, 2)) * height * 0.1;
        return baseH - (n - 0.4) * amp + gorgeDip;
      });

      sceneLayers.push(
        `<path class="ts-ridge ts-alpine-${i}" d="${ridgeToPath(ridge.points, width, height)}" fill="${ridge.color}" />`,
      );
      sceneLayers.push(
        buildAlpineFacetHighlights(
          ridge,
          lightFromRight,
          palette.celestial,
          (i === 0 ? 0.16 : 0.1) * (1 - nightFactor * 0.35),
          unit,
        ),
      );

      if (effectiveMist > 0.04) {
        sceneLayers.push(
          buildMistBandSvg(
            width,
            baseH + height * 0.02,
            height * 0.2,
            effectiveMist * lerp(0.32, 0.5, i / Math.max(1, bgCount - 1)),
            terrainRng,
            palette.mistColor,
          ),
        );
      }
    }

    // 2. Valley floor forest below the gorge
    const valleyColor = pickRidgeColor(palette, ridgeCount - 3, ridgeCount);
    const valleyRidge = buildRidgeLayer(
      width,
      height,
      segments,
      (baseSeed + 88177) >>> 0,
      valleyColor,
      0.66,
      (u, n) => {
        const bowl = Math.exp(-Math.pow((u - 0.52) / 0.32, 2)) * height * 0.07;
        return height * 0.78 + bowl - (n - 0.45) * height * 0.06;
      },
    );
    sceneLayers.push(
      `<path class="ts-gorge-valley" d="${ridgeToPath(valleyRidge.points, width, height)}" fill="${valleyRidge.color}" />`,
    );
    sceneLayers.push(
      buildRidgeForestSvg({
        ridge: valleyRidge,
        width,
        treeDensity: config.treeDensity * 0.85,
        minHeight: 24 * unit,
        maxHeight: 58 * unit,
        rng: treeRng,
        unit,
      }),
    );

    // Rising gorge mist under the arch
    if (effectiveMist > 0.03) {
      sceneLayers.push(
        buildMistBandSvg(
          width,
          height * 0.66,
          height * 0.26,
          clamp(effectiveMist * 0.62 + 0.1, 0.1, 0.76),
          terrainRng,
          palette.mistColor,
        ),
      );
    }

    // 3. Sweeping Parabolic Arch Viaduct Bridge spanning the gorge
    const isNarrow = width / height < 0.9;
    const bridgeLeftX = width * (isNarrow ? 0.16 : 0.25);
    const bridgeRightX = width * (isNarrow ? 0.86 : 0.78);
    const bridgeDeckY = height * 0.585;
    const bridgeSpringY = height * 0.765;
    const bridgeColor = pickRidgeColor(palette, ridgeCount - 2, ridgeCount);

    sceneLayers.push(
      buildArchBridgeSvg({
        xLeft: bridgeLeftX,
        xRight: bridgeRightX,
        deckY: bridgeDeckY,
        springY: bridgeSpringY,
        fill: bridgeColor,
        highlightColor: palette.celestial,
        accentColor: palette.accentLight,
        nightFactor,
        unit,
      }),
    );

    // 4. Dramatic Left & Right Rocky Gorge Cliffs anchoring the viaduct
    const cliffColor = pickRidgeColor(palette, ridgeCount - 1, ridgeCount);
    const leftCliffNoise = createNoise1D((baseSeed + 51133) >>> 0);
    const rightCliffNoise = createNoise1D((baseSeed + 61151) >>> 0);

    const pagodaPlatformX = width * (isNarrow ? 0.13 : 0.15);
    const pagodaPlatformY = bridgeDeckY - height * 0.055;

    // Left cliff polygon (with natural flat terrace for the cliffside pagoda)
    const leftCliffPts: Array<{ x: number; y: number }> = [];
    const leftCliffEdgeX = bridgeLeftX + width * 0.05;
    const leftSteps = 28;
    for (let i = 0; i <= leftSteps; i++) {
      const t = i / leftSteps;
      const x = t * leftCliffEdgeX;
      const n = fbm1D(leftCliffNoise, 1.3 + t * 3.8, 4, 2.0, 0.5);
      let y: number;
      if (t < 0.68) {
        // Terrace gently sloping down to the pagoda overlook
        const terrace = lerp(pagodaPlatformY - height * 0.035, pagodaPlatformY, t / 0.68);
        const flatMask = 1 - Math.exp(-Math.pow((x - pagodaPlatformX) / (width * 0.055), 2));
        y = terrace + (n - 0.5) * height * 0.035 * flatMask;
      } else {
        // Steep rocky drop into the forested gorge
        const dropT = (t - 0.68) / 0.32;
        y = lerp(pagodaPlatformY, height * 1.02, Math.pow(dropT, 1.45)) + (n - 0.5) * height * 0.04;
      }
      leftCliffPts.push({ x, y });
    }
    const leftCliffPath = [
      `M 0 ${fmt(leftCliffPts[0].y)}`,
      ...leftCliffPts.slice(1).map((p) => `L ${fmt(p.x)} ${fmt(p.y)}`),
      `L ${fmt(leftCliffEdgeX)} ${fmt(height + 12)} L 0 ${fmt(height + 12)} Z`,
    ].join(' ');

    // Right cliff polygon
    const rightCliffStartX = bridgeRightX - width * 0.045;
    const rightCliffPts: Array<{ x: number; y: number }> = [];
    const rightSteps = 26;
    for (let i = 0; i <= rightSteps; i++) {
      const t = i / rightSteps;
      const x = lerp(rightCliffStartX, width, t);
      const n = fbm1D(rightCliffNoise, 4.1 + t * 3.6, 4, 2.0, 0.5);
      let y: number;
      if (t < 0.34) {
        const climbT = t / 0.34;
        y =
          lerp(height * 1.02, bridgeDeckY - height * 0.015, Math.pow(climbT, 0.68)) +
          (n - 0.5) * height * 0.045;
      } else {
        const crestT = (t - 0.34) / 0.66;
        y =
          lerp(bridgeDeckY - height * 0.015, bridgeDeckY - height * 0.095, crestT) +
          (n - 0.5) * height * 0.045;
      }
      rightCliffPts.push({ x, y });
    }
    const rightCliffPath = [
      `M ${fmt(rightCliffStartX)} ${fmt(height + 12)}`,
      ...rightCliffPts.map((p) => `L ${fmt(p.x)} ${fmt(p.y)}`),
      `L ${fmt(width)} ${fmt(height + 12)} Z`,
    ].join(' ');

    const sampleLeftCliffY = (x: number): number => {
      const t = clamp(x / leftCliffEdgeX, 0, 1);
      const idx = Math.min(leftSteps - 1, Math.floor(t * leftSteps));
      const frac = t * leftSteps - idx;
      return lerp(leftCliffPts[idx].y, leftCliffPts[idx + 1].y, frac);
    };
    const sampleRightCliffY = (x: number): number => {
      const t = clamp((x - rightCliffStartX) / (width - rightCliffStartX), 0, 1);
      const idx = Math.min(rightSteps - 1, Math.floor(t * rightSteps));
      const frac = t * rightSteps - idx;
      return lerp(rightCliffPts[idx].y, rightCliffPts[idx + 1].y, frac);
    };

    const leftCliffRidge: RidgeLayerData = {
      points: leftCliffPts,
      color: cliffColor,
      depthRatio: 1,
      sampleY: sampleLeftCliffY,
    };
    const rightCliffRidge: RidgeLayerData = {
      points: rightCliffPts,
      color: cliffColor,
      depthRatio: 1,
      sampleY: sampleRightCliffY,
    };

    // Multi-tiered Cliffside Pagoda perched on the left cliff overlooking the viaduct
    const pagodaH = clamp(Math.min(width, height) * 0.21, 130 * unit, 235 * unit);
    const pagodaBaseY = sampleLeftCliffY(pagodaPlatformX) + pagodaH * 0.04;

    sceneLayers.push(
      buildPagodaSvg({
        cx: pagodaPlatformX,
        baseY: pagodaBaseY,
        height: pagodaH,
        fill: cliffColor,
        rimColor: palette.celestial,
        accentColor: palette.accentLight,
        nightFactor,
        unit,
      }),
    );

    sceneLayers.push(
      `<path class="ts-cliff-left" d="${leftCliffPath}" fill="${cliffColor}" />`,
      `<path class="ts-cliff-right" d="${rightCliffPath}" fill="${cliffColor}" />`,
    );

    // Cliffside Japanese pines flanking the pagoda and right cliff edge
    sceneLayers.push(
      buildRidgeForestSvg({
        ridge: leftCliffRidge,
        width,
        treeDensity: config.treeDensity * 0.95,
        minHeight: 42 * unit,
        maxHeight: 112 * unit,
        rng: treeRng,
        unit,
        xStartRatio: 0,
        xEndRatio: (leftCliffEdgeX * 0.72) / width,
        excludeZones: [
          {
            xMin: pagodaPlatformX - pagodaH * 0.34,
            xMax: pagodaPlatformX + pagodaH * 0.34,
          },
        ],
      }),
    );
    sceneLayers.push(
      buildRidgeForestSvg({
        ridge: rightCliffRidge,
        width,
        treeDensity: config.treeDensity * 1.0,
        minHeight: 46 * unit,
        maxHeight: 126 * unit,
        rng: treeRng,
        unit,
        xStartRatio: (rightCliffStartX + (width - rightCliffStartX) * 0.28) / width,
        xEndRatio: 1,
      }),
    );

    // Soaring birds gliding across the gorge above the arch viaduct
    if (config.showBirds) {
      sceneLayers.push(
        buildBirdsSvg(
          (bridgeLeftX + bridgeRightX) * 0.52,
          bridgeDeckY - height * 0.16,
          (bridgeRightX - bridgeLeftX) * 0.56,
          height * 0.08,
          8,
          birdRng,
          palette.ridges[palette.ridges.length - 2],
          0.78 * (1 - nightFactor * 0.3),
          unit,
        ),
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <!-- Atmospheric sky gradient -->
    <linearGradient id="ts-sky-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.skyTop}" />
      <stop offset="52%" stop-color="${palette.skyMid}" />
      <stop offset="100%" stop-color="${palette.skyHorizon}" />
    </linearGradient>

    <!-- Celestial halo & disc -->
    <radialGradient id="ts-celestial-halo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.celestialGlow}" stop-opacity="0.72" />
      <stop offset="42%" stop-color="${palette.celestialGlow}" stop-opacity="0.24" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="ts-celestial-disc" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.96" />
      <stop offset="38%" stop-color="${palette.celestial}" stop-opacity="0.98" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0.92" />
    </linearGradient>

    <!-- Valley mist vertical feather gradient -->
    <linearGradient id="ts-mist-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" stop-opacity="0" />
      <stop offset="45%" stop-color="${palette.mistColor}" stop-opacity="0.76" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0" />
    </linearGradient>

    <!-- Soft atmospheric blur filters -->
    <filter id="ts-cloud-blur" x="-18%" y="-24%" width="136%" height="148%">
      <feGaussianBlur stdDeviation="${fmt(2.8 * unit)}" />
    </filter>

    <filter id="ts-mist-blur" x="-15%" y="-30%" width="130%" height="160%">
      <feGaussianBlur stdDeviation="${fmt(14 * unit)}" />
    </filter>

    <filter id="ts-soft-glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="${fmt(4.5 * unit)}" />
    </filter>

    <!-- Subtle framing vignette -->
    <radialGradient id="ts-vignette" cx="50%" cy="50%" r="74%">
      <stop offset="58%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.3" />
    </radialGradient>

    ${
      grainOpacity > 0.004
        ? `<filter id="ts-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
    ${extraDefs.join('\n    ')}
  </defs>

  <!-- Sky Backdrop -->
  <rect width="${width}" height="${height}" fill="url(#ts-sky-grad)" />

  <!-- Night Starfield -->
  ${config.showStars ? buildStarsSvg(width, height * 0.56, skyRng, nightFactor, config.weather, unit) : ''}

  <!-- Sun / Moon Disc & Halo -->
  <g class="ts-celestial" opacity="${fmt(celestialOpacity)}">
    <circle cx="${fmt(sunX)}" cy="${fmt(sunY)}" r="${fmt(sunR * 3.1)}" fill="url(#ts-celestial-halo)" />
    <circle cx="${fmt(sunX)}" cy="${fmt(sunY)}" r="${fmt(sunR)}" fill="url(#ts-celestial-disc)" />
    ${moonCraters}
  </g>

  <!-- Layered Atmospheric Clouds -->
  ${config.showClouds ? buildCloudsSvg(width, height * 0.5, sunX, cloudRng, palette, config.weather, nightFactor, unit) : ''}

  <!-- Layered Alpine Ridges, Valley Mist, Cedars & Sanctuary Architecture -->
  <g class="ts-landscape">
    ${sceneLayers.join('\n    ')}
  </g>

  <!-- Optional Weather Overlay -->
  ${buildWeatherOverlaySvg(width, height, weatherRng, config.weather, palette, unit)}

  <!-- Subtle Vignette -->
  <rect width="${width}" height="${height}" fill="url(#ts-vignette)" pointer-events="none" />

  <!-- Poster Film Grain -->
  ${
    grainOpacity > 0.004
      ? `<rect width="${width}" height="${height}" filter="url(#ts-grain)" opacity="${fmt(grainOpacity)}" style="mix-blend-mode: overlay" pointer-events="none" />`
      : ''
  }
</svg>`;
}

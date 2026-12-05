import type { ColorPalette, PixelScale, SceneConfig } from '../../types/scene';
import { lerpColor } from '../palettes';
import { createNoise1D, createRng, fbm1D, hashSeed, randomRange } from '../prng';

/**
 * 4x4 Bayer ordered dithering matrix (normalized to 0..15).
 * Produces authentic retro 16-bit pixel-art gradient transitions.
 */
const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function bayerThreshold(x: number, y: number): number {
  return (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Lightweight indexed-color 2D pixel framebuffer with horizontal run-length
 * SVG <rect> encoding for razor-sharp, fast-rendering pixel art at any resolution.
 */
class PixelCanvas {
  readonly cols: number;
  readonly rows: number;
  private readonly buffer: Uint16Array;
  private readonly palette: string[] = ['']; // index 0 = transparent
  private readonly colorIndex = new Map<string, number>();

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.buffer = new Uint16Array(cols * rows);
  }

  private registerColor(hex: string): number {
    const existing = this.colorIndex.get(hex);
    if (existing !== undefined) return existing;
    const idx = this.palette.length;
    this.palette.push(hex);
    this.colorIndex.set(hex, idx);
    return idx;
  }

  set(x: number, y: number, hex: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.cols || iy < 0 || iy >= this.rows) return;
    this.buffer[iy * this.cols + ix] = this.registerColor(hex);
  }

  get(x: number, y: number): string {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.cols || iy < 0 || iy >= this.rows) return '';
    return this.palette[this.buffer[iy * this.cols + ix]];
  }

  fillRect(x: number, y: number, w: number, h: number, hex: string): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.cols, Math.round(x + w));
    const y1 = Math.min(this.rows, Math.round(y + h));
    if (x0 >= x1 || y0 >= y1) return;
    const idx = this.registerColor(hex);
    for (let py = y0; py < y1; py++) {
      const rowOffset = py * this.cols;
      for (let px = x0; px < x1; px++) {
        this.buffer[rowOffset + px] = idx;
      }
    }
  }

  /**
   * Merges adjacent horizontal pixels of identical color into minimal <rect> runs.
   */
  toSvgRects(opacity?: number): string {
    const rects: string[] = [];
    const { cols, rows, buffer, palette } = this;
    const opAttr =
      opacity !== undefined && opacity < 0.999 ? ` opacity="${opacity.toFixed(2)}"` : '';

    for (let y = 0; y < rows; y++) {
      const rowOffset = y * cols;
      let x = 0;
      while (x < cols) {
        const idx = buffer[rowOffset + x];
        if (idx === 0) {
          x++;
          continue;
        }
        let runEnd = x + 1;
        while (runEnd < cols && buffer[rowOffset + runEnd] === idx) {
          runEnd++;
        }
        const runW = runEnd - x;
        rects.push(
          `<rect x="${x}" y="${y}" width="${runW}" height="1" fill="${palette[idx]}"${opAttr}/>`,
        );
        x = runEnd;
      }
    }

    return rects.join('');
  }
}

/**
 * Computes exact-square virtual pixel grid dimensions from pixelScale and output aspect ratio.
 * Keeps vertical detail lush on ultrawide monitors and balanced on portrait mobile screens.
 */
function computePixelGrid(
  scale: PixelScale,
  width: number,
  height: number,
): { cols: number; rows: number } {
  const baseCols = scale === 'fine' ? 200 : scale === 'chunky' ? 96 : 140;
  const aspect = width / Math.max(1, height);
  const referenceAspect = 16 / 9;

  if (aspect >= referenceAspect) {
    // 16:9, 21:9, 32:9 — lock vertical pixel resolution so the lighthouse stays crisp & tall
    const rows = Math.max(48, Math.round(baseCols / referenceAspect));
    const cols = Math.max(baseCols, Math.round(rows * aspect));
    return { cols, rows };
  }

  if (aspect < 1) {
    // Portrait / Mobile — scale columns proportionally so lighthouse fills the frame cleanly
    const cols = Math.max(54, Math.round(baseCols * 0.56));
    const rows = Math.max(96, Math.round(cols / aspect));
    return { cols, rows };
  }

  // Standard 4:3 .. 16:9
  const cols = baseCols;
  const rows = Math.max(52, Math.round(cols / aspect));
  return { cols, rows };
}

/**
 * Samples a quantized color ramp using Bayer 4x4 ordered dithering between adjacent stops.
 */
function sampleDitheredRamp(ramp: string[], t: number, x: number, y: number): string {
  const clamped = clamp(t, 0, 1);
  const scaled = clamped * (ramp.length - 1);
  const i0 = Math.floor(scaled);
  const i1 = Math.min(ramp.length - 1, i0 + 1);
  const frac = scaled - i0;
  return frac > bayerThreshold(x, y) ? ramp[i1] : ramp[i0];
}

function buildSkyRamp(
  palette: ColorPalette,
  weather: SceneConfig['weather'],
  nightFactor: number,
): string[] {
  const isStormy = weather === 'storm' || weather === 'overcast' || weather === 'rain';
  const dim = isStormy ? (weather === 'storm' ? 0.38 : 0.22) : 0;
  const stormTint = nightFactor > 0.5 ? '#101829' : '#4a586b';

  const top = dim > 0 ? lerpColor(palette.skyTop, stormTint, dim) : palette.skyTop;
  const mid = dim > 0 ? lerpColor(palette.skyMid, stormTint, dim * 0.85) : palette.skyMid;
  const hor = dim > 0 ? lerpColor(palette.skyHorizon, stormTint, dim * 0.65) : palette.skyHorizon;

  return [
    top,
    lerpColor(top, mid, 0.35),
    lerpColor(top, mid, 0.72),
    mid,
    lerpColor(mid, hor, 0.38),
    lerpColor(mid, hor, 0.74),
    hor,
  ];
}

function drawDitheredSky(canvas: PixelCanvas, horizonY: number, skyRamp: string[]): void {
  const { cols } = canvas;
  const denom = Math.max(1, horizonY - 1);
  for (let y = 0; y < horizonY; y++) {
    // Slightly ease toward horizon so the sunset/dawn band glows warmly
    const t = Math.pow(y / denom, 1.08);
    for (let x = 0; x < cols; x++) {
      canvas.set(x, y, sampleDitheredRamp(skyRamp, t, x, y));
    }
  }
}

function drawPixelStars(
  canvas: PixelCanvas,
  horizonY: number,
  rng: () => number,
  palette: ColorPalette,
  nightFactor: number,
  weather: SceneConfig['weather'],
): void {
  if (nightFactor <= 0.15 || weather === 'storm' || weather === 'overcast') return;
  const weatherAtten = weather === 'rain' || weather === 'snow' || weather === 'mist' ? 0.45 : 1;
  const density = nightFactor * weatherAtten;
  if (density <= 0.12) return;

  const { cols } = canvas;
  const starCount = Math.round(((cols * horizonY) / 145) * density);
  const brightColor = lerpColor('#fffdf2', palette.celestial, 0.25);
  const midColor = lerpColor(palette.celestial, palette.skyTop, 0.35);
  const dimColor = lerpColor(palette.celestial, palette.skyTop, 0.62);

  for (let i = 0; i < starCount; i++) {
    const sx = Math.floor(rng() * cols);
    const sy = Math.floor(Math.pow(rng(), 1.35) * (horizonY * 0.88));
    const roll = rng();

    if (roll > 0.94 && sy < horizonY * 0.62 && cols >= 110) {
      // Crisp 3x3 cross twinkling star
      canvas.set(sx, sy, brightColor);
      canvas.set(sx - 1, sy, dimColor);
      canvas.set(sx + 1, sy, dimColor);
      canvas.set(sx, sy - 1, dimColor);
      canvas.set(sx, sy + 1, dimColor);
    } else if (roll > 0.72) {
      canvas.set(sx, sy, brightColor);
    } else if (roll > 0.35) {
      canvas.set(sx, sy, midColor);
    } else {
      canvas.set(sx, sy, dimColor);
    }
  }
}

function drawPixelCelestial(
  canvas: PixelCanvas,
  cx: number,
  cy: number,
  radius: number,
  palette: ColorPalette,
  isNight: boolean,
  weather: SceneConfig['weather'],
): void {
  if (weather === 'storm') return;
  const isMuted = weather === 'overcast' || weather === 'rain';
  const glowOuter = radius * (isNight ? 2.1 : 2.35);
  const glowInner = radius * 1.48;
  const coreColor = isNight
    ? lerpColor('#fffef5', palette.celestial, 0.35)
    : lerpColor('#ffffff', palette.celestial, 0.45);
  const rimColor = palette.celestial;
  const haloColor = palette.celestialGlow;

  const minX = Math.max(0, Math.floor(cx - glowOuter));
  const maxX = Math.min(canvas.cols - 1, Math.ceil(cx + glowOuter));
  const minY = Math.max(0, Math.floor(cy - glowOuter));
  const maxY = Math.min(canvas.rows - 1, Math.ceil(cy + glowOuter));

  // Crescent cutout center for night moon
  const cutX = cx + radius * 0.48;
  const cutY = cy - radius * 0.24;
  const cutR = radius * 0.86;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      if (dist <= radius) {
        if (isNight) {
          const cutDist = Math.hypot(x - cutX, y - cutY);
          if (cutDist < cutR) {
            // Subtle dark side of the crescent moon
            if (bayerThreshold(x, y) < 0.2) {
              canvas.set(x, y, lerpColor(canvas.get(x, y) || palette.skyTop, haloColor, 0.16));
            }
            continue;
          }
          // Bright crescent edge vs inner moon shading
          const edgeT = dist / Math.max(1, radius);
          canvas.set(x, y, edgeT > 0.72 ? rimColor : coreColor);
        } else {
          // Crisp pixel sun with subtle stepped warm core
          const innerT = dist / Math.max(1, radius);
          const sunColor =
            innerT < 0.58
              ? coreColor
              : innerT < 0.86
                ? rimColor
                : bayerThreshold(x, y) < 0.65
                  ? rimColor
                  : haloColor;
          canvas.set(x, y, isMuted ? lerpColor(sunColor, palette.skyMid, 0.35) : sunColor);
        }
      } else if (!isMuted && dist <= glowOuter) {
        // Bayer-dithered pixel halo around sun/moon
        const falloff = 1 - (dist - radius) / Math.max(1, glowOuter - radius);
        const strength = dist <= glowInner ? falloff * 0.55 : falloff * 0.28;
        if (strength > bayerThreshold(x, y)) {
          const bg = canvas.get(x, y) || palette.skyMid;
          canvas.set(x, y, lerpColor(bg, haloColor, dist <= glowInner ? 0.45 : 0.24));
        }
      }
    }
  }
}

function drawPixelClouds(
  canvas: PixelCanvas,
  horizonY: number,
  rng: () => number,
  noise: (x: number) => number,
  palette: ColorPalette,
  weather: SceneConfig['weather'],
  nightFactor: number,
  celestialX: number,
): void {
  const { cols } = canvas;
  const isHeavy = weather === 'overcast' || weather === 'storm' || weather === 'rain';
  const cloudCount = isHeavy
    ? Math.round(randomRange(rng, 6, 9))
    : Math.round(randomRange(rng, 3, 6));

  const cloudLit =
    nightFactor > 0.55
      ? lerpColor(palette.skyHorizon, palette.celestial, 0.32)
      : isHeavy
        ? lerpColor(palette.skyHorizon, '#cbd4e0', 0.35)
        : lerpColor('#ffffff', palette.celestial, 0.28);

  const cloudBody =
    nightFactor > 0.55
      ? lerpColor(palette.skyMid, palette.skyHorizon, 0.35)
      : isHeavy
        ? lerpColor(palette.skyMid, palette.ridges[1], 0.42)
        : lerpColor(palette.skyHorizon, '#e8eef8', 0.45);

  const cloudShade =
    nightFactor > 0.55
      ? lerpColor(palette.skyTop, palette.ridges[2], 0.45)
      : isHeavy
        ? lerpColor(palette.ridges[2], palette.skyTop, 0.38)
        : lerpColor(palette.skyMid, palette.ridges[1], 0.34);

  for (let c = 0; c < cloudCount; c++) {
    const bankY = Math.round(
      randomRange(rng, horizonY * (isHeavy ? 0.14 : 0.18), horizonY * (isHeavy ? 0.64 : 0.56)),
    );
    const bankX = Math.round(randomRange(rng, -cols * 0.05, cols * 0.95));
    const bankW = Math.round(cols * randomRange(rng, isHeavy ? 0.22 : 0.14, isHeavy ? 0.42 : 0.28));
    const bankH = Math.max(4, Math.round(horizonY * randomRange(rng, 0.07, 0.15)));
    const seedOff = rng() * 60;
    const sunDir = celestialX >= bankX ? 1 : -1;

    // Flat-ish cloud base with multi-lobed cumulus crown
    const startX = Math.max(0, bankX - Math.floor(bankW / 2));
    const endX = Math.min(cols - 1, bankX + Math.floor(bankW / 2));

    for (let x = startX; x <= endX; x++) {
      const u = (x - startX) / Math.max(1, endX - startX); // 0..1 across cloud
      const env = Math.sin(u * Math.PI);
      if (env <= 0.04) continue;

      const puff = fbm1D(noise, u * 3.6 + seedOff, 3, 2.1, 0.52);
      const lobeHeight = Math.round(bankH * env * (0.45 + puff * 0.9));
      const baseWobble = Math.round((noise(u * 4 + seedOff + 13) - 0.5) * 2);
      const bottomY = Math.min(horizonY - 2, bankY + baseWobble);
      const topY = Math.max(1, bottomY - lobeHeight);

      for (let y = topY; y <= bottomY; y++) {
        const v = (y - topY) / Math.max(1, bottomY - topY); // 0 = crown, 1 = underside
        const edgeFade = Math.min(u * 4.5, (1 - u) * 4.5, 1);

        // Stippled/dithered outer edges so clouds feel wispy & hand-pixelled
        if (edgeFade < 0.72 && edgeFade < bayerThreshold(x, y)) continue;
        if (y === bottomY && bayerThreshold(x, y) > 0.55) continue;

        const sunBias = (u - 0.5) * sunDir * 0.18;
        const shadeV = clamp(v - sunBias, 0, 1);

        let col: string;
        if (shadeV < 0.24) {
          col = cloudLit;
        } else if (shadeV < 0.44) {
          col = (shadeV - 0.24) / 0.2 > bayerThreshold(x, y) ? cloudBody : cloudLit;
        } else if (shadeV < 0.72) {
          col = cloudBody;
        } else {
          col = (shadeV - 0.72) / 0.28 > bayerThreshold(x, y) ? cloudShade : cloudBody;
        }

        canvas.set(x, y, col);
      }
    }
  }
}

function drawDistantHeadlands(
  canvas: PixelCanvas,
  horizonY: number,
  noise: (x: number) => number,
  palette: ColorPalette,
  lhX: number,
  rng: () => number,
): void {
  const { cols, rows } = canvas;
  const maxH = Math.max(2, Math.round(rows * 0.045));
  const headlandColor = lerpColor(palette.ridges[1], palette.skyHorizon, 0.24);
  const headlandDark = lerpColor(palette.ridges[2], palette.skyMid, 0.2);

  // Subtle low coastal cape on the far side opposite the lighthouse
  const onLeft = lhX > cols * 0.48;
  const span = Math.round(cols * randomRange(rng, 0.16, 0.28));
  const startX = onLeft ? 0 : cols - span;
  const endX = onLeft ? span : cols - 1;
  const seedOff = rng() * 40;

  for (let x = startX; x <= endX; x++) {
    const u = onLeft ? 1 - x / Math.max(1, span) : (x - startX) / Math.max(1, span);
    const profile =
      Math.pow(clamp(u, 0, 1), 1.35) * (0.45 + fbm1D(noise, x * 0.08 + seedOff, 3) * 0.75);
    const h = Math.round(profile * maxH);
    if (h <= 0) continue;
    for (let dy = 0; dy < h; dy++) {
      const y = horizonY - 1 - dy;
      canvas.set(x, y, dy === h - 1 ? headlandColor : headlandDark);
    }
  }
}

function drawPixelOcean(
  canvas: PixelCanvas,
  horizonY: number,
  rng: () => number,
  palette: ColorPalette,
  celestialX: number,
  celestialR: number,
  lhX: number,
  nightFactor: number,
  weather: SceneConfig['weather'],
): void {
  const { cols, rows } = canvas;
  const seaRows = Math.max(1, rows - horizonY);

  // 5-stop deep coastal ocean ramp
  const seaRamp = [
    lerpColor(palette.ridges[1], palette.skyHorizon, 0.34),
    lerpColor(palette.ridges[2], palette.ridges[1], 0.38),
    lerpColor(palette.ridges[3], palette.ridges[2], 0.32),
    lerpColor(palette.ridges[4], palette.ridges[3], 0.35),
    lerpColor(palette.ridges[5], '#050b16', 0.32),
  ];

  // Fill dithered ocean depth bands
  for (let y = horizonY; y < rows; y++) {
    const t = Math.pow((y - horizonY) / Math.max(1, seaRows - 1), 0.92);
    for (let x = 0; x < cols; x++) {
      canvas.set(x, y, sampleDitheredRamp(seaRamp, t, x, y));
    }
  }

  // Crisp subtle horizon gleam line
  const horizonGleam = lerpColor(palette.skyHorizon, palette.celestial, 0.35);
  for (let x = 0; x < cols; x++) {
    if ((x & 1) === 0 || bayerThreshold(x, horizonY) < 0.65) {
      canvas.set(x, horizonY, lerpColor(seaRamp[0], horizonGleam, 0.45));
    }
  }

  // Horizontal pixel wave highlights & troughs (perspective-scaled)
  const waveHighlight = lerpColor(palette.skyHorizon, palette.celestial, 0.42);
  const waveShadow = lerpColor(palette.ridges[5], '#030812', 0.45);
  const isRough = weather === 'storm' || weather === 'rain';
  const waveCount = Math.round((cols * seaRows) / (isRough ? 42 : 68));

  for (let i = 0; i < waveCount; i++) {
    const depth = Math.pow(rng(), 1.25); // 0 = near horizon, 1 = foreground
    const wy = horizonY + 1 + Math.floor(depth * (seaRows - 2));
    const wx = Math.floor(rng() * cols);
    const len = Math.max(
      1,
      Math.round(1 + depth * (isRough ? 6 : 4) * randomRange(rng, 0.6, 1.35)),
    );
    const isLight = rng() > 0.38;
    const baseSea = seaRamp[Math.min(seaRamp.length - 1, Math.floor(depth * seaRamp.length))];
    const col = isLight
      ? lerpColor(baseSea, waveHighlight, 0.34 + (1 - depth) * 0.22)
      : lerpColor(baseSea, waveShadow, 0.42);

    for (let dx = 0; dx < len; dx++) {
      canvas.set(wx + dx, wy, col);
    }
  }

  // Shimmering vertical celestial reflection column on the water
  if (weather !== 'storm' && weather !== 'overcast') {
    const reflectColorBright = lerpColor(palette.celestial, '#ffffff', 0.25);
    const reflectColorSoft = lerpColor(palette.celestialGlow, seaRamp[1], 0.32);

    for (let y = horizonY + 1; y < rows; y++) {
      const depth = (y - horizonY) / Math.max(1, seaRows - 1);
      // Shimmer gets slightly narrower & more broken as it approaches foreground
      const halfSpan = Math.max(1, Math.round(celestialR * (1.15 - depth * 0.55)));
      const rowSkip = depth > 0.22 && (y & 1) === 1 && rng() > 0.55;
      if (rowSkip) continue;

      const jitter = Math.round((rng() - 0.5) * (1.2 + depth * 3.5));
      const barHalf = Math.max(1, Math.round(halfSpan * randomRange(rng, 0.35, 1.0)));

      for (let dx = -barHalf; dx <= barHalf; dx++) {
        const px = Math.round(celestialX + jitter + dx);
        const centerDist = Math.abs(dx) / Math.max(1, barHalf);
        if (centerDist > 0.65 && rng() > 0.65) continue;
        const col = centerDist < 0.42 && depth < 0.65 ? reflectColorBright : reflectColorSoft;
        canvas.set(px, y, col);
      }
    }
  }

  // Gentle warm lighthouse lantern reflection shimmering down from the reef at dusk/night
  if (nightFactor > 0.22) {
    const lanternReflectBright = palette.accentLight;
    const lanternReflectSoft = lerpColor(palette.accentLight, seaRamp[2], 0.45);
    const startY = Math.min(rows - 2, horizonY + Math.round(seaRows * 0.28));

    for (let y = startY; y < rows; y++) {
      const depth = (y - startY) / Math.max(1, rows - startY);
      if (rng() > 0.68 - depth * 0.22) continue;
      const spread = Math.max(1, Math.round(2 + depth * 4));
      const jitter = Math.round((rng() - 0.5) * (2 + depth * 4));
      const barLen = Math.max(1, Math.round(randomRange(rng, 1, spread)));

      for (let dx = -Math.floor(barLen / 2); dx <= Math.floor(barLen / 2); dx++) {
        const px = lhX + jitter + dx;
        canvas.set(
          px,
          y,
          Math.abs(dx) <= 1 && rng() > 0.35 ? lanternReflectBright : lanternReflectSoft,
        );
      }
    }
  }
}

function drawPixelSailboat(
  canvas: PixelCanvas,
  horizonY: number,
  lhX: number,
  rng: () => number,
  palette: ColorPalette,
  nightFactor: number,
): void {
  const { cols, rows } = canvas;
  const seaRows = rows - horizonY;
  if (cols < 90 || seaRows < 16) return;

  // Place tiny distant pixel sailboat away from the lighthouse reef
  const placeLeft = lhX > cols * 0.5;
  const bx = Math.round(
    placeLeft ? cols * randomRange(rng, 0.13, 0.24) : cols * randomRange(rng, 0.76, 0.87),
  );
  const by = horizonY + Math.max(3, Math.round(seaRows * randomRange(rng, 0.16, 0.32)));

  const hullColor = lerpColor(palette.ridges[5], '#1a1620', 0.4);
  const sailColor =
    nightFactor > 0.55
      ? lerpColor(palette.skyHorizon, '#d9e0ec', 0.35)
      : lerpColor('#fffdf7', palette.celestial, 0.18);
  const sailShade = lerpColor(sailColor, palette.ridges[2], 0.32);

  // Tiny 5px hull
  for (let dx = -2; dx <= 2; dx++) {
    canvas.set(bx + dx, by, hullColor);
  }
  canvas.set(bx - 1, by + 1, hullColor);
  canvas.set(bx, by + 1, hullColor);
  canvas.set(bx + 1, by + 1, hullColor);

  // Mast + crisp triangular sail
  for (let dy = 1; dy <= 5; dy++) {
    canvas.set(bx, by - dy, hullColor);
  }
  canvas.set(bx + 1, by - 4, sailColor);
  canvas.set(bx + 1, by - 3, sailColor);
  canvas.set(bx + 2, by - 3, sailShade);
  canvas.set(bx + 1, by - 2, sailColor);
  canvas.set(bx + 2, by - 2, sailColor);
  canvas.set(bx + 3, by - 2, sailShade);
  canvas.set(bx + 1, by - 1, sailShade);
  canvas.set(bx + 2, by - 1, sailShade);

  // Subtle reflection pixel beneath hull
  const reflectCol = lerpColor(canvas.get(bx, by + 2) || palette.ridges[3], sailColor, 0.35);
  canvas.set(bx, by + 2, reflectCol);
  canvas.set(bx + 1, by + 3, reflectCol);
}

interface ReefMetrics {
  plateauY: number;
  waterlineY: number;
  leftX: number;
  rightX: number;
  cottageX: number | null;
  cottageGroundY: number;
}

function drawRockyReefIsland(
  canvas: PixelCanvas,
  horizonY: number,
  lhX: number,
  celestialX: number,
  noise: (x: number) => number,
  rng: () => number,
  palette: ColorPalette,
): ReefMetrics {
  const { cols, rows } = canvas;
  const seaRows = rows - horizonY;
  const isPortrait = rows > cols;

  const reefHalfW = Math.max(
    12,
    Math.round(Math.min(cols * (isPortrait ? 0.28 : 0.16), rows * 0.28)),
  );
  const reefH = Math.max(6, Math.round(rows * 0.11));
  const waterlineY = Math.min(rows - 4, horizonY + Math.max(4, Math.round(seaRows * 0.32)));
  const plateauY = waterlineY - reefH;
  const leftX = Math.max(2, lhX - reefHalfW);
  const rightX = Math.min(cols - 3, lhX + reefHalfW);
  const lightDir = celestialX < lhX ? -1 : 1;

  // Multi-tone rock palette
  const rockLit = lerpColor(palette.ridges[3], palette.skyHorizon, 0.22);
  const rockMid = palette.ridges[4];
  const rockDark = palette.ridges[5];
  const rockDeep = lerpColor(palette.ridges[5], '#050810', 0.48);
  const rockMoss = lerpColor(palette.ridges[3], '#356952', 0.36);
  const foamBright = lerpColor('#f5faff', palette.skyHorizon, 0.22);
  const foamSoft = lerpColor(palette.skyHorizon, palette.ridges[1], 0.35);

  const seedOff = rng() * 50;
  const topProfile = new Int32Array(cols);
  topProfile.fill(-1);

  // Sculpt craggy rocky reef with flat-ish central plateau for the lighthouse
  for (let x = leftX; x <= rightX; x++) {
    const dx = (x - lhX) / Math.max(1, reefHalfW); // -1..1
    const absDx = Math.abs(dx);

    let hNorm: number;
    if (absDx < 0.34) {
      // Flat plateau directly under the lighthouse plinth
      hNorm = 0.96 + (noise(x * 0.25 + seedOff) - 0.5) * 0.06;
    } else if (absDx < 0.64 && dx > 0) {
      // Secondary slightly lower ledge on the right for the keeper's cottage
      hNorm = 0.72 + (noise(x * 0.22 + seedOff + 7) - 0.5) * 0.12;
    } else {
      const slope = Math.pow(Math.max(0, 1 - absDx), 0.72);
      const crag = 0.55 + fbm1D(noise, x * 0.18 + seedOff, 3, 2.2, 0.5) * 0.65;
      hNorm = slope * crag;
    }

    const colH = Math.max(0, Math.round(hNorm * reefH));
    if (colH <= 0) continue;

    const colTop = waterlineY - colH;
    topProfile[x] = colTop;

    for (let y = colTop; y <= waterlineY; y++) {
      const depthFromTop = y - colTop;
      const distFromWater = waterlineY - y;
      const facetNoise = noise(x * 0.42 + y * 0.37 + seedOff);
      const sideBias = dx * lightDir; // positive = facing celestial light

      let col: string;
      if (depthFromTop === 0 && absDx < 0.72 && facetNoise > 0.44) {
        // Subtle coastal turf / lit rock crest
        col = absDx < 0.55 && facetNoise > 0.62 ? rockMoss : rockLit;
      } else if (distFromWater <= 1) {
        // Wet dark rock at the waterline
        col = rockDeep;
      } else if (depthFromTop <= 2 && (sideBias > -0.15 || facetNoise > 0.58)) {
        col = rockLit;
      } else if (facetNoise < 0.25 || (sideBias < -0.25 && facetNoise < 0.52)) {
        col = rockDark;
      } else if (facetNoise < 0.14) {
        col = rockDeep;
      } else {
        col = rockMid;
      }

      canvas.set(x, y, col);
    }
  }

  // Secondary foreground skerries / sea rocks poking out beside the main reef
  const skerryOffsets = [-reefHalfW - 4, -reefHalfW - 2, reefHalfW + 3, reefHalfW + 6];
  for (const off of skerryOffsets) {
    if (rng() > 0.68) continue;
    const sx = lhX + off;
    const sy = waterlineY + Math.round(randomRange(rng, 0, 2));
    const sw = Math.round(randomRange(rng, 2, 4));
    const sh = Math.round(randomRange(rng, 1, 3));
    for (let y = sy - sh; y <= sy; y++) {
      for (let x = sx; x < sx + sw; x++) {
        canvas.set(x, y, y === sy - sh ? rockLit : y === sy ? rockDeep : rockDark);
      }
    }
    // Tiny foam pixel at skerry base
    canvas.set(sx - 1, sy, foamSoft);
    canvas.set(sx + sw, sy, foamBright);
  }

  // Sparkling pixel seafoam hugging the reef waterline
  for (let x = leftX - 2; x <= rightX + 2; x++) {
    const hasRock = x >= 0 && x < cols && topProfile[x] !== -1;
    if (!hasRock && rng() > 0.4) continue;

    if (rng() > 0.22) {
      canvas.set(x, waterlineY + 1, rng() > 0.42 ? foamBright : foamSoft);
    }
    if (rng() > 0.58) {
      canvas.set(x, waterlineY, foamBright);
    }
    if (rng() > 0.72 && waterlineY + 2 < rows) {
      canvas.set(x, waterlineY + 2, foamSoft);
    }
  }

  // Determine keeper's cottage placement if reef is wide enough
  const cottageX = reefHalfW >= 15 ? lhX + Math.round(reefHalfW * 0.48) : null;
  let cottageGroundY = plateauY + 2;
  if (cottageX !== null) {
    let maxRockY = -1;
    for (let x = Math.max(0, cottageX - 3); x <= Math.min(cols - 1, cottageX + 3); x++) {
      if (topProfile[x] !== -1) {
        maxRockY = Math.max(maxRockY, topProfile[x]);
      }
    }
    if (maxRockY !== -1) {
      cottageGroundY = maxRockY;
    }
  }

  return { plateauY, waterlineY, leftX, rightX, cottageX, cottageGroundY };
}

function drawKeepersCottage(
  canvas: PixelCanvas,
  cx: number,
  groundY: number,
  palette: ColorPalette,
  nightFactor: number,
): void {
  const wallLit = lerpColor('#f2ece1', palette.skyHorizon, 0.22);
  const wallShade = lerpColor('#b9b4aa', palette.ridges[3], 0.38);
  const roofCol = lerpColor('#b83c3c', palette.ridges[4], 0.35);
  const roofDark = lerpColor(roofCol, palette.ridges[5], 0.45);
  const winGlow =
    nightFactor > 0.22 ? palette.accentLight : lerpColor(palette.ridges[4], '#1a2433', 0.4);

  // Compact 7x4 wall body
  const w = 7;
  const h = 4;
  const x0 = cx - 3;
  const y0 = groundY - h + 1;

  for (let y = y0; y <= groundY; y++) {
    for (let x = x0; x < x0 + w; x++) {
      canvas.set(x, y, x < cx + 1 ? wallLit : wallShade);
    }
  }

  // Pitched pixel roof (3 rows high)
  for (let ry = 0; ry < 3; ry++) {
    const inset = ry;
    const py = y0 - 1 - ry;
    for (let x = x0 - 1 + inset; x <= x0 + w - inset; x++) {
      canvas.set(x, py, x <= cx ? roofCol : roofDark);
    }
  }

  // Tiny chimney
  canvas.set(x0 + w - 2, y0 - 3, roofDark);
  canvas.set(x0 + w - 2, y0 - 4, roofDark);

  // Warm glowing cottage window + tiny door
  canvas.set(x0 + 1, y0 + 1, winGlow);
  canvas.set(x0 + 2, y0 + 1, winGlow);
  canvas.set(x0 + 4, y0 + 2, roofDark);
  canvas.set(x0 + 4, y0 + 3, roofDark);
}

interface LighthouseBeacon {
  x: number;
  y: number;
  lanternRadius: number;
}

function drawStripedLighthouse(
  canvas: PixelCanvas,
  lhX: number,
  baseY: number,
  celestialX: number,
  palette: ColorPalette,
  nightFactor: number,
): LighthouseBeacon {
  const { cols, rows } = canvas;

  // Proportional dimensions so the lighthouse is grand & iconic at every pixelScale and aspect
  const towerH = clamp(Math.round(Math.min(rows * 0.36, cols * 0.52)), 18, 52);
  const baseHalfW = clamp(Math.round(towerH * 0.19), 3, 9);
  const topHalfW = Math.max(2, Math.round(baseHalfW * 0.56));
  const plinthH = Math.max(2, Math.round(towerH * 0.1));
  const galleryY = baseY - towerH;
  const lightOnLeft = celestialX <= lhX;

  // Harmonized maritime lighthouse colors
  const whiteLit =
    nightFactor > 0.55
      ? lerpColor('#dce1eb', palette.skyHorizon, 0.25)
      : lerpColor('#f8f4eb', palette.skyHorizon, 0.16);
  const whiteMid =
    nightFactor > 0.55
      ? lerpColor('#aab3c4', palette.ridges[2], 0.35)
      : lerpColor('#e0d9cc', palette.ridges[1], 0.22);
  const whiteShade = lerpColor('#8f97a8', palette.ridges[4], 0.45);

  const redBase = lerpColor('#c93939', palette.accentLight, 0.12);
  const redLit =
    nightFactor > 0.55
      ? lerpColor(redBase, palette.ridges[2], 0.28)
      : lerpColor(redBase, '#ff8e70', 0.2);
  const redMid = nightFactor > 0.55 ? lerpColor(redBase, palette.ridges[4], 0.36) : redBase;
  const redShade = lerpColor(redBase, palette.ridges[5], 0.54);

  const stoneLit = lerpColor(palette.ridges[3], palette.skyHorizon, 0.26);
  const stoneMid = palette.ridges[4];
  const stoneDark = palette.ridges[5];
  const ironDark = lerpColor(palette.ridges[5], '#101622', 0.55);
  const ironHighlight = lerpColor(palette.ridges[3], palette.skyHorizon, 0.28);
  const doorColor = lerpColor(palette.ridges[5], '#181014', 0.5);

  // 1. Stone Foundation Plinth
  for (let dy = 0; dy < plinthH; dy++) {
    const py = baseY - dy;
    const hw = baseHalfW + 1;
    for (let dx = -hw; dx <= hw; dx++) {
      const isLitSide = lightOnLeft ? dx < -hw * 0.25 : dx > hw * 0.25;
      const isShadeSide = lightOnLeft ? dx > hw * 0.3 : dx < -hw * 0.3;
      const brickMortar = ((dx + dy) & 1) === 0 && dy > 0;
      const col = isLitSide
        ? stoneLit
        : isShadeSide
          ? stoneDark
          : brickMortar
            ? stoneDark
            : stoneMid;
      canvas.set(lhX + dx, py, col);
    }
  }

  // 2. Tapered Striped Tower Shaft (5 classic alternating red & white horizontal bands)
  const stripeCount = 5;
  const shaftStartY = baseY - plinthH;
  const shaftH = Math.max(10, shaftStartY - galleryY);

  for (let y = galleryY + 1; y <= shaftStartY; y++) {
    const progress = (shaftStartY - y) / Math.max(1, shaftH); // 0 = bottom, 1 = top
    const hw = Math.max(topHalfW, Math.round(baseHalfW + (topHalfW - baseHalfW) * progress));
    const bandIdx = Math.min(stripeCount - 1, Math.floor(progress * stripeCount));
    const isRedBand = bandIdx % 2 === 1; // white-red-white-red-white or red-white-red

    const cLit = isRedBand ? redLit : whiteLit;
    const cMid = isRedBand ? redMid : whiteMid;
    const cShade = isRedBand ? redShade : whiteShade;

    for (let dx = -hw; dx <= hw; dx++) {
      const u = dx / Math.max(1, hw); // -1..1
      const litCoord = lightOnLeft ? -u : u;

      let col: string;
      if (litCoord > 0.32) {
        col = cLit;
      } else if (litCoord < -0.32) {
        col = cShade;
      } else {
        col = cMid;
      }
      canvas.set(lhX + dx, y, col);
    }
  }

  // 3. Arched Doorway at base + vertically aligned tower windows
  const doorH = Math.max(2, Math.round(plinthH * 1.15));
  for (let dy = 0; dy < doorH; dy++) {
    canvas.set(lhX, baseY - dy, doorColor);
    if (baseHalfW >= 5) {
      canvas.set(lhX - 1, baseY - dy, doorColor);
    }
  }

  const winGlow = nightFactor > 0.22 ? palette.accentLight : ironDark;
  const windowFracs = [0.28, 0.56, 0.8];
  for (const f of windowFracs) {
    const wy = Math.round(shaftStartY - shaftH * f);
    if (wy > galleryY + 2 && wy < shaftStartY - 2) {
      canvas.set(lhX, wy, winGlow);
      if (towerH >= 32) {
        canvas.set(lhX, wy - 1, winGlow);
      }
    }
  }

  // 4. Overhanging Gallery Balcony Deck & Railing
  const deckHW = topHalfW + 2;
  // Underside corbel shadow
  for (let dx = -(deckHW - 1); dx <= deckHW - 1; dx++) {
    canvas.set(lhX + dx, galleryY + 1, ironDark);
  }
  // Main deck slab
  for (let dx = -deckHW; dx <= deckHW; dx++) {
    canvas.set(lhX + dx, galleryY, dx === -deckHW || dx === deckHW ? ironHighlight : ironDark);
  }
  // Balcony railing posts & top bar
  const railTopY = galleryY - 2;
  for (let dx = -deckHW; dx <= deckHW; dx++) {
    canvas.set(lhX + dx, railTopY, ironDark);
    if (Math.abs(dx) === deckHW || dx % 2 === 0) {
      canvas.set(lhX + dx, galleryY - 1, ironDark);
    }
  }

  // 5. Glass Lantern Room with Glowing Beacon Core
  const lanternH = Math.max(3, Math.round(towerH * 0.14));
  const lanternHW = Math.max(1, topHalfW - 1);
  const lanternBottomY = galleryY - 1;
  const lanternTopY = lanternBottomY - lanternH + 1;
  const beaconCoreY = Math.round((lanternBottomY + lanternTopY) / 2);

  const glassBright = '#fffef2';
  const glassGlow = palette.accentLight;
  const glassEdge = lerpColor(palette.accentLight, palette.celestialGlow, 0.45);

  for (let y = lanternTopY; y <= lanternBottomY; y++) {
    for (let dx = -lanternHW; dx <= lanternHW; dx++) {
      const isOuterMullion = Math.abs(dx) === lanternHW && lanternHW >= 2;
      if (isOuterMullion) {
        canvas.set(lhX + dx, y, ironDark);
      } else if (dx === 0 && y === beaconCoreY) {
        canvas.set(lhX + dx, y, glassBright);
      } else if (Math.abs(dx) <= 1 && Math.abs(y - beaconCoreY) <= 1) {
        canvas.set(lhX + dx, y, nightFactor > 0.2 ? glassBright : glassGlow);
      } else {
        canvas.set(lhX + dx, y, nightFactor > 0.2 ? glassGlow : glassEdge);
      }
    }
  }

  // 6. Conical Roof Cap & Finial Spire
  const roofBaseY = lanternTopY - 1;
  const roofH = Math.max(3, Math.round(lanternHW + 2));
  for (let ry = 0; ry < roofH; ry++) {
    const py = roofBaseY - ry;
    const hw = Math.max(0, Math.round((lanternHW + 1) * (1 - ry / roofH)));
    for (let dx = -hw; dx <= hw; dx++) {
      const isLit = lightOnLeft ? dx < 0 : dx > 0;
      canvas.set(lhX + dx, py, isLit ? redLit : dx === 0 ? redMid : redShade);
    }
  }
  // Tiny lightning rod / spire finial
  const spireTopY = roofBaseY - roofH;
  canvas.set(lhX, spireTopY, ironHighlight);
  if (towerH >= 28) {
    canvas.set(lhX, spireTopY - 1, ironDark);
  }

  return {
    x: lhX,
    y: beaconCoreY,
    lanternRadius: Math.max(2, lanternHW + 1),
  };
}

/**
 * Renders a crisp pixel-stepped translucent rotating light beam cone sweeping across the dusk/night sky.
 */
function buildLightBeamOverlay(
  cols: number,
  rows: number,
  beacon: LighthouseBeacon,
  palette: ColorPalette,
  nightFactor: number,
  rng: () => number,
): string {
  if (nightFactor <= 0.25) return '';

  const beamStrength = clamp((nightFactor - 0.25) / 0.75, 0, 1);
  const beamCanvasInner = new PixelCanvas(cols, rows);
  const beamCanvasOuter = new PixelCanvas(cols, rows);

  const beamColorInner = lerpColor('#fffef0', palette.accentLight, 0.45);
  const beamColorOuter = palette.accentLight;

  // Sweep primarily toward the wider open side of the sky
  const primaryDir = beacon.x > cols * 0.5 ? -1 : 1;
  const primarySlope = randomRange(rng, -0.18, -0.05); // gently angled upward into the night sky
  const secondarySlope = -primarySlope * 0.65;
  const primaryLen = Math.round(cols * 0.58);
  const secondaryLen = Math.round(cols * 0.3);

  const paintCone = (dir: number, slope: number, maxDist: number, spreadRate: number) => {
    for (let step = beacon.lanternRadius; step <= maxDist; step++) {
      const px = beacon.x + dir * step;
      if (px < 0 || px >= cols) break;

      const t = step / maxDist; // 0..1 along beam
      const centerY = beacon.y + step * slope;
      const halfH = 1.1 + step * spreadRate;

      const y0 = Math.max(0, Math.floor(centerY - halfH));
      const y1 = Math.min(rows - 1, Math.ceil(centerY + halfH));

      for (let py = y0; py <= y1; py++) {
        const vDist = Math.abs(py - centerY) / Math.max(1, halfH);
        const falloff = (1 - t * 0.88) * (1 - vDist * 0.78);
        if (falloff <= 0.08) continue;

        if (vDist < 0.44 && t < 0.72) {
          if (falloff + 0.15 > bayerThreshold(px, py)) {
            beamCanvasInner.set(px, py, beamColorInner);
          }
        } else if (falloff > bayerThreshold(px, py) * 0.92) {
          beamCanvasOuter.set(px, py, beamColorOuter);
        }
      }
    }
  };

  paintCone(primaryDir, primarySlope, primaryLen, 0.16);
  paintCone(-primaryDir, secondarySlope, secondaryLen, 0.14);

  // Subtle dithered beacon aura right around the lantern room
  const auraR = beacon.lanternRadius * 2.6;
  for (let dy = -Math.ceil(auraR); dy <= Math.ceil(auraR); dy++) {
    for (let dx = -Math.ceil(auraR); dx <= Math.ceil(auraR); dx++) {
      const dist = Math.hypot(dx, dy);
      if (dist > auraR || dist < beacon.lanternRadius * 0.7) continue;
      const px = beacon.x + dx;
      const py = beacon.y + dy;
      const f = 1 - dist / auraR;
      if (f > bayerThreshold(px, py) * 0.9) {
        beamCanvasInner.set(px, py, beamColorInner);
      }
    }
  }

  const innerOp = clamp(0.18 + beamStrength * 0.24, 0.12, 0.42);
  const outerOp = clamp(0.08 + beamStrength * 0.14, 0.06, 0.22);

  return `<g class="pl-light-beam">${beamCanvasOuter.toSvgRects(outerOp)}${beamCanvasInner.toSvgRects(innerOp)}</g>`;
}

function drawPixelBirds(
  canvas: PixelCanvas,
  horizonY: number,
  lhX: number,
  rng: () => number,
  palette: ColorPalette,
  nightFactor: number,
): void {
  const { cols } = canvas;
  const birdColor =
    nightFactor > 0.55
      ? lerpColor(palette.ridges[5], palette.skyTop, 0.35)
      : lerpColor(palette.ridges[5], '#121a28', 0.3);

  const flockCount = Math.round(randomRange(rng, 2, 4));
  for (let f = 0; f < flockCount; f++) {
    // Keep flocks gracefully framed in the sky
    const fx = Math.round(randomRange(rng, cols * 0.12, cols * 0.88));
    const fy = Math.round(randomRange(rng, horizonY * 0.16, horizonY * 0.58));
    if (Math.abs(fx - lhX) < 10 && fy > horizonY * 0.42) continue;

    const count = Math.round(randomRange(rng, 2, 4));
    for (let b = 0; b < count; b++) {
      const bx = fx + Math.round(randomRange(rng, -9, 9));
      const by = fy + Math.round(randomRange(rng, -4, 4));
      const wide = rng() > 0.55 && cols >= 120;

      if (wide) {
        // 5x2 crisp coastal gull silhouette
        canvas.set(bx - 2, by - 1, birdColor);
        canvas.set(bx - 1, by - 1, birdColor);
        canvas.set(bx, by, birdColor);
        canvas.set(bx + 1, by - 1, birdColor);
        canvas.set(bx + 2, by - 1, birdColor);
      } else {
        // 3x2 tiny V-shaped pixel bird
        canvas.set(bx - 1, by - 1, birdColor);
        canvas.set(bx, by, birdColor);
        canvas.set(bx + 1, by - 1, birdColor);
      }
    }
  }
}

function buildPixelWeatherOverlay(
  cols: number,
  rows: number,
  horizonY: number,
  lhX: number,
  rng: () => number,
  palette: ColorPalette,
  weather: SceneConfig['weather'],
  mistIntensity: number,
): string {
  const parts: string[] = [];

  // 1. Ordered Bayer-dithered pixel mist band along the horizon
  const effectiveMist = weather === 'mist' ? Math.max(0.65, mistIntensity) : mistIntensity * 0.45;
  if (effectiveMist > 0.22) {
    const mistCanvas = new PixelCanvas(cols, rows);
    const mistCol = palette.mistColor;
    const bandTop = Math.max(0, horizonY - Math.round(rows * 0.14));
    const bandBot = Math.min(rows - 1, horizonY + Math.round(rows * 0.08));

    for (let y = bandTop; y <= bandBot; y++) {
      const distFromHorizon = Math.abs(y - horizonY) / Math.max(1, bandBot - bandTop);
      const strength = (1 - distFromHorizon * 1.45) * effectiveMist * 0.72;
      if (strength <= 0.04) continue;
      for (let x = 0; x < cols; x++) {
        if (strength > bayerThreshold(x, y)) {
          mistCanvas.set(x, y, mistCol);
        }
      }
    }
    parts.push(`<g class="pl-mist">${mistCanvas.toSvgRects(0.36)}</g>`);
  }

  // 2. Crisp diagonal pixel rain drops (rain & storm)
  if (weather === 'rain' || weather === 'storm') {
    const rainCanvas = new PixelCanvas(cols, rows);
    const dropColor = lerpColor(palette.skyHorizon, '#dce9ff', 0.55);
    const dropCount = Math.round((cols * rows) / (weather === 'storm' ? 75 : 115));

    for (let i = 0; i < dropCount; i++) {
      const rx = Math.floor(rng() * cols);
      const ry = Math.floor(rng() * rows);
      const len =
        weather === 'storm'
          ? Math.round(randomRange(rng, 3, 5))
          : Math.round(randomRange(rng, 2, 4));
      for (let k = 0; k < len; k++) {
        rainCanvas.set(rx - Math.floor(k * 0.5), ry + k, dropColor);
      }
    }
    parts.push(
      `<g class="pl-rain">${rainCanvas.toSvgRects(weather === 'storm' ? 0.52 : 0.42)}</g>`,
    );
  }

  // 3. Pixel lightning bolt (storm)
  if (weather === 'storm') {
    const boltCanvas = new PixelCanvas(cols, rows);
    const boltGlowCanvas = new PixelCanvas(cols, rows);
    const boltCore = '#ffffff';
    const boltGlow = lerpColor(palette.celestial, '#b8d8ff', 0.5);

    const startSide =
      lhX > cols * 0.5 ? randomRange(rng, 0.14, 0.34) : randomRange(rng, 0.66, 0.86);
    let bx = Math.round(cols * startSide);
    const startY = Math.max(2, Math.round(horizonY * 0.08));
    const endY = horizonY + 1;

    for (let y = startY; y <= endY; y++) {
      boltCanvas.set(bx, y, boltCore);
      boltGlowCanvas.set(bx - 1, y, boltGlow);
      boltGlowCanvas.set(bx + 1, y, boltGlow);

      // Occasional forked branch
      if (y === Math.round((startY + endY) * 0.48)) {
        let fx = bx;
        const fDir = rng() > 0.5 ? 1 : -1;
        for (let fy = y; fy < Math.min(endY - 2, y + 10); fy++) {
          fx += rng() > 0.4 ? fDir : 0;
          boltGlowCanvas.set(fx, fy, boltGlow);
        }
      }

      const stepRoll = rng();
      if (stepRoll > 0.62) bx += 1;
      else if (stepRoll < 0.32) bx -= 1;
    }

    parts.push(
      `<g class="pl-lightning">${boltGlowCanvas.toSvgRects(0.42)}${boltCanvas.toSvgRects(0.95)}</g>`,
    );
  }

  // 4. Drifting crisp pixel snowflakes (snow)
  if (weather === 'snow') {
    const snowCanvas = new PixelCanvas(cols, rows);
    const snowBright = '#ffffff';
    const snowSoft = lerpColor('#eef6ff', palette.skyHorizon, 0.35);
    const flakeCount = Math.round((cols * rows) / 105);

    for (let i = 0; i < flakeCount; i++) {
      const sx = Math.floor(rng() * cols);
      const sy = Math.floor(rng() * rows);
      const big = rng() > 0.84 && cols >= 120;
      const col = rng() > 0.4 ? snowBright : snowSoft;
      snowCanvas.set(sx, sy, col);
      if (big) {
        snowCanvas.set(sx + 1, sy, snowSoft);
        snowCanvas.set(sx, sy + 1, snowSoft);
      }
    }
    parts.push(`<g class="pl-snow">${snowCanvas.toSvgRects(0.85)}</g>`);
  }

  return parts.join('');
}

/**
 * Generates a crisp, resolution-independent retro pixel-art coastal lighthouse SVG wallpaper.
 */
export function renderPixelLighthouseSvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  const rng = createRng(`${config.seed}|pixel-lighthouse|${config.pixelScale}`);
  const noise = createNoise1D(hashSeed(`${config.seed}|pl-noise`));

  const { cols, rows } = computePixelGrid(config.pixelScale, width, height);
  const canvas = new PixelCanvas(cols, rows);

  // Horizon line around 67% of the virtual grid height
  const horizonY = Math.round(rows * 0.67);

  // Centered lighthouse with subtle seed-based horizontal offset
  const lhX = Math.round(cols * randomRange(rng, 0.45, 0.55));

  // Position sun/moon opposite the lighthouse for classic rule-of-thirds balance
  const celestialOnLeft = lhX >= cols * 0.5;
  const celestialX = Math.round(
    celestialOnLeft ? cols * randomRange(rng, 0.2, 0.32) : cols * randomRange(rng, 0.68, 0.8),
  );
  // Subtle timeOfDay elevation arc
  const h = ((config.timeOfDay % 24) + 24) % 24;
  const arcPhase = isNight
    ? Math.sin(clamp(((h >= 19 ? h - 19 : h + 5) / 10) * Math.PI, 0.2, Math.PI - 0.2))
    : Math.sin(clamp(((h - 6) / 13) * Math.PI, 0.18, Math.PI - 0.18));
  const celestialY = Math.round(horizonY * (0.56 - arcPhase * 0.34));
  const celestialR = Math.max(3, Math.round(Math.min(cols, rows) * (isNight ? 0.068 : 0.082)));

  // 1. Dithered Retro Sky
  const skyRamp = buildSkyRamp(palette, config.weather, nightFactor);
  drawDitheredSky(canvas, horizonY, skyRamp);

  // 2. Crisp Pixel Stars
  if (config.showStars) {
    drawPixelStars(canvas, horizonY, rng, palette, nightFactor, config.weather);
  }

  // 3. Pixel Sun / Crescent Moon
  drawPixelCelestial(canvas, celestialX, celestialY, celestialR, palette, isNight, config.weather);

  // 4. Dithered Pixel Clouds
  if (config.showClouds) {
    drawPixelClouds(canvas, horizonY, rng, noise, palette, config.weather, nightFactor, celestialX);
  }

  // 5. Distant Coastal Headland Silhouette
  drawDistantHeadlands(canvas, horizonY, noise, palette, lhX, rng);

  // 6. Coastal Ocean, Wave Highlights & Celestial/Lantern Reflections
  drawPixelOcean(
    canvas,
    horizonY,
    rng,
    palette,
    celestialX,
    celestialR,
    lhX,
    nightFactor,
    config.weather,
  );

  // 7. Tiny Distant Pixel Sailboat
  if (config.showBoat) {
    drawPixelSailboat(canvas, horizonY, lhX, rng, palette, nightFactor);
  }

  // 8. Multi-Tone Rocky Reef Island & Sparkling Seafoam Waterline
  const reef = drawRockyReefIsland(canvas, horizonY, lhX, celestialX, noise, rng, palette);

  // 9. Cozy Coastal Keeper's Cottage beside the lighthouse
  if (reef.cottageX !== null) {
    drawKeepersCottage(canvas, reef.cottageX, reef.cottageGroundY, palette, nightFactor);
  }

  // 10. Iconic Tapered Striped Lighthouse & Glowing Lantern Room
  const beacon = drawStripedLighthouse(
    canvas,
    lhX,
    reef.plateauY + 1,
    celestialX,
    palette,
    nightFactor,
  );

  // 11. Crisp Pixel Seabirds
  if (config.showBirds) {
    drawPixelBirds(canvas, horizonY, lhX, rng, palette, nightFactor);
  }

  // 12. Rotating Translucent Pixel Light Beam Cone (dusk & night)
  const lightBeamSvg = buildLightBeamOverlay(cols, rows, beacon, palette, nightFactor, rng);

  // 13. Pixel Weather Overlay (rain, storm lightning, snow, dithered mist)
  const weatherSvg = buildPixelWeatherOverlay(
    cols,
    rows,
    horizonY,
    lhX,
    rng,
    palette,
    config.weather,
    config.mistIntensity,
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols} ${rows}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">
  <g class="pl-scene">${canvas.toSvgRects()}</g>
  ${lightBeamSvg}
  ${weatherSvg}
</svg>`;
}

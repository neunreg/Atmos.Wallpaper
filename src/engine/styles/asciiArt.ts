import type { AsciiCharset, AsciiDensity, ColorPalette, SceneConfig } from '../../types/scene';
import { hexToRgb, lerpColor, rgbToHex } from '../palettes';
import { createNoise1D, createRng, fbm1D, hashSeed } from '../prng';

const DENSITY_COLS: Record<AsciiDensity, number> = {
  compact: 76,
  balanced: 112,
  detailed: 148,
};

const CHARSET_RAMPS: Record<AsciiCharset, string> = {
  classic: ' .:-=+*#%@',
  blocks: ' ░▒▓█',
  matrix: ' .·:;|/+*01#$@',
};

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sampleRamp(ramp: string, t: number): string {
  const idx = Math.round(clamp(t, 0, 1) * (ramp.length - 1));
  return ramp[idx] ?? ' ';
}

/**
 * Ensures phosphor terminal characters stay legible against the deep terminal canvas
 * even when paired with dark night palettes.
 */
function ensureMinLuminance(hex: string, minLum: number, tintHex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum >= minLum) return hex;
  const boost = clamp((minLum - lum) / Math.max(0.15, 1 - lum), 0, 0.75);
  const lifted = lerpColor(hex, tintHex, boost * 0.65);
  const lRgb = hexToRgb(lifted);
  const gain = 1 + boost * 0.55;
  return rgbToHex({
    r: lRgb.r * gain,
    g: lRgb.g * gain,
    b: lRgb.b * gain,
  });
}

function hashCell(col: number, row: number, seed: number): number {
  let h = (col * 374761393 + row * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function formatTime24(hours: number): string {
  const normalized = ((hours % 24) + 24) % 24;
  const totalMinutes = Math.round(normalized * 60) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, '0');
  const mm = (totalMinutes % 60).toString().padStart(2, '0');
  return `${hh}:${mm}`;
}

export function renderAsciiArtSvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  const baseSeed = hashSeed(`${config.seed}-ascii`);
  const rng = createRng(baseSeed);

  const aspect = width / Math.max(1, height);
  const baseCols = DENSITY_COLS[config.asciiDensity] ?? DENSITY_COLS.balanced;
  const aspectColScale = clamp(Math.sqrt(aspect / (16 / 9)), 0.68, 1.55);
  const cols = Math.round(baseCols * aspectColScale);
  const cellW = width / cols;
  const cellH = cellW * 1.72;
  const rows = Math.ceil(height / cellH);
  // Slight column overscan guarantees edge-to-edge coverage across monospace font metrics
  // (e.g. Consolas 0.55em vs Courier New 0.60em), cleanly clipped by the SVG viewBox.
  const renderCols = Math.ceil(cols * 1.09);
  const fontSize = cellW * 1.68;

  const charset = config.asciiCharset ?? 'classic';
  const ramp = CHARSET_RAMPS[charset] ?? CHARSET_RAMPS.classic;
  const isBlocks = charset === 'blocks';
  const isMatrix = charset === 'matrix';

  // Deep terminal canvas tinted by palette.ridges[5] & #05090e
  const bgDeep = lerpColor('#05090e', palette.ridges[5], 0.34);
  const bgEdge = lerpColor('#020408', palette.ridges[5], 0.16);
  const phosphorTint = lerpColor(palette.celestialGlow, palette.skyHorizon, 0.45);

  // Celestial sun/moon position driven by timeOfDay + subtle seed offset
  const hour = ((config.timeOfDay % 24) + 24) % 24;
  const dayProgress = clamp((hour - 5.5) / 14, 0, 1);
  const nightProgress = hour >= 19.5 ? (hour - 19.5) / 10 : (hour + 4.5) / 10;
  const arcT = isNight ? clamp(nightProgress, 0.08, 0.92) : clamp(dayProgress, 0.08, 0.92);
  const celestialCx = clamp(0.18 + arcT * 0.64 + (rng() - 0.5) * 0.08, 0.16, 0.84);
  const celestialCy = clamp(0.42 - Math.sin(arcT * Math.PI) * 0.24, 0.15, 0.4);
  const celestialRadius = (isNight ? 0.072 : 0.088) * clamp(aspect, 0.58, 1.0);

  // Prepare grid buffers
  const totalCells = rows * renderCols;
  const chars = new Array<string>(totalCells).fill(' ');
  const colors = new Array<string>(totalCells).fill(bgDeep);

  const setCell = (col: number, row: number, ch: string, color: string) => {
    if (col < 0 || col >= renderCols || row < 0 || row >= rows) return;
    const idx = row * renderCols + col;
    chars[idx] = ch;
    colors[idx] = color;
  };

  // Precompute procedural noise fields
  const cloudNoiseA = createNoise1D(baseSeed + 101);
  const cloudNoiseB = createNoise1D(baseSeed + 211);
  const textureNoise = createNoise1D(baseSeed + 307);
  const waterNoise = createNoise1D(baseSeed + 409);
  const pineNoise = createNoise1D(baseSeed + 521);

  // Precompute ridge layers (4..6)
  const ridgeCount = clamp(Math.round(config.ridgeCount), 4, 6);
  const ridgeHeights: number[][] = [];
  const ridgeColors: string[] = [];
  const ridgeCrestColors: string[] = [];

  for (let layer = 0; layer < ridgeCount; layer += 1) {
    const t = ridgeCount === 1 ? 0 : layer / (ridgeCount - 1);
    const paletteIdx = Math.min(5, Math.round(t * 5));
    const rawColor = palette.ridges[paletteIdx] ?? palette.ridges[5];
    const minLum = 0.16 + (1 - t) * 0.14;
    const baseColor = ensureMinLuminance(rawColor, minLum, phosphorTint);
    const crestColor = lerpColor(
      ensureMinLuminance(rawColor, minLum + 0.18, palette.celestialGlow),
      palette.celestialGlow,
      0.28 + (1 - t) * 0.22,
    );

    ridgeColors.push(baseColor);
    ridgeCrestColors.push(crestColor);

    const layerNoise = createNoise1D(baseSeed + 1009 + layer * 197);
    const baseLine = 0.43 + t * 0.34;
    const amp = (0.17 - t * 0.055) * (0.85 + rng() * 0.3);
    const freq = 2.1 + layer * 0.65;
    const phase = rng() * 64;

    const heights = new Array<number>(renderCols);
    for (let col = 0; col < renderCols; col += 1) {
      const u = col / cols;
      const n = fbm1D(layerNoise, u * freq + phase, 4, 2.05, 0.48);
      // Subtle valley framing so foreground ridges dip gently toward center
      const valleyDip = t > 0.55 ? Math.cos((u - 0.5) * Math.PI) * 0.045 * t : 0;
      heights[col] = clamp(baseLine + (0.5 - n) * amp + valleyDip, 0.24, 0.88);
    }
    ridgeHeights.push(heights);
  }

  // Horizon / water band starts around bottom ~18%
  const waterStartV = 0.82;

  // Color helpers for sky, stars, clouds, mist, water
  const skyDimColor = ensureMinLuminance(
    lerpColor(bgDeep, palette.skyMid, 0.52),
    0.16,
    palette.skyHorizon,
  );
  const skyHorizonColor = ensureMinLuminance(
    lerpColor(palette.skyMid, palette.skyHorizon, 0.55),
    0.26,
    palette.celestialGlow,
  );
  const starBrightColor = ensureMinLuminance(palette.celestial, 0.72, '#ffffff');
  const starMidColor = ensureMinLuminance(
    lerpColor(palette.skyHorizon, palette.celestial, 0.6),
    0.45,
    palette.celestialGlow,
  );
  const celestialCoreColor = ensureMinLuminance(palette.celestial, 0.8, '#ffffff');
  const celestialHaloColor = ensureMinLuminance(palette.celestialGlow, 0.52, palette.celestial);
  const celestialOuterColor = ensureMinLuminance(
    lerpColor(bgDeep, palette.celestialGlow, 0.58),
    0.26,
    palette.celestialGlow,
  );
  const cloudColor = ensureMinLuminance(
    lerpColor(palette.skyMid, palette.mistColor, 0.68),
    0.34,
    palette.mistColor,
  );
  const mistTextColor = ensureMinLuminance(
    lerpColor(palette.ridges[0], palette.mistColor, 0.62),
    0.34,
    palette.mistColor,
  );
  const waterBaseColor = ensureMinLuminance(
    lerpColor(palette.ridges[3], palette.skyMid, 0.48),
    0.22,
    palette.mistColor,
  );
  const pineColor = ensureMinLuminance(
    lerpColor(palette.ridges[5], palette.ridges[3], 0.42),
    0.18,
    phosphorTint,
  );
  const pineHighlightColor = lerpColor(pineColor, palette.celestialGlow, 0.35);

  const cloudCoverageBoost =
    config.weather === 'overcast'
      ? 0.22
      : config.weather === 'rain' || config.weather === 'storm'
        ? 0.18
        : config.weather === 'snow' || config.weather === 'mist'
          ? 0.1
          : 0;

  // PASS 1: Sky dither, stars, celestial sun/moon, and clouds
  for (let row = 0; row < rows; row += 1) {
    const v = (row + 0.5) / rows;
    for (let col = 0; col < renderCols; col += 1) {
      const u = (col + 0.5) / cols;
      const cellRand = hashCell(col, row, baseSeed + 17);

      // Subtle atmospheric horizon dither in the lower sky
      if (v > 0.28 && v < 0.62) {
        const horizonBand = Math.exp(-Math.pow((v - 0.46) / 0.14, 2));
        if (cellRand < horizonBand * 0.18) {
          const ch = isBlocks ? '░' : isMatrix ? '·' : '.';
          setCell(col, row, ch, horizonBand > 0.65 ? skyHorizonColor : skyDimColor);
        }
      }

      // 1. Stars (when nightFactor > 0.15 and showStars)
      if (config.showStars && nightFactor > 0.15 && v < 0.58) {
        const starThreshold = 0.036 * nightFactor * (1 - v * 1.15);
        if (cellRand < starThreshold) {
          const sparkle = hashCell(col, row, baseSeed + 43);
          const ch = isBlocks
            ? sparkle > 0.8
              ? '▒'
              : '░'
            : sparkle > 0.86
              ? '*'
              : sparkle > 0.58
                ? '+'
                : isMatrix
                  ? '·'
                  : '.';
          const color = sparkle > 0.72 ? starBrightColor : starMidColor;
          setCell(col, row, ch, color);
        }
      }

      // 2. Celestial Sun/Moon disc + soft radial halo
      const dx = (u - celestialCx) * aspect;
      const dy = v - celestialCy;
      const dist = Math.hypot(dx, dy);

      if (dist <= celestialRadius * 3.1) {
        const norm = dist / celestialRadius;
        if (norm <= 1.0) {
          // Crisp core disc
          const coreT = clamp(1 - norm * 0.42, 0.55, 1);
          const ch = isBlocks
            ? norm < 0.72
              ? '█'
              : '▓'
            : isMatrix
              ? norm < 0.55
                ? '@'
                : norm < 0.82
                  ? '#'
                  : cellRand > 0.5
                    ? '0'
                    : '1'
              : norm < 0.58
                ? '@'
                : norm < 0.84
                  ? '#'
                  : sampleRamp(ramp, coreT);
          setCell(col, row, ch, celestialCoreColor);
        } else if (norm <= 1.85) {
          // Inner halo ring
          const ringT = 1 - (norm - 1.0) / 0.85;
          if (ringT > 0.35 || cellRand < ringT * 1.15) {
            const ch = isBlocks
              ? ringT > 0.55
                ? '▓'
                : '▒'
              : ringT > 0.65
                ? '*'
                : ringT > 0.32
                  ? '+'
                  : ':';
            setCell(col, row, ch, celestialHaloColor);
          }
        } else {
          // Outer phosphor glow
          const outerT = 1 - (norm - 1.85) / 1.25;
          if (cellRand < outerT * 0.52) {
            const ch = isBlocks ? '░' : isMatrix ? '·' : norm < 2.35 ? ':' : '.';
            setCell(col, row, ch, celestialOuterColor);
          }
        }
      }

      // 3. Drifting ASCII Clouds
      if (config.showClouds && v >= 0.08 && v <= 0.52) {
        const bandWeight = Math.sin(clamp((v - 0.08) / 0.44, 0, 1) * Math.PI);
        const c1 = fbm1D(cloudNoiseA, u * 3.2 + row * 0.27, 3, 2.0, 0.5);
        const c2 = cloudNoiseB(u * 6.5 - row * 0.42);
        const density = c1 * 0.72 + c2 * 0.28 + cloudCoverageBoost;
        const threshold = 0.69 - bandWeight * 0.1;

        if (density > threshold) {
          const strength = clamp((density - threshold) / 0.26, 0, 1);
          // Let bright celestial core shine through thin clouds
          if (dist > celestialRadius * 1.12 || strength > 0.68) {
            const ch = isBlocks
              ? strength > 0.6
                ? '▒'
                : '░'
              : strength > 0.72
                ? '='
                : strength > 0.42
                  ? '~'
                  : '-';
            const colBlend = lerpColor(skyDimColor, cloudColor, 0.45 + strength * 0.55);
            setCell(col, row, ch, colBlend);
          }
        }
      }
    }
  }

  // PASS 2: Layered Procedural Mountain Ridges (back to front)
  const mistFactor = clamp(config.mistIntensity + (config.weather === 'mist' ? 0.3 : 0), 0, 1);

  for (let layer = 0; layer < ridgeCount; layer += 1) {
    const heights = ridgeHeights[layer];
    const baseColor = ridgeColors[layer];
    const crestColor = ridgeCrestColors[layer];
    const depthRatio = ridgeCount === 1 ? 1 : layer / (ridgeCount - 1);
    const layerMist = mistFactor * (0.85 - depthRatio * 0.45);

    for (let col = 0; col < renderCols; col += 1) {
      const crestV = heights[col];
      const crestRow = Math.floor(crestV * rows);
      const leftV = heights[Math.max(0, col - 1)];
      const rightV = heights[Math.min(renderCols - 1, col + 1)];
      const slope = rightV - leftV;

      for (let row = crestRow; row < rows; row += 1) {
        const v = (row + 0.5) / rows;
        if (v >= waterStartV && layer < ridgeCount - 1) continue;

        const rowsBelow = row - crestRow;
        const maxSpan = Math.max(4, (waterStartV - crestV) * rows);
        const relDepth = clamp(rowsBelow / maxSpan, 0, 1);

        if (rowsBelow === 0) {
          // Crisp ASCII ridge crest contour
          let ch: string;
          if (isBlocks) {
            ch = '▓';
          } else if (slope < -0.014) {
            ch = '/';
          } else if (slope > 0.014) {
            ch = '\\';
          } else if (crestV < leftV && crestV < rightV) {
            ch = '^';
          } else {
            ch = isMatrix ? '#' : '^';
          }
          setCell(col, row, ch, crestColor);
        } else {
          // Interior ridge shading + atmospheric mist fade toward base
          const u = (col + 0.5) / cols;
          const tex = textureNoise(u * 14 + row * 1.3 + layer * 19.7);
          const shade = clamp(
            (0.86 - relDepth * 0.46) * (0.75 + depthRatio * 0.25) +
              (tex - 0.5) * 0.24 -
              relDepth * layerMist * 0.55,
            0.08,
            0.96,
          );

          const ch = sampleRamp(ramp, shade);
          const mistBlend = clamp(relDepth * layerMist * 0.85, 0, 0.82);
          const cellColor =
            mistBlend > 0.05 ? lerpColor(baseColor, mistTextColor, mistBlend) : baseColor;
          setCell(col, row, ch, cellColor);
        }
      }
    }
  }

  // PASS 3: Foreground Water Reflection & Shoreline Pine Silhouettes (bottom ~18%)
  const waterStartRow = Math.floor(waterStartV * rows);

  for (let row = waterStartRow; row < rows; row += 1) {
    const waterT = clamp((row - waterStartRow) / Math.max(1, rows - waterStartRow), 0, 1);
    for (let col = 0; col < renderCols; col += 1) {
      const u = (col + 0.5) / cols;
      const ripple = waterNoise(u * 18 + row * 2.7);
      const cellRand = hashCell(col, row, baseSeed + 701);

      // Vertical sun/moon reflection column in the water
      const reflectSpread = 0.055 + waterT * 0.095;
      const distToAxis = Math.abs(u - celestialCx);
      const inReflection = distToAxis < reflectSpread;

      if (inReflection) {
        const intensity = (1 - distToAxis / reflectSpread) * (1 - waterT * 0.35);
        if (ripple + intensity * 0.55 > 0.62) {
          const ch = isBlocks
            ? intensity > 0.55
              ? '▓'
              : '▒'
            : intensity > 0.62
              ? '='
              : intensity > 0.34
                ? '~'
                : '-';
          const color = lerpColor(celestialHaloColor, celestialCoreColor, clamp(intensity, 0, 1));
          setCell(col, row, ch, color);
          continue;
        }
      }

      // Subtle dark shoreline water ripples
      if (row === waterStartRow) {
        const ch = isBlocks ? '░' : ripple > 0.5 ? '-' : '~';
        setCell(col, row, ch, lerpColor(waterBaseColor, mistTextColor, 0.45));
      } else if (ripple > 0.32 || cellRand < 0.35) {
        const ch = isBlocks
          ? ripple > 0.68
            ? '▒'
            : '░'
          : ripple > 0.72
            ? '='
            : ripple > 0.48
              ? '~'
              : ripple > 0.28
                ? '-'
                : '.';
        const color = lerpColor(bgDeep, waterBaseColor, 0.45 + (1 - waterT) * 0.45);
        setCell(col, row, ch, color);
      } else {
        setCell(col, row, ' ', bgDeep);
      }
    }
  }

  // Foreground ASCII pine silhouettes flanking left & right banks (driven by treeDensity)
  const treeDensity = clamp(config.treeDensity, 0, 1);
  if (treeDensity > 0.08) {
    const pineStep = Math.max(2, Math.round(5 - treeDensity * 3));
    for (let col = 1; col < renderCols - 1; col += pineStep) {
      const u = (col + 0.5) / cols;
      // Leave a scenic clearing near the celestial water reflection when showRiver is on
      const edgeAffinity = Math.abs(u - 0.5) * 2;
      const clearingMask = config.showRiver ? edgeAffinity > 0.32 : edgeAffinity > 0.14;
      if (!clearingMask) continue;

      const prob = pineNoise(u * 23 + 7.3) * (0.45 + edgeAffinity * 0.55);
      if (prob < 0.52 - treeDensity * 0.32) continue;

      const treeH = Math.max(
        3,
        Math.round((3 + hashCell(col, 1, baseSeed + 911) * 5) * (0.65 + edgeAffinity * 0.45)),
      );
      const baseRow = clamp(
        waterStartRow + Math.floor(hashCell(col, 2, baseSeed + 919) * 3),
        waterStartRow,
        rows - 1,
      );
      const topRow = Math.max(1, baseRow - treeH);

      for (let r = topRow; r <= baseRow; r += 1) {
        const rel = r - topRow;
        if (rel === 0) {
          setCell(col, r, isBlocks ? '▓' : '^', pineHighlightColor);
        } else if (r === baseRow) {
          setCell(col, r, isBlocks ? '█' : '|', pineColor);
        } else {
          const halfW = Math.min(2, Math.ceil((rel / Math.max(1, treeH - 1)) * 1.8));
          for (let dx = -halfW; dx <= halfW; dx += 1) {
            const ch = isBlocks ? '█' : dx === 0 ? '|' : dx < 0 ? '/' : '\\';
            const c = Math.abs(dx) === halfW ? pineHighlightColor : pineColor;
            setCell(col + dx, r, ch, c);
          }
        }
      }
    }
  }

  // PASS 4: Weather Overlay (rain, snow, storm lightning, mist wisps)
  if (config.weather === 'rain' || config.weather === 'storm') {
    const rainColor = ensureMinLuminance(
      lerpColor(palette.mistColor, '#9fd8ff', 0.48),
      0.56,
      '#bfe4ff',
    );
    const rainDensity = config.weather === 'storm' ? 0.09 : 0.055;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < renderCols; col += 1) {
        const h = hashCell(col + row, row * 3, baseSeed + 1409);
        if (h < rainDensity) {
          const ch = h < rainDensity * 0.72 ? '/' : '|';
          setCell(col, row, ch, rainColor);
        }
      }
    }

    // Procedural storm lightning bolt(s)
    if (config.weather === 'storm') {
      const boltCount = cols >= 110 ? 2 : 1;
      const boltColor = ensureMinLuminance(palette.accentLight, 0.88, '#ffffff');
      const boltGlow = ensureMinLuminance(palette.celestialGlow, 0.65, '#ffffff');

      for (let b = 0; b < boltCount; b += 1) {
        let bx = Math.round(cols * (b === 0 ? 0.28 + rng() * 0.16 : 0.62 + rng() * 0.18));
        const startRow = Math.floor(rows * 0.06);
        const endRow = Math.floor(rows * (0.58 + rng() * 0.14));

        for (let r = startRow; r <= endRow; r += 1) {
          const stepRand = hashCell(bx, r, baseSeed + 1709 + b * 53);
          const step = stepRand < 0.36 ? -1 : stepRand > 0.64 ? 1 : 0;
          const ch = step < 0 ? '/' : step > 0 ? '\\' : '|';
          setCell(bx, r, ch, boltColor);
          if (bx - 1 >= 0 && hashCell(bx - 1, r, baseSeed + 1721) > 0.45) {
            setCell(bx - 1, r, ':', boltGlow);
          }
          if (bx + 1 < renderCols && hashCell(bx + 1, r, baseSeed + 1733) > 0.45) {
            setCell(bx + 1, r, ':', boltGlow);
          }
          bx = clamp(bx + step, 2, renderCols - 3);
        }
      }
    }
  } else if (config.weather === 'snow') {
    const snowColor = ensureMinLuminance(
      lerpColor(palette.mistColor, '#ffffff', 0.68),
      0.78,
      '#ffffff',
    );
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < renderCols; col += 1) {
        const h = hashCell(col, row, baseSeed + 1511);
        if (h < 0.048) {
          const ch = h < 0.015 ? '*' : h < 0.032 ? '·' : '.';
          setCell(col, row, ch, snowColor);
        }
      }
    }
  } else if (config.weather === 'mist') {
    for (let row = Math.floor(rows * 0.45); row < rows - 1; row += 1) {
      for (let col = 0; col < renderCols; col += 1) {
        const h = hashCell(col, row, baseSeed + 1607);
        if (h < 0.035) {
          setCell(col, row, isBlocks ? '░' : '~', mistTextColor);
        }
      }
    }
  }

  // PASS 5: Optimize into one <text> per row with contiguous same-color <tspan> runs
  const rowElements: string[] = [];
  const yOffset = fontSize * 0.86;

  for (let row = 0; row < rows; row += 1) {
    const rowStart = row * renderCols;

    // Trim trailing spaces on the row so empty tails emit zero markup
    let lastNonSpace = renderCols - 1;
    while (lastNonSpace >= 0 && chars[rowStart + lastNonSpace] === ' ') {
      lastNonSpace -= 1;
    }
    if (lastNonSpace < 0) continue;

    // Merge spaces into the active color run to minimize <tspan> count
    let activeColor = '';
    let runText = '';
    const tspans: string[] = [];

    for (let col = 0; col <= lastNonSpace; col += 1) {
      const ch = chars[rowStart + col];
      const color = colors[rowStart + col];

      if (ch === ' ') {
        runText += ' ';
        continue;
      }

      if (activeColor === '') {
        activeColor = color;
        runText += ch;
      } else if (color === activeColor) {
        runText += ch;
      } else {
        tspans.push(`<tspan fill="${activeColor}">${escapeXml(runText)}</tspan>`);
        activeColor = color;
        runText = ch;
      }
    }

    if (runText.length > 0 && activeColor !== '') {
      tspans.push(`<tspan fill="${activeColor}">${escapeXml(runText)}</tspan>`);
    }

    if (tspans.length > 0) {
      const y = (row * cellH + yOffset).toFixed(1);
      rowElements.push(`<text x="0" y="${y}" xml:space="preserve">${tspans.join('')}</text>`);
    }
  }

  // Minimal terminal status bar in the bottom-right corner
  const statusText = `[ ${config.seed} | ${formatTime24(config.timeOfDay)} | ${config.weather} ]`;
  const statusFontSize = Math.max(13, Math.round(Math.min(width, height) * 0.0155));
  const statusPadX = Math.round(statusFontSize * 0.9);
  const statusPadY = Math.round(statusFontSize * 0.45);
  const statusBoxW = Math.round(statusText.length * statusFontSize * 0.62 + statusPadX * 2);
  const statusBoxH = Math.round(statusFontSize + statusPadY * 2);
  const statusMargin = Math.round(Math.min(width, height) * 0.022);
  const statusX = Math.max(statusMargin, width - statusMargin - statusBoxW);
  const statusY = height - statusMargin - statusBoxH;
  const statusColor = ensureMinLuminance(palette.accentLight, 0.75, palette.celestial);
  const statusBorder = ensureMinLuminance(palette.celestialGlow, 0.42, palette.mistColor);

  const scanlinesDef = config.showScanlines
    ? `<pattern id="as-scanlines" width="4" height="4" patternUnits="userSpaceOnUse">
        <rect y="0" width="4" height="2" fill="#000000" fill-opacity="0.14"/>
      </pattern>`
    : '';

  const scanlinesLayer = config.showScanlines
    ? `<rect width="${width}" height="${height}" fill="url(#as-scanlines)"/>`
    : '';

  const grainOpacity = clamp(config.grainIntensity * 0.14, 0, 0.14);
  const grainDef =
    grainOpacity > 0.004
      ? `<filter id="as-grain" x="0%" y="0%" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${baseSeed % 997}" result="noise"/>
        <feColorMatrix type="saturate" values="0"/>
      </filter>`
      : '';
  const grainLayer =
    grainOpacity > 0.004
      ? `<rect width="${width}" height="${height}" filter="url(#as-grain)" opacity="${grainOpacity.toFixed(3)}"/>`
      : '';

  const glowCx = (celestialCx * 100).toFixed(1);
  const glowCy = (celestialCy * 100).toFixed(1);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" shape-rendering="geometricPrecision">
  <defs>
    <radialGradient id="as-phosphor-glow" cx="${glowCx}%" cy="${glowCy}%" r="68%">
      <stop offset="0%" stop-color="${palette.celestialGlow}" stop-opacity="0.20"/>
      <stop offset="42%" stop-color="${palette.skyMid}" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="${bgDeep}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="as-crt-vignette" cx="50%" cy="50%" r="72%">
      <stop offset="58%" stop-color="${bgDeep}" stop-opacity="0"/>
      <stop offset="100%" stop-color="${bgEdge}" stop-opacity="0.72"/>
    </radialGradient>
    ${scanlinesDef}
    ${grainDef}
  </defs>

  <rect width="${width}" height="${height}" fill="${bgDeep}"/>
  <rect width="${width}" height="${height}" fill="url(#as-phosphor-glow)"/>

  <g font-family="Consolas, 'Cascadia Mono', 'DejaVu Sans Mono', 'Courier New', monospace" font-size="${fontSize.toFixed(2)}">
    ${rowElements.join('\n    ')}
  </g>

  <rect width="${width}" height="${height}" fill="url(#as-crt-vignette)"/>
  ${scanlinesLayer}
  ${grainLayer}

  <g font-family="Consolas, 'Cascadia Mono', 'DejaVu Sans Mono', 'Courier New', monospace" font-size="${statusFontSize}">
    <rect x="${statusX}" y="${statusY}" width="${statusBoxW}" height="${statusBoxH}" rx="4" fill="${bgEdge}" fill-opacity="0.82" stroke="${statusBorder}" stroke-opacity="0.38" stroke-width="1"/>
    <text x="${statusX + statusPadX}" y="${statusY + statusPadY + Math.round(statusFontSize * 0.82)}" fill="${statusColor}" fill-opacity="0.92" xml:space="preserve">${escapeXml(statusText)}</text>
  </g>
</svg>`;
}

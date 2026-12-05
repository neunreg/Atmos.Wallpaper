import type { ColorPalette, SceneConfig } from '../../types/scene';
import { createRng, hashSeed, randomRange } from '../prng';

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Evaluates a cubic Bezier curve at parameter t in [0, 1].
 */
function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

/**
 * Finds the Y coordinate on a two-segment sweeping cubic Bezier hill for any X.
 */
interface FocalHillGeometry {
  path: string;
  crestX: number;
  crestY: number;
  sampleY: (x: number) => number;
}

function buildFocalHillGeometry(
  width: number,
  height: number,
  crestX: number,
  crestY: number,
  leftEdgeY: number,
  rightEdgeY: number,
): FocalHillGeometry {
  const x0 = -8;
  const x3 = width + 8;

  // Segment 1: left edge -> crest
  const s1p0x = x0;
  const s1p0y = leftEdgeY;
  const s1p1x = crestX * 0.34;
  const s1p1y = leftEdgeY - (leftEdgeY - crestY) * 0.45;
  const s1p2x = crestX * 0.72;
  const s1p2y = crestY;
  const s1p3x = crestX;
  const s1p3y = crestY;

  // Segment 2: crest -> right edge
  const s2p0x = crestX;
  const s2p0y = crestY;
  const s2p1x = crestX + (x3 - crestX) * 0.28;
  const s2p1y = crestY;
  const s2p2x = crestX + (x3 - crestX) * 0.64;
  const s2p2y = rightEdgeY - (rightEdgeY - crestY) * 0.32;
  const s2p3x = x3;
  const s2p3y = rightEdgeY;

  const path = [
    `M ${fmt(x0)} ${fmt(height + 8)}`,
    `L ${fmt(s1p0x)} ${fmt(s1p0y)}`,
    `C ${fmt(s1p1x)} ${fmt(s1p1y)}, ${fmt(s1p2x)} ${fmt(s1p2y)}, ${fmt(s1p3x)} ${fmt(s1p3y)}`,
    `C ${fmt(s2p1x)} ${fmt(s2p1y)}, ${fmt(s2p2x)} ${fmt(s2p2y)}, ${fmt(s2p3x)} ${fmt(s2p3y)}`,
    `L ${fmt(x3)} ${fmt(height + 8)}`,
    'Z',
  ].join(' ');

  const sampleSegmentY = (
    p0x: number,
    p1x: number,
    p2x: number,
    p3x: number,
    p0y: number,
    p1y: number,
    p2y: number,
    p3y: number,
    targetX: number,
  ): number => {
    let lo = 0;
    let hi = 1;
    for (let iter = 0; iter < 18; iter++) {
      const mid = (lo + hi) * 0.5;
      if (cubicAt(p0x, p1x, p2x, p3x, mid) < targetX) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const t = (lo + hi) * 0.5;
    return cubicAt(p0y, p1y, p2y, p3y, t);
  };

  const sampleY = (x: number): number => {
    const clampedX = clamp(x, x0, x3);
    if (clampedX <= crestX) {
      return sampleSegmentY(s1p0x, s1p1x, s1p2x, s1p3x, s1p0y, s1p1y, s1p2y, s1p3y, clampedX);
    }
    return sampleSegmentY(s2p0x, s2p1x, s2p2x, s2p3x, s2p0y, s2p1y, s2p2y, s2p3y, clampedX);
  };

  return { path, crestX, crestY, sampleY };
}

/**
 * Generates a crisp 4-point concave diamond star path.
 */
function diamondStarPath(cx: number, cy: number, outerR: number): string {
  const inner = outerR * 0.18;
  return [
    `M ${fmt(cx)} ${fmt(cy - outerR)}`,
    `Q ${fmt(cx + inner)} ${fmt(cy - inner)} ${fmt(cx + outerR)} ${fmt(cy)}`,
    `Q ${fmt(cx + inner)} ${fmt(cy + inner)} ${fmt(cx)} ${fmt(cy + outerR)}`,
    `Q ${fmt(cx - inner)} ${fmt(cy + inner)} ${fmt(cx - outerR)} ${fmt(cy)}`,
    `Q ${fmt(cx - inner)} ${fmt(cy - inner)} ${fmt(cx)} ${fmt(cy - outerR)}`,
    'Z',
  ].join(' ');
}

/**
 * Twinkling 4-point diamond stars + delicate tiny star dots across the upper sky.
 */
function buildStarsSvg(
  width: number,
  skyLimitY: number,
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
    nightFactor * (weather === 'mist' || weather === 'rain' || weather === 'snow' ? 0.36 : 1);
  if (visibility <= 0.06) return '';

  const dotCount = Math.round(72 + (width / 1920) * 52);
  const diamondCount = Math.round(14 + (width / 1920) * 10);
  const parts: string[] = [];

  for (let i = 0; i < dotCount; i++) {
    const x = rng() * width;
    const y = Math.pow(rng(), 1.2) * skyLimitY;
    const dist = Math.hypot(x - moonX, y - moonY);
    if (dist < moonR * 1.45) continue;

    const r = randomRange(rng, 0.7, 1.9) * unit;
    const fadeY = clamp(1 - y / (skyLimitY * 1.15), 0.15, 1);
    const op = visibility * fadeY * randomRange(rng, 0.3, 0.88);
    parts.push(
      `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="#fffdf4" opacity="${fmt(op)}" />`,
    );
  }

  for (let i = 0; i < diamondCount; i++) {
    const x = width * randomRange(rng, 0.04, 0.96);
    const y = skyLimitY * randomRange(rng, 0.06, 0.82);
    const dist = Math.hypot(x - moonX, y - moonY);
    if (dist < moonR * 1.85) continue;

    const outerR = randomRange(rng, 4.2, 9.8) * unit;
    const op = visibility * randomRange(rng, 0.48, 0.94);
    parts.push(`<path d="${diamondStarPath(x, y, outerR)}" fill="#ffffff" opacity="${fmt(op)}" />`);
  }

  return `<g class="wm-stars">${parts.join('')}</g>`;
}

/**
 * Crisp diagonal shooting star with tapered linear-gradient tail and sparkling tip.
 */
function buildShootingStarSvg(
  width: number,
  height: number,
  rng: () => number,
  palette: ColorPalette,
  nightFactor: number,
  weather: SceneConfig['weather'],
  unit: number,
  isPortrait: boolean,
): { def: string; element: string } {
  if (weather === 'storm' || weather === 'overcast') return { def: '', element: '' };
  const vis = clamp(0.18 + nightFactor * 0.82, 0.18, 1) * (weather === 'rain' ? 0.45 : 1);

  const headX = width * randomRange(rng, isPortrait ? 0.34 : 0.28, isPortrait ? 0.56 : 0.48);
  const headY = height * randomRange(rng, 0.14, 0.26);
  const len = Math.min(width, height) * randomRange(rng, 0.16, 0.24);
  const angleRad = (randomRange(rng, 24, 33) * Math.PI) / 180;
  const tailX = headX - Math.cos(angleRad) * len;
  const tailY = headY - Math.sin(angleRad) * len;

  // Normal vector for tapered tail polygon
  const nx = -Math.sin(angleRad);
  const ny = Math.cos(angleRad);
  const headHalfW = 2.1 * unit;

  const p1x = headX + nx * headHalfW;
  const p1y = headY + ny * headHalfW;
  const p2x = headX - nx * headHalfW;
  const p2y = headY - ny * headHalfW;

  const def = `
    <linearGradient id="wm-shooting-tail" gradientUnits="userSpaceOnUse" x1="${fmt(tailX)}" y1="${fmt(tailY)}" x2="${fmt(headX)}" y2="${fmt(headY)}">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="0" />
      <stop offset="55%" stop-color="${palette.celestial}" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.96" />
    </linearGradient>`;

  const element = `
    <g class="wm-shooting-star" opacity="${fmt(vis)}">
      <polygon points="${fmt(tailX)},${fmt(tailY)} ${fmt(p1x)},${fmt(p1y)} ${fmt(p2x)},${fmt(p2y)}" fill="url(#wm-shooting-tail)" />
      <circle cx="${fmt(headX)}" cy="${fmt(headY)}" r="${fmt(3.2 * unit)}" fill="${palette.celestial}" opacity="0.45" />
      <path d="${diamondStarPath(headX, headY, 8.2 * unit)}" fill="#ffffff" opacity="0.96" />
    </g>`;

  return { def, element };
}

/**
 * Stylized geometric flat-vector pill-shaped layered clouds with rounded horizontal bars.
 */
function buildGeometricCloudsSvg(
  width: number,
  height: number,
  moonX: number,
  moonY: number,
  moonR: number,
  rng: () => number,
  palette: ColorPalette,
  weather: SceneConfig['weather'],
  nightFactor: number,
  unit: number,
): string {
  const count =
    weather === 'overcast' || weather === 'storm'
      ? 6
      : weather === 'rain' || weather === 'snow'
        ? 5
        : 4;

  const baseOp =
    weather === 'overcast' || weather === 'storm'
      ? 0.42
      : weather === 'rain'
        ? 0.34
        : 0.24 * (1 - nightFactor * 0.16);

  const clouds: string[] = [];

  for (let i = 0; i < count; i++) {
    const slotStart = (i / count) * 0.88 + 0.04;
    const slotEnd = ((i + 1) / count) * 0.88 + 0.04;
    const cx = width * randomRange(rng, slotStart, slotEnd);
    let cy = height * randomRange(rng, 0.16, 0.44);

    // Gently nudge clouds clear of the moon's core disc
    if (Math.hypot(cx - moonX, cy - moonY) < moonR * 1.45) {
      cy = moonY + moonR * 1.55;
    }

    const barH = randomRange(rng, 14, 22) * unit;
    const mainW = randomRange(rng, 140, 250) * unit;
    const topW = mainW * randomRange(rng, 0.48, 0.66);
    const botW = mainW * randomRange(rng, 0.56, 0.78);
    const topOffset = randomRange(rng, -mainW * 0.14, mainW * 0.14);
    const botOffset = randomRange(rng, -mainW * 0.16, mainW * 0.16);
    const wispW = mainW * randomRange(rng, 0.22, 0.34);
    const wispSide = rng() > 0.5 ? 1 : -1;

    const r = barH * 0.5;
    const op = clamp(baseOp * randomRange(rng, 0.78, 1.18), 0.1, 0.5);
    const fillPrimary = palette.mistColor;
    const fillHighlight = palette.celestial;

    // 3 stacked horizontal rounded pill bars + small floating companion pill
    const yTop = cy - barH * 0.92;
    const yMid = cy;
    const yBot = cy + barH * 0.92;
    const bridgeH = barH * 0.45;

    clouds.push(`
      <g class="wm-pill-cloud" opacity="${fmt(op)}">
        <!-- Main unified flat-vector pill cluster -->
        <g fill="${fillPrimary}">
          <!-- Top pill bar -->
          <rect x="${fmt(cx - topW * 0.5 + topOffset)}" y="${fmt(yTop)}" width="${fmt(topW)}" height="${fmt(barH)}" rx="${fmt(r)}" />
          <!-- Subtle connector between top & mid -->
          <rect x="${fmt(cx - topW * 0.32 + topOffset)}" y="${fmt(yTop + barH * 0.65)}" width="${fmt(topW * 0.64)}" height="${fmt(bridgeH)}" />
          <!-- Center pill bar -->
          <rect x="${fmt(cx - mainW * 0.5)}" y="${fmt(yMid)}" width="${fmt(mainW)}" height="${fmt(barH)}" rx="${fmt(r)}" />
          <!-- Subtle connector between mid & bottom -->
          <rect x="${fmt(cx - botW * 0.34 + botOffset)}" y="${fmt(yMid + barH * 0.65)}" width="${fmt(botW * 0.68)}" height="${fmt(bridgeH)}" />
          <!-- Bottom pill bar -->
          <rect x="${fmt(cx - botW * 0.5 + botOffset)}" y="${fmt(yBot)}" width="${fmt(botW)}" height="${fmt(barH * 0.88)}" rx="${fmt(r * 0.88)}" />
          <!-- Floating companion flat pill -->
          <rect x="${fmt(cx + wispSide * (mainW * 0.5 + barH * 0.8) - (wispSide < 0 ? wispW : 0))}" y="${fmt(yMid + barH * 0.14)}" width="${fmt(wispW)}" height="${fmt(barH * 0.68)}" rx="${fmt(r * 0.68)}" />
        </g>
        <!-- Crisp moonlit top-rim highlight bar -->
        <rect x="${fmt(cx - topW * 0.46 + topOffset)}" y="${fmt(yTop + barH * 0.12)}" width="${fmt(topW * 0.92)}" height="${fmt(barH * 0.24)}" rx="${fmt(barH * 0.12)}" fill="${fillHighlight}" opacity="0.42" />
      </g>
    `);
  }

  return `<g class="wm-clouds">${clouds.join('')}</g>`;
}

/**
 * Builds the focal hilltop ensemble:
 * - Translucent long cast shadow projected down the front slope away from the moon
 * - Detailed silhouette windmill (tapered tower, angled roof cap, 4 lattice sails, round window, lantern glow)
 * - Adjoining cozy cottage / millhouse with glowing window row
 * - Lush stylized leafy oak tree with a tiny hanging tree swing silhouette
 */
function buildHilltopEnsembleSvg(
  focalHill: FocalHillGeometry,
  moonX: number,
  moonY: number,
  rng: () => number,
  palette: ColorPalette,
  nightFactor: number,
  unit: number,
  isPortrait: boolean,
): { shadow: string; structures: string } {
  const s = unit * (isPortrait ? 1.06 : 1.0);
  const silColor = palette.ridges[palette.ridges.length - 1];
  const midSilColor = palette.ridges[palette.ridges.length - 2];

  // Warm glow responsiveness to nightFactor
  const warmOpacity = clamp(0.28 + nightFactor * 0.72, 0.28, 1);
  const lanternGlowOp = clamp(0.14 + nightFactor * 0.62, 0.12, 0.78);

  // Anchor coordinates along the smooth focal hill contour
  const millX = focalHill.crestX - 14 * s;
  const millBaseY = focalHill.sampleY(millX) + 5 * s;

  const cottageX = millX + 76 * s;
  const cottageBaseY = focalHill.sampleY(cottageX) + 6 * s;

  const treeX = cottageX + 104 * s;
  const treeBaseY = focalHill.sampleY(treeX) + 5 * s;

  // --- 1. Subtle Translucent Long Cast Shadow projected down the slope away from the moon ---
  const lightDx = millX - moonX;
  const lightDy = millBaseY - moonY;
  const len = Math.max(1, Math.hypot(lightDx, lightDy));
  const dirX = lightDx / len;
  const dirY = Math.max(0.32, lightDy / len);
  const shadowLen = 290 * s;

  const shadowMillLeftY = focalHill.sampleY(millX - 30 * s) - 2 * s;
  const shadowCotRightY = focalHill.sampleY(cottageX + 54 * s) - 2 * s;
  const shadowTreeLeftY = focalHill.sampleY(treeX - 18 * s) - 2 * s;
  const shadowTreeRightY = focalHill.sampleY(treeX + 26 * s) - 2 * s;

  const castShadow = `
    <g class="wm-cast-shadow" clip-path="url(#wm-focal-hill-clip)" opacity="${fmt(0.24 + nightFactor * 0.14)}">
      <!-- Windmill & cottage long ground shadow -->
      <polygon
        points="${fmt(millX - 30 * s)},${fmt(shadowMillLeftY)} ${fmt(cottageX + 54 * s)},${fmt(shadowCotRightY)} ${fmt(cottageX + 54 * s + dirX * shadowLen * 0.78)},${fmt(shadowCotRightY + dirY * shadowLen * 0.92)} ${fmt(millX - 30 * s + dirX * shadowLen * 1.12)},${fmt(shadowMillLeftY + dirY * shadowLen * 1.05)}"
        fill="url(#wm-shadow-grad)"
      />
      <!-- Oak tree long ground shadow -->
      <polygon
        points="${fmt(treeX - 18 * s)},${fmt(shadowTreeLeftY)} ${fmt(treeX + 26 * s)},${fmt(shadowTreeRightY)} ${fmt(treeX + 26 * s + dirX * shadowLen * 0.72)},${fmt(shadowTreeRightY + dirY * shadowLen * 0.85)} ${fmt(treeX - 18 * s + dirX * shadowLen * 0.92)},${fmt(shadowTreeLeftY + dirY * shadowLen * 0.9)}"
        fill="url(#wm-shadow-grad)"
      />
    </g>
  `;

  // --- 2. Detailed Silhouette Windmill ---
  const towerH = 128 * s;
  const baseHalfW = 30 * s;
  const topHalfW = 16 * s;
  const towerTopY = millBaseY - towerH;
  // Seat tower deeply into the sloped hill across its full base width
  const millFootY = Math.max(
    millBaseY + 6 * s,
    focalHill.sampleY(millX - baseHalfW) + 12 * s,
    focalHill.sampleY(millX + baseHalfW) + 12 * s,
  );
  const braceEndX = millX - baseHalfW - 22 * s;
  const braceEndY = focalHill.sampleY(braceEndX) + 6 * s;

  // Curved Dutch-style battered tower silhouette
  const towerPath = [
    `M ${fmt(millX - baseHalfW)} ${fmt(millFootY)}`,
    `Q ${fmt(millX - baseHalfW * 0.82)} ${fmt(millBaseY - towerH * 0.48)} ${fmt(millX - topHalfW)} ${fmt(towerTopY)}`,
    `L ${fmt(millX + topHalfW)} ${fmt(towerTopY)}`,
    `Q ${fmt(millX + baseHalfW * 0.82)} ${fmt(millBaseY - towerH * 0.48)} ${fmt(millX + baseHalfW)} ${fmt(millFootY)}`,
    'Z',
  ].join(' ');

  // Angled traditional ogee/gable cap + finial
  const capH = 27 * s;
  const capOverhang = 5 * s;
  const capPath = [
    `M ${fmt(millX - topHalfW - capOverhang)} ${fmt(towerTopY + 2 * s)}`,
    `Q ${fmt(millX - topHalfW * 0.75)} ${fmt(towerTopY - capH * 0.72)} ${fmt(millX)} ${fmt(towerTopY - capH)}`,
    `Q ${fmt(millX + topHalfW * 0.75)} ${fmt(towerTopY - capH * 0.72)} ${fmt(millX + topHalfW + capOverhang)} ${fmt(towerTopY + 2 * s)}`,
    'Z',
  ].join(' ');

  // Small wooden gallery/balcony collar & rear tail-pole brace
  const galleryY = millBaseY - towerH * 0.34;
  const galleryHalfW = 28 * s;

  // Windmill hub & 4 diagonal lattice-framed sails (rotated deterministically by seed)
  const hubX = millX;
  const hubY = towerTopY - 3 * s;
  const sailLen = 96 * s;
  const sailWidth = 20 * s;
  const baseRotationDeg = randomRange(rng, 26, 62);

  const sails: string[] = [];
  for (let b = 0; b < 4; b++) {
    const deg = baseRotationDeg + b * 90;
    const rungCount = 7;
    const sailStart = 18 * s;
    const sailEnd = sailLen;
    const rungs: string[] = [];

    for (let r = 0; r <= rungCount; r++) {
      const yPos = -(sailStart + (r / rungCount) * (sailEnd - sailStart));
      rungs.push(
        `<line x1="${fmt(-3 * s)}" y1="${fmt(yPos)}" x2="${fmt(sailWidth)}" y2="${fmt(yPos)}" stroke="${silColor}" stroke-width="${fmt(1.6 * s)}" />`,
      );
    }

    // Longitudinal lattice stringers
    const stringer1 = `<line x1="${fmt(sailWidth * 0.5)}" y1="${fmt(-sailStart)}" x2="${fmt(sailWidth * 0.5)}" y2="${fmt(-sailEnd)}" stroke="${silColor}" stroke-width="${fmt(1.35 * s)}" />`;
    const stringer2 = `<line x1="${fmt(sailWidth)}" y1="${fmt(-sailStart)}" x2="${fmt(sailWidth)}" y2="${fmt(-sailEnd)}" stroke="${silColor}" stroke-width="${fmt(1.8 * s)}" />`;

    // Subtle translucent sail cloth panel inside lattice
    const sailCloth = `<rect x="0" y="${fmt(-sailEnd)}" width="${fmt(sailWidth)}" height="${fmt(sailEnd - sailStart)}" fill="${palette.celestial}" opacity="${fmt(0.08 + nightFactor * 0.05)}" />`;

    // Main tapering wooden stock/spar
    const spar = `<polygon points="${fmt(-2.6 * s)},0 ${fmt(2.6 * s)},0 ${fmt(1.5 * s)},${fmt(-sailEnd - 3 * s)} ${fmt(-1.5 * s)},${fmt(-sailEnd - 3 * s)}" fill="${silColor}" />`;

    sails.push(`
      <g transform="translate(${fmt(hubX)}, ${fmt(hubY)}) rotate(${fmt(deg)})">
        ${sailCloth}
        ${spar}
        ${rungs.join('')}
        ${stringer1}
        ${stringer2}
      </g>
    `);
  }

  // Glowing round tower window + warm hanging lantern
  const roundWinY = towerTopY + towerH * 0.34;
  const roundWinR = 6.2 * s;
  const lanternX = millX + 24 * s;
  const lanternY = galleryY + 4 * s;

  const windmillSvg = `
    <g class="wm-windmill">
      <!-- Rear tail-pole brace -->
      <line x1="${fmt(millX - topHalfW * 0.6)}" y1="${fmt(towerTopY + 12 * s)}" x2="${fmt(braceEndX)}" y2="${fmt(braceEndY)}" stroke="${silColor}" stroke-width="${fmt(2.6 * s)}" stroke-linecap="round" />
      <!-- Tower body -->
      <path d="${towerPath}" fill="${silColor}" />
      <!-- Subtle moonlit rim on right edge of tower -->
      <path d="M ${fmt(millX + topHalfW - 1.2 * s)} ${fmt(towerTopY + 2 * s)} Q ${fmt(millX + baseHalfW * 0.8)} ${fmt(millBaseY - towerH * 0.48)} ${fmt(millX + baseHalfW - 1.5 * s)} ${fmt(millBaseY)}" fill="none" stroke="${palette.celestial}" stroke-width="${fmt(1.4 * s)}" opacity="${fmt(0.22 + nightFactor * 0.16)}" />
      <!-- Mid-tower timber gallery -->
      <rect x="${fmt(millX - galleryHalfW)}" y="${fmt(galleryY)}" width="${fmt(galleryHalfW * 2)}" height="${fmt(4.2 * s)}" rx="${fmt(1.5 * s)}" fill="${silColor}" />
      <!-- Angled roof cap + finial -->
      <path d="${capPath}" fill="${silColor}" />
      <line x1="${fmt(millX)}" y1="${fmt(towerTopY - capH)}" x2="${fmt(millX)}" y2="${fmt(towerTopY - capH - 9 * s)}" stroke="${silColor}" stroke-width="${fmt(2.2 * s)}" stroke-linecap="round" />
      <!-- Warm glowing round tower window -->
      <circle cx="${fmt(millX)}" cy="${fmt(roundWinY)}" r="${fmt(roundWinR * 2.6)}" fill="url(#wm-lantern-glow)" opacity="${fmt(lanternGlowOp * 0.85)}" />
      <circle cx="${fmt(millX)}" cy="${fmt(roundWinY)}" r="${fmt(roundWinR)}" fill="${palette.accentLight}" opacity="${fmt(warmOpacity)}" />
      <line x1="${fmt(millX - roundWinR)}" y1="${fmt(roundWinY)}" x2="${fmt(millX + roundWinR)}" y2="${fmt(roundWinY)}" stroke="${silColor}" stroke-width="${fmt(1.2 * s)}" />
      <line x1="${fmt(millX)}" y1="${fmt(roundWinY - roundWinR)}" x2="${fmt(millX)}" y2="${fmt(roundWinY + roundWinR)}" stroke="${silColor}" stroke-width="${fmt(1.2 * s)}" />
      <!-- Warm arched doorway glow at base -->
      <path d="M ${fmt(millX - 7 * s)} ${fmt(millBaseY + 2 * s)} L ${fmt(millX - 7 * s)} ${fmt(millBaseY - 14 * s)} A ${fmt(7 * s)} ${fmt(7 * s)} 0 0 1 ${fmt(millX + 7 * s)} ${fmt(millBaseY - 14 * s)} L ${fmt(millX + 7 * s)} ${fmt(millBaseY + 2 * s)} Z" fill="${midSilColor}" opacity="0.65" />
      <!-- Hanging lantern + warm radial aura -->
      <circle cx="${fmt(lanternX)}" cy="${fmt(lanternY + 4 * s)}" r="${fmt(22 * s)}" fill="url(#wm-lantern-glow)" opacity="${fmt(lanternGlowOp)}" />
      <line x1="${fmt(lanternX)}" y1="${fmt(galleryY + 2 * s)}" x2="${fmt(lanternX)}" y2="${fmt(lanternY + 2 * s)}" stroke="${silColor}" stroke-width="${fmt(1.2 * s)}" />
      <circle cx="${fmt(lanternX)}" cy="${fmt(lanternY + 4 * s)}" r="${fmt(3.1 * s)}" fill="${palette.accentLight}" opacity="${fmt(warmOpacity)}" />
      <!-- 4 Diagonal Lattice-Framed Sails -->
      ${sails.join('')}
      <!-- Central sail hub cap -->
      <circle cx="${fmt(hubX)}" cy="${fmt(hubY)}" r="${fmt(5.6 * s)}" fill="${silColor}" />
      <circle cx="${fmt(hubX)}" cy="${fmt(hubY)}" r="${fmt(2.2 * s)}" fill="${palette.celestial}" opacity="0.35" />
    </g>
  `;

  // --- 3. Adjoining Cozy Cottage / Millhouse ---
  const cotW = 92 * s;
  const cotH = 44 * s;
  const cotLeft = cottageX - cotW * 0.5;
  const cotTop = cottageBaseY - cotH;
  const roofPeakH = 26 * s;
  const roofOverhang = 8 * s;

  // Chimney + delicate drifting smoke curl
  const chimX = cotLeft + cotW * 0.72;
  const chimW = 10 * s;
  const chimTopY = cotTop - roofPeakH * 0.88 - 8 * s;

  // Row of 3 warm glowing cottage windows with muntin crossbars
  const winCount = 3;
  const winW = 13 * s;
  const winH = 15 * s;
  const winSpacing = 24 * s;
  const winStartX = cottageX - (winCount - 1) * winSpacing * 0.5 - winW * 0.5;
  const winY = cotTop + 12 * s;

  const cottageWindows: string[] = [];
  for (let w = 0; w < winCount; w++) {
    const wx = winStartX + w * winSpacing;
    const wCx = wx + winW * 0.5;
    const wCy = winY + winH * 0.5;
    cottageWindows.push(`
      <circle cx="${fmt(wCx)}" cy="${fmt(wCy)}" r="${fmt(18 * s)}" fill="url(#wm-lantern-glow)" opacity="${fmt(lanternGlowOp * 0.58)}" />
      <rect x="${fmt(wx)}" y="${fmt(winY)}" width="${fmt(winW)}" height="${fmt(winH)}" rx="${fmt(1.6 * s)}" fill="${palette.accentLight}" opacity="${fmt(warmOpacity * randomRange(rng, 0.88, 1.0))}" />
      <line x1="${fmt(wCx)}" y1="${fmt(winY)}" x2="${fmt(wCx)}" y2="${fmt(winY + winH)}" stroke="${silColor}" stroke-width="${fmt(1.3 * s)}" />
      <line x1="${fmt(wx)}" y1="${fmt(wCy)}" x2="${fmt(wx + winW)}" y2="${fmt(wCy)}" stroke="${silColor}" stroke-width="${fmt(1.3 * s)}" />
    `);
  }

  const cotFootY = Math.max(
    cottageBaseY + 10 * s,
    focalHill.sampleY(cotLeft) + 12 * s,
    focalHill.sampleY(cotLeft + cotW) + 12 * s,
  );
  const annexTopY = cotTop + 12 * s;
  const annexH = Math.max(cotH, cotFootY - annexTopY);
  const cotBodyH = Math.max(cotH + 10 * s, cotFootY - cotTop);

  const cottageSvg = `
    <g class="wm-cottage">
      <!-- Subtle chimney smoke wisps -->
      <circle cx="${fmt(chimX + chimW * 0.5 + 3 * s)}" cy="${fmt(chimTopY - 9 * s)}" r="${fmt(4.2 * s)}" fill="${palette.mistColor}" opacity="0.22" />
      <circle cx="${fmt(chimX + chimW * 0.5 + 9 * s)}" cy="${fmt(chimTopY - 19 * s)}" r="${fmt(5.8 * s)}" fill="${palette.mistColor}" opacity="0.16" />
      <circle cx="${fmt(chimX + chimW * 0.5 + 17 * s)}" cy="${fmt(chimTopY - 30 * s)}" r="${fmt(7.2 * s)}" fill="${palette.mistColor}" opacity="0.11" />
      <!-- Chimney -->
      <rect x="${fmt(chimX)}" y="${fmt(chimTopY)}" width="${fmt(chimW)}" height="${fmt(22 * s)}" fill="${silColor}" />
      <rect x="${fmt(chimX - 1.5 * s)}" y="${fmt(chimTopY)}" width="${fmt(chimW + 3 * s)}" height="${fmt(3 * s)}" rx="${fmt(1 * s)}" fill="${silColor}" />
      <!-- Connecting annex wall to windmill -->
      <rect x="${fmt(millX + baseHalfW * 0.55)}" y="${fmt(annexTopY)}" width="${fmt(cotLeft - (millX + baseHalfW * 0.55) + 8 * s)}" height="${fmt(annexH)}" fill="${silColor}" />
      <!-- Main cottage body -->
      <rect x="${fmt(cotLeft)}" y="${fmt(cotTop)}" width="${fmt(cotW)}" height="${fmt(cotBodyH)}" fill="${silColor}" />
      <!-- Pitched roof -->
      <polygon points="${fmt(cotLeft - roofOverhang)},${fmt(cotTop + 2 * s)} ${fmt(cottageX)},${fmt(cotTop - roofPeakH)} ${fmt(cotLeft + cotW + roofOverhang)},${fmt(cotTop + 2 * s)}" fill="${silColor}" />
      <!-- Crisp moonlit roof ridge highlight -->
      <line x1="${fmt(cottageX)}" y1="${fmt(cotTop - roofPeakH + 1 * s)}" x2="${fmt(cotLeft + cotW + roofOverhang - 2 * s)}" y2="${fmt(cotTop + 1 * s)}" stroke="${palette.celestial}" stroke-width="${fmt(1.6 * s)}" opacity="${fmt(0.24 + nightFactor * 0.14)}" stroke-linecap="round" />
      <!-- Row of warm glowing windows -->
      ${cottageWindows.join('')}
    </g>
  `;

  // --- 4. Lush Stylized Leafy Oak Tree + Hanging Tree Swing Silhouette ---
  const trunkH = 62 * s;
  const canopyBaseY = treeBaseY - trunkH;
  const treeFootY = Math.max(
    treeBaseY + 8 * s,
    focalHill.sampleY(treeX - 10 * s) + 12 * s,
    focalHill.sampleY(treeX + 13 * s) + 12 * s,
  );

  // Sturdy organic curved oak trunk + overhanging right branch for the swing
  const trunkPath = [
    `M ${fmt(treeX - 10 * s)} ${fmt(treeFootY)}`,
    `Q ${fmt(treeX - 6 * s)} ${fmt(treeBaseY - trunkH * 0.5)} ${fmt(treeX - 5 * s)} ${fmt(canopyBaseY)}`,
    `L ${fmt(treeX + 6 * s)} ${fmt(canopyBaseY)}`,
    `Q ${fmt(treeX + 8 * s)} ${fmt(treeBaseY - trunkH * 0.45)} ${fmt(treeX + 13 * s)} ${fmt(treeFootY)}`,
    'Z',
  ].join(' ');

  // Overhanging limb extending to the right for the tree swing
  const branchEndX = treeX + 46 * s;
  const branchY = canopyBaseY + 11 * s;
  const branchPath = `M ${fmt(treeX + 2 * s)} ${fmt(canopyBaseY + 18 * s)} Q ${fmt(treeX + 24 * s)} ${fmt(branchY - 3 * s)} ${fmt(branchEndX)} ${fmt(branchY + 2 * s)}`;

  // Hanging tree swing (two taut ropes + gently tilted seat plank)
  const swingCenterX = treeX + 34 * s;
  const swingAttachY = branchY;
  const swingRopeLen = 36 * s;
  const swingSway = randomRange(rng, -2.5, 3.5) * s;
  const seatY = swingAttachY + swingRopeLen;
  const seatHalfW = 7.5 * s;

  const swingSvg = `
    <g class="wm-tree-swing">
      <line x1="${fmt(swingCenterX - 4.5 * s)}" y1="${fmt(swingAttachY)}" x2="${fmt(swingCenterX - 4.5 * s + swingSway)}" y2="${fmt(seatY)}" stroke="${silColor}" stroke-width="${fmt(1.15 * s)}" />
      <line x1="${fmt(swingCenterX + 4.5 * s)}" y1="${fmt(swingAttachY + 0.8 * s)}" x2="${fmt(swingCenterX + 4.5 * s + swingSway)}" y2="${fmt(seatY)}" stroke="${silColor}" stroke-width="${fmt(1.15 * s)}" />
      <rect x="${fmt(swingCenterX - seatHalfW + swingSway)}" y="${fmt(seatY - 1.4 * s)}" width="${fmt(seatHalfW * 2)}" height="${fmt(3.2 * s)}" rx="${fmt(1.2 * s)}" fill="${silColor}" />
    </g>
  `;

  // Lush flat-vector multi-circle oak canopy lobes
  const canopyLobes = [
    { dx: 0, dy: -26, r: 34 },
    { dx: -28, dy: -12, r: 26 },
    { dx: 26, dy: -16, r: 28 },
    { dx: 44, dy: -2, r: 20 },
    { dx: -40, dy: 4, r: 19 },
    { dx: -12, dy: -44, r: 22 },
    { dx: 16, dy: -40, r: 23 },
    { dx: 12, dy: 0, r: 22 },
    { dx: -16, dy: 2, r: 21 },
  ];

  const canopyCircles = canopyLobes
    .map(
      (l) =>
        `<circle cx="${fmt(treeX + l.dx * s)}" cy="${fmt(canopyBaseY + l.dy * s)}" r="${fmt(l.r * s)}" />`,
    )
    .join('');

  // Subtle moonlight rim highlight on upper-right canopy lobes
  const canopyRim = `
    <g fill="${palette.celestial}" opacity="${fmt(0.14 + nightFactor * 0.1)}">
      <circle cx="${fmt(treeX + 18 * s)}" cy="${fmt(canopyBaseY - 42 * s)}" r="${fmt(22.5 * s)}" />
      <circle cx="${fmt(treeX + 28 * s)}" cy="${fmt(canopyBaseY - 18 * s)}" r="${fmt(27.5 * s)}" />
      <circle cx="${fmt(treeX + 45.5 * s)}" cy="${fmt(canopyBaseY - 3.5 * s)}" r="${fmt(19.5 * s)}" />
    </g>
  `;

  const oakTreeSvg = `
    <g class="wm-oak-tree">
      <!-- Subtle moonlit canopy rim behind main silhouette -->
      ${canopyRim}
      <!-- Tree trunk & overhanging branch -->
      <path d="${trunkPath}" fill="${silColor}" />
      <path d="${branchPath}" fill="none" stroke="${silColor}" stroke-width="${fmt(5.2 * s)}" stroke-linecap="round" />
      <!-- Hanging tree swing -->
      ${swingSvg}
      <!-- Lush leafy canopy silhouette -->
      <g fill="${silColor}">
        ${canopyCircles}
      </g>
    </g>
  `;

  // Subtle meadow grass tufts along the focal hill ridge
  const tufts: string[] = [];
  const tuftOffsets = [-115, -82, -55, 138, 178, 224];
  for (const offset of tuftOffsets) {
    const gx = millX + offset * s;
    const gy = focalHill.sampleY(gx) + 4 * s;
    const h1 = randomRange(rng, 7, 13) * s;
    const h2 = h1 * 0.78;
    tufts.push(
      `<path d="M ${fmt(gx)} ${fmt(gy)} Q ${fmt(gx - 3 * s)} ${fmt(gy - h1 * 0.6)} ${fmt(gx - 5 * s)} ${fmt(gy - h1)} M ${fmt(gx)} ${fmt(gy)} Q ${fmt(gx + 2 * s)} ${fmt(gy - h2 * 0.6)} ${fmt(gx + 4 * s)} ${fmt(gy - h2)}" fill="none" stroke="${silColor}" stroke-width="${fmt(1.7 * s)}" stroke-linecap="round" />`,
    );
  }

  return {
    shadow: castShadow,
    structures: `
      <g class="wm-hilltop-ensemble">
        ${windmillSvg}
        ${cottageSvg}
        ${oakTreeSvg}
        <g class="wm-meadow-tufts">${tufts.join('')}</g>
      </g>
    `,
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
      (weather === 'storm' ? 185 : 115) * clamp(width / 1920, 0.75, 2.2),
    );
    const streaks: string[] = [];

    for (let i = 0; i < streakCount; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const len = randomRange(rng, 22, 52) * unit;
      const dx = -len * 0.2;
      const sw = randomRange(rng, 0.7, 1.35) * unit;
      const op = randomRange(rng, 0.12, weather === 'storm' ? 0.34 : 0.24);
      streaks.push(
        `<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(x + dx)}" y2="${fmt(y + len)}" stroke="${palette.mistColor}" stroke-width="${fmt(sw)}" stroke-linecap="round" opacity="${fmt(op)}" />`,
      );
    }

    let stormExtra = '';
    if (weather === 'storm') {
      const lx = width * randomRange(rng, 0.12, 0.52);
      const pts: string[] = [`${fmt(lx)},0`];
      let cx = lx;
      let cy = 0;
      const steps = 6;
      const stepH = (height * 0.44) / steps;
      for (let i = 0; i < steps; i++) {
        cx += randomRange(rng, -32, 32) * unit;
        cy += stepH * randomRange(rng, 0.8, 1.2);
        pts.push(`${fmt(cx)},${fmt(cy)}`);
      }
      stormExtra = `
        <rect width="${width}" height="${height}" fill="${palette.skyTop}" opacity="0.22" pointer-events="none" />
        <polyline points="${pts.join(' ')}" fill="none" stroke="${palette.celestial}" stroke-width="${fmt(2.2 * unit)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.58" />
        <polyline points="${pts.join(' ')}" fill="none" stroke="#ffffff" stroke-width="${fmt(1.0 * unit)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.86" />
      `;
    }

    return `<g class="wm-weather" pointer-events="none">${stormExtra}${streaks.join('')}</g>`;
  }

  if (weather === 'snow') {
    const flakeCount = Math.round(135 * clamp(width / 1920, 0.75, 2.2));
    const flakes: string[] = [];
    for (let i = 0; i < flakeCount; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const r = randomRange(rng, 1.1, 3.2) * unit;
      const op = randomRange(rng, 0.26, 0.78);
      flakes.push(
        `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="#ffffff" opacity="${fmt(op)}" />`,
      );
    }
    return `<g class="wm-weather" pointer-events="none">${flakes.join('')}</g>`;
  }

  return '';
}

/**
 * Renders the "Moonlit Windmill" (`windmill-meadow`) stylized flat-vector SVG wallpaper.
 */
export function renderWindmillMeadowSvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  const rng = createRng(hashSeed(`${config.seed}:windmill-meadow`));
  const aspect = width / height;
  const isPortrait = aspect < 0.9;
  const minDim = Math.min(width, height);
  const unit = minDim / 1080;

  // Celestial moon / sun positioned in upper-right sky
  const moonX = width * (isPortrait ? 0.74 : 0.77);
  const moonY = height * (isPortrait ? 0.21 : 0.24);
  const moonR = minDim * (isPortrait ? 0.088 : 0.082);

  const celestialOpacity =
    config.weather === 'storm'
      ? 0.4
      : config.weather === 'overcast'
        ? 0.56
        : config.weather === 'rain'
          ? 0.72
          : 1.0;

  // Bold concentric flat-vector circular glow rings around the moon/sun
  const concentricRings = [
    { mult: 3.45, color: palette.celestialGlow, op: 0.075 },
    { mult: 2.65, color: palette.celestialGlow, op: 0.115 },
    { mult: 1.98, color: palette.celestialGlow, op: 0.17 },
    { mult: 1.46, color: palette.celestial, op: 0.24 },
  ]
    .map(
      (ring) =>
        `<circle cx="${fmt(moonX)}" cy="${fmt(moonY)}" r="${fmt(moonR * ring.mult)}" fill="${ring.color}" opacity="${fmt(ring.op)}" />`,
    )
    .join('\n    ');

  // Subtle flat-vector crater discs on the moon face when isNight
  const moonCraters: string[] = [];
  if (isNight) {
    const craters = [
      { dx: -0.32, dy: -0.22, r: 0.2, op: 0.12 },
      { dx: 0.28, dy: -0.28, r: 0.13, op: 0.1 },
      { dx: -0.06, dy: 0.26, r: 0.24, op: 0.09 },
      { dx: 0.36, dy: 0.18, r: 0.15, op: 0.11 },
      { dx: -0.44, dy: 0.2, r: 0.1, op: 0.09 },
    ];
    for (const c of craters) {
      moonCraters.push(
        `<circle cx="${fmt(moonX + c.dx * moonR)}" cy="${fmt(moonY + c.dy * moonR)}" r="${fmt(c.r * moonR)}" fill="${palette.skyMid}" opacity="${fmt(c.op * clamp(nightFactor + 0.25, 0.25, 1))}" />`,
      );
    }
  }

  // Rolling meadow hills: 2 to 3 lush layered hills controlled by config.ridgeCount (4..6)
  const hillCount = config.ridgeCount <= 4 ? 2 : 3;
  const hillDrama = (clamp(config.ridgeCount, 4, 6) - 4) * 0.015;

  // Back hill (sweeping gently upward on the right, balancing the left focal crest)
  const backHillYLeft = height * (isPortrait ? 0.68 : 0.69) + height * hillDrama;
  const backHillPeakX = width * (isPortrait ? 0.72 : 0.74);
  const backHillPeakY = height * (isPortrait ? 0.58 : 0.56) - height * hillDrama;
  const backHillYRight = height * (isPortrait ? 0.62 : 0.6);

  const backHillPath = [
    `M -8 ${fmt(height + 8)}`,
    `L -8 ${fmt(backHillYLeft)}`,
    `C ${fmt(width * 0.26)} ${fmt(backHillYLeft - height * 0.04)}, ${fmt(backHillPeakX * 0.66)} ${fmt(backHillPeakY)}, ${fmt(backHillPeakX)} ${fmt(backHillPeakY)}`,
    `C ${fmt(backHillPeakX + (width - backHillPeakX) * 0.42)} ${fmt(backHillPeakY)}, ${fmt(width * 0.92)} ${fmt(backHillYRight - height * 0.01)}, ${fmt(width + 8)} ${fmt(backHillYRight)}`,
    `L ${fmt(width + 8)} ${fmt(height + 8)}`,
    'Z',
  ].join(' ');

  // Optional mid-ground hill when hillCount === 3
  const midHillYLeft = height * (isPortrait ? 0.64 : 0.63);
  const midHillPeakX = width * (isPortrait ? 0.22 : 0.18);
  const midHillPeakY = height * (isPortrait ? 0.6 : 0.59);
  const midHillYRight = height * (isPortrait ? 0.72 : 0.71);

  const midHillPath = [
    `M -8 ${fmt(height + 8)}`,
    `L -8 ${fmt(midHillYLeft)}`,
    `C ${fmt(midHillPeakX * 0.48)} ${fmt(midHillPeakY)}, ${fmt(midHillPeakX * 0.85)} ${fmt(midHillPeakY)}, ${fmt(midHillPeakX)} ${fmt(midHillPeakY)}`,
    `C ${fmt(width * 0.45)} ${fmt(midHillPeakY + height * 0.02)}, ${fmt(width * 0.72)} ${fmt(midHillYRight - height * 0.02)}, ${fmt(width + 8)} ${fmt(midHillYRight)}`,
    `L ${fmt(width + 8)} ${fmt(height + 8)}`,
    'Z',
  ].join(' ');

  // Focal foreground crest hill hosting the windmill, cottage, oak tree & cast shadow
  const focalCrestX = width * (isPortrait ? 0.42 : 0.36);
  const focalCrestY = height * (isPortrait ? 0.68 : 0.66);
  const focalLeftY = height * (isPortrait ? 0.76 : 0.77);
  const focalRightY = height * (isPortrait ? 0.79 : 0.81);
  const focalHill = buildFocalHillGeometry(
    width,
    height,
    focalCrestX,
    focalCrestY,
    focalLeftY,
    focalRightY,
  );

  // Build focal hilltop structures + cast shadow
  const ensemble = buildHilltopEnsembleSvg(
    focalHill,
    moonX,
    moonY,
    rng,
    palette,
    nightFactor,
    unit,
    isPortrait,
  );

  // Shooting star
  const shootingStar = config.showShootingStar
    ? buildShootingStarSvg(
        width,
        height,
        rng,
        palette,
        nightFactor,
        config.weather,
        unit,
        isPortrait,
      )
    : { def: '', element: '' };

  const effectiveMist = clamp(
    config.mistIntensity + (config.weather === 'mist' ? 0.38 : config.weather === 'rain' ? 0.1 : 0),
    0,
    1,
  );
  const grainOpacity = clamp(config.grainIntensity, 0, 1) * 0.07;

  const backColorTop = palette.ridges[1];
  const backColorBot = palette.ridges[3];
  const midColorTop = palette.ridges[2];
  const midColorBot = palette.ridges[4];
  const focalColorTop = palette.ridges[3];
  const focalColorBot = palette.ridges[5];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <!-- Sky gradient -->
    <linearGradient id="wm-sky-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.skyTop}" />
      <stop offset="56%" stop-color="${palette.skyMid}" />
      <stop offset="100%" stop-color="${palette.skyHorizon}" />
    </linearGradient>

    <!-- Soft moon ambient sky wash -->
    <radialGradient id="wm-moon-wash" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.celestialGlow}" stop-opacity="0.26" />
      <stop offset="60%" stop-color="${palette.celestialGlow}" stop-opacity="0.06" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0" />
    </radialGradient>

    <!-- Moon / Sun disc gradient -->
    <linearGradient id="wm-moon-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.celestial}" />
      <stop offset="100%" stop-color="${isNight ? palette.celestial : palette.accentLight}" />
    </linearGradient>

    <clipPath id="wm-moon-clip">
      <circle cx="${fmt(moonX)}" cy="${fmt(moonY)}" r="${fmt(moonR)}" />
    </clipPath>

    <!-- Warm radial glow for windmill lantern & cottage windows -->
    <radialGradient id="wm-lantern-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.accentLight}" stop-opacity="0.92" />
      <stop offset="45%" stop-color="${palette.accentLight}" stop-opacity="0.34" />
      <stop offset="100%" stop-color="${palette.accentLight}" stop-opacity="0" />
    </radialGradient>

    <!-- Rolling meadow hill gradients -->
    <linearGradient id="wm-hill-back-grad" x1="20%" y1="0%" x2="80%" y2="100%">
      <stop offset="0%" stop-color="${backColorTop}" />
      <stop offset="100%" stop-color="${backColorBot}" />
    </linearGradient>

    <linearGradient id="wm-hill-mid-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${midColorTop}" />
      <stop offset="100%" stop-color="${midColorBot}" />
    </linearGradient>

    <linearGradient id="wm-hill-focal-grad" x1="65%" y1="0%" x2="25%" y2="100%">
      <stop offset="0%" stop-color="${focalColorTop}" />
      <stop offset="48%" stop-color="${palette.ridges[4]}" />
      <stop offset="100%" stop-color="${focalColorBot}" />
    </linearGradient>

    <!-- Translucent long cast shadow gradient down the focal hill slope -->
    <linearGradient id="wm-shadow-grad" x1="80%" y1="0%" x2="15%" y2="100%">
      <stop offset="0%" stop-color="${palette.ridges[5]}" stop-opacity="0.88" />
      <stop offset="72%" stop-color="${palette.ridges[5]}" stop-opacity="0.42" />
      <stop offset="100%" stop-color="${palette.ridges[5]}" stop-opacity="0" />
    </linearGradient>

    <!-- Clip path for focal hill so cast shadows drape cleanly on the slope -->
    <clipPath id="wm-focal-hill-clip">
      <path d="${focalHill.path}" />
    </clipPath>

    <!-- Soft valley mist gradient -->
    <linearGradient id="wm-mist-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" stop-opacity="0" />
      <stop offset="50%" stop-color="${palette.mistColor}" stop-opacity="0.65" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0" />
    </linearGradient>

    ${shootingStar.def}

    <!-- Subtle vignette -->
    <radialGradient id="wm-vignette" cx="50%" cy="50%" r="74%">
      <stop offset="60%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.3" />
    </radialGradient>

    ${
      grainOpacity > 0.004
        ? `<filter id="wm-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
  </defs>

  <!-- Sky Backdrop -->
  <rect width="${width}" height="${height}" fill="url(#wm-sky-grad)" />

  <!-- Twinkling 4-Point Diamond Stars & Star Dots -->
  ${config.showStars ? buildStarsSvg(width, height * 0.62, moonX, moonY, moonR, rng, nightFactor, config.weather, unit) : ''}

  <!-- Crisp Diagonal Shooting Star -->
  ${shootingStar.element}

  <!-- Upper-Right Celestial Moon / Sun with Bold Concentric Glow Rings -->
  <g class="wm-celestial" opacity="${fmt(celestialOpacity)}">
    <circle cx="${fmt(moonX)}" cy="${fmt(moonY)}" r="${fmt(moonR * 4.8)}" fill="url(#wm-moon-wash)" />
    ${concentricRings}
    <circle cx="${fmt(moonX)}" cy="${fmt(moonY)}" r="${fmt(moonR)}" fill="url(#wm-moon-grad)" />
    ${moonCraters.length > 0 ? `<g clip-path="url(#wm-moon-clip)">${moonCraters.join('')}</g>` : ''}
  </g>

  <!-- Stylized Geometric Pill-Shaped Layered Clouds -->
  ${config.showClouds ? buildGeometricCloudsSvg(width, height, moonX, moonY, moonR, rng, palette, config.weather, nightFactor, unit) : ''}

  <!-- Rolling Meadow Hills -->
  <g class="wm-hills">
    <!-- Far Meadow Hill -->
    <path d="${backHillPath}" fill="url(#wm-hill-back-grad)" />

    ${
      effectiveMist > 0.04
        ? `<rect x="0" y="${fmt(height * 0.5)}" width="${width}" height="${fmt(height * 0.22)}" fill="url(#wm-mist-grad)" opacity="${fmt(effectiveMist * 0.42)}" pointer-events="none" />`
        : ''
    }

    <!-- Optional Mid Meadow Hill (when ridgeCount >= 5) -->
    ${hillCount >= 3 ? `<path d="${midHillPath}" fill="url(#wm-hill-mid-grad)" />` : ''}

    ${
      effectiveMist > 0.06
        ? `<rect x="0" y="${fmt(height * 0.56)}" width="${width}" height="${fmt(height * 0.2)}" fill="url(#wm-mist-grad)" opacity="${fmt(effectiveMist * 0.3)}" pointer-events="none" />`
        : ''
    }

    <!-- Focal Crest Meadow Hill -->
    <path d="${focalHill.path}" fill="url(#wm-hill-focal-grad)" />

    <!-- Subtle Moonlit Rim Highlight Along the Focal Hill Crest -->
    <path d="${focalHill.path}" fill="none" stroke="${palette.celestial}" stroke-width="${fmt(1.6 * unit)}" opacity="${fmt(0.16 + nightFactor * 0.1)}" />

    <!-- Translucent Long Cast Shadow Down the Hill Slope -->
    ${ensemble.shadow}
  </g>

  <!-- Focal Hilltop Windmill, Cozy Glowing Cottage, Oak Tree & Tree Swing -->
  ${ensemble.structures}

  <!-- Weather Overlay -->
  ${buildWeatherOverlaySvg(width, height, rng, config.weather, palette, unit)}

  <!-- Subtle Vignette -->
  <rect width="${width}" height="${height}" fill="url(#wm-vignette)" pointer-events="none" />

  <!-- Poster Film Grain -->
  ${
    grainOpacity > 0.004
      ? `<rect width="${width}" height="${height}" filter="url(#wm-grain)" opacity="${fmt(grainOpacity)}" style="mix-blend-mode: overlay" pointer-events="none" />`
      : ''
  }
</svg>`;
}

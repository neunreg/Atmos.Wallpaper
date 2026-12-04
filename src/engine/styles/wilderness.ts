import type { ColorPalette, SceneConfig } from '../../types/scene';
import { createNoise1D, createRng, fbm1D, hashSeed, randomRange } from '../prng';

interface RidgeLayer {
  points: Array<{ x: number; y: number }>;
  color: string;
  depthRatio: number; // 0 = farthest, 1 = closest
  sampleY: (x: number) => number;
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

/**
 * Builds an organic, slender Pacific Northwest spruce/fir silhouette path
 * with drooping irregular boughs, natural left/right variation, and a grounded trunk.
 */
function buildPineTreePath(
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
  const crownHeight = height * 0.89;
  const spireDrop = height * randomRange(rng, 0.055, 0.08);
  const tierSpan = crownHeight - spireDrop;
  const tierStep = tierSpan / tiers;

  const spineX = (y: number): number => {
    const frac = Math.max(0, Math.min(1, (baseY - y) / height));
    return cx + lean * frac;
  };

  interface BoughSegment {
    startX: number;
    startY: number;
    ctrlX: number;
    ctrlY: number;
    tipX: number;
    tipY: number;
    notchX: number;
    notchY: number;
  }

  const buildSide = (dir: 1 | -1): BoughSegment[] => {
    const segs: BoughSegment[] = [];
    let prevX = topX;
    let prevY = topY;

    for (let i = 0; i < tiers; i++) {
      const u = (i + 1) / tiers; // 0..1 from spire toward base
      // Slender upper third, gracefully fuller mid-lower body, slightly tucked bottom skirt
      const baseProfile = 0.09 + Math.pow(u, 1.16) * 0.91;
      const skirtTuck = u > 0.84 ? 1 - ((u - 0.84) / 0.16) * 0.14 : 1;

      // Natural length variation + occasional subtle gap/short bough
      const isGap = i > 0 && i < tiers - 1 && rng() < 0.17;
      const lengthVar = isGap ? randomRange(rng, 0.64, 0.8) : randomRange(rng, 0.84, 1.18);
      const halfW = width * 0.5 * baseProfile * skirtTuck * lengthVar;

      // Subtle vertical stagger per bough while keeping monotonic downward progression
      const idealTipY = topY + spireDrop + (i + 1) * tierStep;
      const jitterY = randomRange(rng, -tierStep * 0.18, tierStep * 0.22);
      const tipY = Math.max(prevY + tierStep * 0.45, Math.min(topY + crownHeight, idealTipY + jitterY));
      const tipX = spineX(tipY) + dir * halfW;

      // Gently drooping bough curve from inner notch to outer tip
      const ctrlX = prevX + (tipX - prevX) * randomRange(rng, 0.52, 0.66);
      const ctrlY = prevY + (tipY - prevY) * randomRange(rng, 0.18, 0.36);

      // Crisp underside tuck back toward the trunk for the next bough
      const insetRatio = randomRange(rng, 0.25, 0.42) * (1 - u * 0.15);
      const tuckLift = tierStep * randomRange(rng, 0.04, 0.2);
      const notchY = Math.max(prevY + tierStep * 0.25, tipY - tuckLift);
      const notchX = spineX(notchY) + dir * halfW * insetRatio;

      segs.push({
        startX: prevX,
        startY: prevY,
        ctrlX,
        ctrlY,
        tipX,
        tipY,
        notchX,
        notchY,
      });

      prevX = notchX;
      prevY = notchY;
    }

    return segs;
  };

  const rightBoughs = buildSide(1);
  const leftBoughs = buildSide(-1);

  const parts: string[] = [`M ${fmt(topX)} ${fmt(topY)}`];

  // Right side: top spire down to bottom skirt
  for (let i = 0; i < rightBoughs.length; i++) {
    const b = rightBoughs[i];
    parts.push(`Q ${fmt(b.ctrlX)} ${fmt(b.ctrlY)} ${fmt(b.tipX)} ${fmt(b.tipY)}`);
    if (i < rightBoughs.length - 1) {
      parts.push(`L ${fmt(b.notchX)} ${fmt(b.notchY)}`);
    }
  }

  // Firmly seated trunk extending into the ridge so trees never float on steep slopes
  const trunkHalfW = Math.max(1.0, width * 0.075);
  const trunkTopY = topY + height * 0.87;
  const trunkBottom = baseY + height * 0.22;

  parts.push(
    `L ${fmt(cx + trunkHalfW)} ${fmt(trunkTopY)}`,
    `L ${fmt(cx + trunkHalfW)} ${fmt(trunkBottom)}`,
    `L ${fmt(cx - trunkHalfW)} ${fmt(trunkBottom)}`,
    `L ${fmt(cx - trunkHalfW)} ${fmt(trunkTopY)}`,
  );

  // Left side: bottom skirt back up to top spire (exact reverse of top-down boughs)
  for (let i = leftBoughs.length - 1; i >= 0; i--) {
    const b = leftBoughs[i];
    parts.push(`L ${fmt(b.tipX)} ${fmt(b.tipY)}`);
    parts.push(`Q ${fmt(b.ctrlX)} ${fmt(b.ctrlY)} ${fmt(b.startX)} ${fmt(b.startY)}`);
  }

  parts.push('Z');
  return parts.join(' ');
}

interface WatchtowerResult {
  svg: string;
  attachLeft: { x: number; y: number };
  attachRight: { x: number; y: number };
  topY: number;
}

/**
 * Iconic architectural Firewatch 4-bay lattice truss lookout tower (~250px tall at 1080p).
 */
function buildWatchtowerSvg(
  x: number,
  groundY: number,
  unit: number,
  silhouetteColor: string,
  accentLight: string,
  nightFactor: number,
): WatchtowerResult {
  const u = unit;

  // Vertical layout (~250 * u total height from groundY to lightning spire tip)
  const bayCount = 4;
  const bayHeight = 41.5 * u;
  const trussHeight = bayCount * bayHeight; // 166 * u
  const deckY = groundY - trussHeight;
  const deckThickness = 5.5 * u;
  const deckTopY = deckY - deckThickness;
  const cabHeight = 32 * u;
  const cabTopY = deckTopY - cabHeight;
  const roofPeakY = cabTopY - 20 * u;
  const spireTopY = roofPeakY - 27 * u;

  // Tapered truss widths
  const baseHalfW = 29.5 * u;
  const topHalfW = 15.2 * u;
  const legSpreadAt = (y: number): number => {
    const t = (groundY - y) / trussHeight; // 0 at ground, 1 at deckY
    return baseHalfW + (topHalfW - baseHalfW) * t;
  };

  // Footings extend slightly into the ridge so the tower never floats on slopes
  const footY = groundY + 18 * u;
  const footHalfW = legSpreadAt(footY);
  const innerLegRatio = 0.42;

  const trussParts: string[] = [];

  // Main outer tapered corner legs
  trussParts.push(
    `<line x1="${fmt(x - footHalfW)}" y1="${fmt(footY)}" x2="${fmt(x - topHalfW)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(3.2 * u)}" stroke-linecap="round" />`,
    `<line x1="${fmt(x + footHalfW)}" y1="${fmt(footY)}" x2="${fmt(x + topHalfW)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(3.2 * u)}" stroke-linecap="round" />`,
  );

  // Subtle inner rear/center truss columns for 3D lattice depth
  trussParts.push(
    `<line x1="${fmt(x - footHalfW * innerLegRatio)}" y1="${fmt(footY)}" x2="${fmt(x - topHalfW * innerLegRatio)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.65 * u)}" opacity="0.88" />`,
    `<line x1="${fmt(x + footHalfW * innerLegRatio)}" y1="${fmt(footY)}" x2="${fmt(x + topHalfW * innerLegRatio)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.65 * u)}" opacity="0.88" />`,
  );

  // 4 stacked structural bays: horizontal cross-beams + diagonal X-bracing + inner zigzag staircase
  const stairParts: string[] = [];
  for (let b = 0; b < bayCount; b++) {
    const yBot = groundY - b * bayHeight;
    const yTop = groundY - (b + 1) * bayHeight;
    const hwBot = legSpreadAt(yBot);
    const hwTop = legSpreadAt(yTop);

    // Horizontal cross-beam at top of each bay (plus bottom tie beam for bay 0)
    if (b === 0) {
      trussParts.push(
        `<line x1="${fmt(x - hwBot)}" y1="${fmt(yBot)}" x2="${fmt(x + hwBot)}" y2="${fmt(yBot)}" stroke="${silhouetteColor}" stroke-width="${fmt(2.2 * u)}" />`,
      );
    }
    trussParts.push(
      `<line x1="${fmt(x - hwTop)}" y1="${fmt(yTop)}" x2="${fmt(x + hwTop)}" y2="${fmt(yTop)}" stroke="${silhouetteColor}" stroke-width="${fmt(2.3 * u)}" />`,
    );

    // Clean diagonal X-bracing
    trussParts.push(
      `<line x1="${fmt(x - hwBot)}" y1="${fmt(yBot)}" x2="${fmt(x + hwTop)}" y2="${fmt(yTop)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.45 * u)}" />`,
      `<line x1="${fmt(x + hwBot)}" y1="${fmt(yBot)}" x2="${fmt(x - hwTop)}" y2="${fmt(yTop)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.45 * u)}" />`,
    );

    // Inner zigzag staircase alternating across each bay
    const goRight = b % 2 === 0;
    const sx0 = x + (goRight ? -hwBot * 0.64 : hwBot * 0.64);
    const sx1 = x + (goRight ? hwTop * 0.64 : -hwTop * 0.64);
    const railOffset = 5.2 * u;

    // Stair stringer + parallel handrail
    stairParts.push(
      `<line x1="${fmt(sx0)}" y1="${fmt(yBot)}" x2="${fmt(sx1)}" y2="${fmt(yTop)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.9 * u)}" />`,
      `<line x1="${fmt(sx0)}" y1="${fmt(yBot - railOffset)}" x2="${fmt(sx1)}" y2="${fmt(yTop - railOffset)}" stroke="${silhouetteColor}" stroke-width="${fmt(0.95 * u)}" opacity="0.82" />`,
    );

    // Tiny landing platform at bay top
    const landingW = 5.5 * u;
    const lx = goRight ? sx1 - landingW : sx1;
    stairParts.push(
      `<line x1="${fmt(lx)}" y1="${fmt(yTop)}" x2="${fmt(lx + landingW)}" y2="${fmt(yTop)}" stroke="${silhouetteColor}" stroke-width="${fmt(2.2 * u)}" />`,
    );
  }

  // Cantilevered catwalk deck & angled knee-braces
  const deckHalfW = 35 * u;
  const kneeDrop = 18 * u;
  const kneeLegHW = legSpreadAt(deckY + kneeDrop);
  const deckParts = `
    <!-- Knee braces supporting cantilevered balcony -->
    <line x1="${fmt(x - kneeLegHW)}" y1="${fmt(deckY + kneeDrop)}" x2="${fmt(x - deckHalfW + 3 * u)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(2.0 * u)}" />
    <line x1="${fmt(x + kneeLegHW)}" y1="${fmt(deckY + kneeDrop)}" x2="${fmt(x + deckHalfW - 3 * u)}" y2="${fmt(deckY)}" stroke="${silhouetteColor}" stroke-width="${fmt(2.0 * u)}" />
    <!-- Solid catwalk deck floor -->
    <rect x="${fmt(x - deckHalfW)}" y="${fmt(deckTopY)}" width="${fmt(deckHalfW * 2)}" height="${fmt(deckThickness)}" rx="${fmt(0.8 * u)}" fill="${silhouetteColor}" />
  `;

  // Wraparound observation railing: top rail, mid rail, and 11 crisp balustrade posts
  const railTopY = deckTopY - 12.5 * u;
  const railMidY = deckTopY - 6.4 * u;
  const railHalfW = deckHalfW - 1.2 * u;
  const postCount = 11;
  const railPosts: string[] = [];
  for (let p = 0; p < postCount; p++) {
    const px = x - railHalfW + (p / (postCount - 1)) * (railHalfW * 2);
    const isEnd = p === 0 || p === postCount - 1;
    railPosts.push(
      `<line x1="${fmt(px)}" y1="${fmt(railTopY)}" x2="${fmt(px)}" y2="${fmt(deckTopY)}" stroke="${silhouetteColor}" stroke-width="${fmt((isEnd ? 1.85 : 1.15) * u)}" />`,
    );
  }

  const railingSvg = `
    <line x1="${fmt(x - railHalfW)}" y1="${fmt(railTopY)}" x2="${fmt(x + railHalfW)}" y2="${fmt(railTopY)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.75 * u)}" stroke-linecap="round" />
    <line x1="${fmt(x - railHalfW)}" y1="${fmt(railMidY)}" x2="${fmt(x + railHalfW)}" y2="${fmt(railMidY)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.0 * u)}" />
    ${railPosts.join('\n      ')}
  `;

  // Wide lookout cab sitting on the deck with 7 bright glowing window panes
  const cabHalfW = 23.5 * u;
  const winBandY = cabTopY + 5.2 * u;
  const winBandH = 14.5 * u;
  const winInset = 2.4 * u;
  const winTotalW = (cabHalfW - winInset) * 2;
  const paneCount = 7;
  const mullionW = 1.45 * u;
  const paneW = (winTotalW - mullionW * (paneCount - 1)) / paneCount;

  // Windows glow warmly at dusk/night and remain crisp pale light in daytime
  const isGlowing = nightFactor > 0.12;
  const windowFillOpacity = isGlowing
    ? Math.min(0.98, 0.72 + nightFactor * 0.26)
    : 0.68;

  const windowPanes: string[] = [];
  for (let w = 0; w < paneCount; w++) {
    const px = x - cabHalfW + winInset + w * (paneW + mullionW);
    windowPanes.push(
      `<rect x="${fmt(px)}" y="${fmt(winBandY)}" width="${fmt(paneW)}" height="${fmt(winBandH)}" rx="${fmt(0.45 * u)}" fill="${accentLight}" opacity="${fmt(windowFillOpacity)}" />`,
    );
  }

  const windowHalo = isGlowing
    ? `<circle cx="${fmt(x)}" cy="${fmt(winBandY + winBandH * 0.5)}" r="${fmt(54 * u)}" fill="url(#rc-lamp-glow)" opacity="${fmt(Math.min(0.85, 0.32 + nightFactor * 0.55))}" />`
    : `<ellipse cx="${fmt(x)}" cy="${fmt(winBandY + winBandH * 0.5)}" rx="${fmt(30 * u)}" ry="${fmt(16 * u)}" fill="url(#rc-lamp-glow)" opacity="0.2" />`;

  // Overhanging pitched hip roof + left chimney pipe + center lightning spire
  const roofEaveHalfW = 37 * u;
  const roofRidgeHalfW = 8.5 * u;
  const roofEaveY = cabTopY + 2.2 * u;
  const roofLipY = cabTopY - 1.2 * u;

  // Tiny left chimney pipe rising from the left roof slope
  const chimneyX = x - 16.5 * u;
  const chimneyW = 3.8 * u;
  const chimneyH = 12 * u;
  const chimneyTopY = cabTopY - 15.5 * u;

  const svg = `
    <g class="rc-landmark-watchtower">
      <!-- Window glow halo -->
      ${windowHalo}

      <!-- 4-bay tapered lattice truss -->
      ${trussParts.join('\n      ')}

      <!-- Inner zigzag staircase -->
      ${stairParts.join('\n      ')}

      <!-- Cantilevered balcony deck & knee braces -->
      ${deckParts}

      <!-- Lookout cab body -->
      <rect x="${fmt(x - cabHalfW)}" y="${fmt(cabTopY)}" width="${fmt(cabHalfW * 2)}" height="${fmt(cabHeight)}" fill="${silhouetteColor}" />

      <!-- 7 glowing panoramic window panes -->
      ${windowPanes.join('\n      ')}

      <!-- Wraparound catwalk railing (in front of lower cab) -->
      ${railingSvg}

      <!-- Left chimney pipe + rain cap -->
      <rect x="${fmt(chimneyX)}" y="${fmt(chimneyTopY)}" width="${fmt(chimneyW)}" height="${fmt(chimneyH)}" fill="${silhouetteColor}" />
      <rect x="${fmt(chimneyX - 1.1 * u)}" y="${fmt(chimneyTopY - 1.4 * u)}" width="${fmt(chimneyW + 2.2 * u)}" height="${fmt(1.6 * u)}" rx="${fmt(0.4 * u)}" fill="${silhouetteColor}" />

      <!-- Overhanging pitched hip roof -->
      <polygon points="${fmt(x - roofEaveHalfW)},${fmt(roofEaveY)} ${fmt(x - roofEaveHalfW + 1.5 * u)},${fmt(roofLipY)} ${fmt(x - roofRidgeHalfW)},${fmt(roofPeakY)} ${fmt(x + roofRidgeHalfW)},${fmt(roofPeakY)} ${fmt(x + roofEaveHalfW - 1.5 * u)},${fmt(roofLipY)} ${fmt(x + roofEaveHalfW)},${fmt(roofEaveY)}" fill="${silhouetteColor}" />

      <!-- Center spire / lightning rod -->
      <line x1="${fmt(x)}" y1="${fmt(roofPeakY + 1 * u)}" x2="${fmt(x)}" y2="${fmt(spireTopY)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.8 * u)}" stroke-linecap="round" />
      <line x1="${fmt(x - 4.5 * u)}" y1="${fmt(spireTopY + 9 * u)}" x2="${fmt(x + 4.5 * u)}" y2="${fmt(spireTopY + 9 * u)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.2 * u)}" stroke-linecap="round" />
      <circle cx="${fmt(x)}" cy="${fmt(spireTopY + 3.2 * u)}" r="${fmt(1.6 * u)}" fill="${silhouetteColor}" />
    </g>
  `;

  return {
    svg,
    attachLeft: { x: x - cabHalfW, y: cabTopY + 8 * u },
    attachRight: { x: x + cabHalfW, y: cabTopY + 8 * u },
    topY: spireTopY,
  };
}

/**
 * Slender wooden utility poles stepping down the hillside with realistic sagging catenary cables.
 * When `startWithPole` is true (no building landmark), places a grounded starting pole at
 * `startPt.x` on the ridge so cables never float in mid-air.
 */
function buildPowerLinesSvg(
  startPt: { x: number; y: number },
  direction: -1 | 1,
  layer: RidgeLayer,
  width: number,
  unit: number,
  color: string,
  startWithPole = false,
): string {
  const u = unit;
  const stepX = width * 0.145;
  const poleCount = 3;

  interface PoleAnchor {
    x: number;
    topY: number;
    armY: number;
    armHalfW: number;
    baseY: number;
    scale: number;
  }

  const poles: PoleAnchor[] = [];
  const startIdx = startWithPole ? 0 : 1;

  for (let i = startIdx; i <= poleCount; i++) {
    const px =
      i === 0
        ? startPt.x
        : startPt.x + direction * stepX * i * (0.94 + i * 0.04);
    if (px < width * 0.04 || px > width * 0.96) break;
    const baseY = layer.sampleY(px) + 6 * u;
    const scale = Math.max(0.54, 1 - (i - startIdx) * 0.13);
    const poleH = 82 * u * scale;
    const topY = baseY - poleH;
    const armY = topY + 9 * u * scale;
    const armHalfW = 13.5 * u * scale;
    poles.push({ x: px, topY, armY, armHalfW, baseY, scale });
  }

  if (poles.length === 0) return '';

  const parts: string[] = [];

  // Draw grounded wooden utility poles (mast, cross-arm, diagonal braces, insulators)
  for (let i = 0; i < poles.length; i++) {
    const p = poles[i];
    const scale = p.scale;
    const topW = 1.6 * u * scale;
    const botW = 3.2 * u * scale;

    // Tapered wooden mast firmly planted into the ridge
    parts.push(
      `<polygon points="${fmt(p.x - topW * 0.5)},${fmt(p.topY)} ${fmt(p.x + topW * 0.5)},${fmt(p.topY)} ${fmt(p.x + botW * 0.5)},${fmt(p.baseY + 12 * u)} ${fmt(p.x - botW * 0.5)},${fmt(p.baseY + 12 * u)}" fill="${color}" />`,
    );
    // Horizontal cross-arm
    parts.push(
      `<line x1="${fmt(p.x - p.armHalfW)}" y1="${fmt(p.armY)}" x2="${fmt(p.x + p.armHalfW)}" y2="${fmt(p.armY)}" stroke="${color}" stroke-width="${fmt(2.1 * u * scale)}" stroke-linecap="round" />`,
    );
    // Diagonal cross-arm braces
    parts.push(
      `<line x1="${fmt(p.x - p.armHalfW * 0.52)}" y1="${fmt(p.armY)}" x2="${fmt(p.x)}" y2="${fmt(p.armY + 9 * u * scale)}" stroke="${color}" stroke-width="${fmt(1.0 * u * scale)}" />`,
      `<line x1="${fmt(p.x + p.armHalfW * 0.52)}" y1="${fmt(p.armY)}" x2="${fmt(p.x)}" y2="${fmt(p.armY + 9 * u * scale)}" stroke="${color}" stroke-width="${fmt(1.0 * u * scale)}" />`,
    );
    // Tiny insulator pins on the cross-arm
    const insH = 2.6 * u * scale;
    for (const offset of [-0.82, 0.82]) {
      const ix = p.x + p.armHalfW * offset;
      parts.push(
        `<line x1="${fmt(ix)}" y1="${fmt(p.armY)}" x2="${fmt(ix)}" y2="${fmt(p.armY - insH)}" stroke="${color}" stroke-width="${fmt(1.5 * u * scale)}" stroke-linecap="round" />`,
      );
    }
  }

  // Draw two parallel sagging quadratic catenary cables
  const cableOffsets = [-0.78, 0.78];
  for (let c = 0; c < cableOffsets.length; c++) {
    const off = cableOffsets[c];
    const poleAnchors = poles.map((p) => ({
      x: p.x + p.armHalfW * off,
      y: p.armY - 1.5 * u * p.scale,
    }));

    const wireAnchors: Array<{ x: number; y: number }> = startWithPole
      ? poleAnchors
      : [{ x: startPt.x, y: startPt.y + c * 4.5 * u }, ...poleAnchors];

    // Final span dipping into the forest treeline
    const lastPole = poles[poles.length - 1];
    const forestX = Math.max(0, Math.min(width, lastPole.x + direction * stepX * 0.95));
    const forestY = layer.sampleY(forestX) + 12 * u;
    wireAnchors.push({ x: forestX, y: forestY });

    const dSegments: string[] = [`M ${fmt(wireAnchors[0].x)} ${fmt(wireAnchors[0].y)}`];
    for (let s = 0; s < wireAnchors.length - 1; s++) {
      const a = wireAnchors[s];
      const b = wireAnchors[s + 1];
      const span = Math.hypot(b.x - a.x, b.y - a.y);
      const sag = Math.min(54 * u, span * 0.145) + c * 2.5 * u;
      const cx = (a.x + b.x) * 0.5;
      const cy = (a.y + b.y) * 0.5 + sag;
      dSegments.push(`Q ${fmt(cx)} ${fmt(cy)} ${fmt(b.x)} ${fmt(b.y)}`);
    }

    parts.push(
      `<path d="${dSegments.join(' ')}" fill="none" stroke="${color}" stroke-width="${fmt((c === 0 ? 1.35 : 1.05) * u)}" opacity="${c === 0 ? '0.92' : '0.72'}" />`,
    );
  }

  return `<g class="rc-power-lines">${parts.join('\n      ')}</g>`;
}

/**
 * Cozy A-Frame wilderness cabin with chimney smoke and warm triangular window.
 */
function buildCabinSvg(
  x: number,
  groundY: number,
  unit: number,
  silhouetteColor: string,
  accentLight: string,
  mistColor: string,
  nightFactor: number,
): string {
  const s = unit * 1.25;
  const w = 38 * s;
  const h = 36 * s;
  const base = groundY + 8 * s;

  return `
    <g class="rc-landmark-cabin">
      <!-- Chimney & gentle curling smoke -->
      <rect x="${fmt(x + 8 * s)}" y="${fmt(base - h * 0.92)}" width="${fmt(4.4 * s)}" height="${fmt(15 * s)}" fill="${silhouetteColor}" />
      <path d="M ${fmt(x + 10 * s)} ${fmt(base - h * 0.98)} C ${fmt(x + 5 * s)} ${fmt(base - h * 1.38)}, ${fmt(x + 17 * s)} ${fmt(base - h * 1.66)}, ${fmt(x + 13 * s)} ${fmt(base - h * 2.15)}" fill="none" stroke="${mistColor}" stroke-width="${fmt(2.8 * s)}" stroke-linecap="round" opacity="0.34" />

      <!-- A-Frame silhouette -->
      <polygon points="${fmt(x - w * 0.58)},${fmt(base)} ${fmt(x)},${fmt(base - h)} ${fmt(x + w * 0.58)},${fmt(base)}" fill="${silhouetteColor}" />

      <!-- Warm window glow -->
      ${
        nightFactor > 0.08
          ? `<circle cx="${fmt(x)}" cy="${fmt(base - h * 0.34)}" r="${fmt(30 * s)}" fill="url(#rc-lamp-glow)" opacity="${fmt(Math.min(0.8, nightFactor * 0.78))}" />`
          : ''
      }
      <polygon points="${fmt(x - 7.5 * s)},${fmt(base - 8.5 * s)} ${fmt(x)},${fmt(base - 22.5 * s)} ${fmt(x + 7.5 * s)},${fmt(base - 8.5 * s)}" fill="${accentLight}" opacity="${fmt(Math.min(0.98, 0.45 + nightFactor * 0.55))}" />
      <line x1="${fmt(x)}" y1="${fmt(base - 22.5 * s)}" x2="${fmt(x)}" y2="${fmt(base - 8.5 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.25 * s)}" />
      <line x1="${fmt(x - 4.5 * s)}" y1="${fmt(base - 14.5 * s)}" x2="${fmt(x + 4.5 * s)}" y2="${fmt(base - 14.5 * s)}" stroke="${silhouetteColor}" stroke-width="${fmt(1.1 * s)}" />
    </g>
  `;
}

/**
 * Firewatch-style lookout hiker with backpack standing on a rocky cliff outcrop,
 * hand raised to their brow gazing out over the valley.
 */
function buildHikerSvg(
  x: number,
  groundY: number,
  unit: number,
  silhouetteColor: string,
  facingLeft: boolean,
): string {
  const s = unit * 1.15;
  const dir = facingLeft ? -1 : 1;

  // Rocky foreground cliff outcrop beneath the hiker
  const rockPath = [
    `M ${fmt(x - 68 * s)} ${fmt(groundY + 58 * s)}`,
    `L ${fmt(x - 52 * s)} ${fmt(groundY + 18 * s)}`,
    `L ${fmt(x - 32 * s)} ${fmt(groundY + 5 * s)}`,
    `L ${fmt(x - 14 * s)} ${fmt(groundY - 1 * s)}`,
    `L ${fmt(x + 18 * s)} ${fmt(groundY - 1 * s)}`,
    `L ${fmt(x + 36 * s)} ${fmt(groundY + 8 * s)}`,
    `L ${fmt(x + 56 * s)} ${fmt(groundY + 26 * s)}`,
    `L ${fmt(x + 76 * s)} ${fmt(groundY + 62 * s)}`,
    'Z',
  ].join(' ');

  // Hiker local coordinate transform: origin at feet (x, groundY), flipped horizontally if facingLeft
  // In local coords: +X is forward (direction hiker looks), -Y is upward
  const transform = `translate(${fmt(x)}, ${fmt(groundY)}) scale(${fmt(dir * s)}, ${fmt(s)})`;

  return `
    <g class="rc-landmark-hiker">
      <!-- Rugged rocky cliff outcrop -->
      <path d="${rockPath}" fill="${silhouetteColor}" />

      <!-- Lookout hiker silhouette -->
      <g transform="${transform}" fill="${silhouetteColor}">
        <!-- Back leg (planted firm) -->
        <path d="M -5 2 L -11 -26 L -4 -27 L 0 2 Z" />
        <!-- Front leg (slightly forward on the ledge) -->
        <path d="M 4 2 L 2 -27 L 9 -26 L 12 2 Z" />
        <!-- Boots -->
        <rect x="-7" y="-2" width="9" height="4" rx="1.5" />
        <rect x="4" y="-2" width="10" height="4" rx="1.5" />

        <!-- Torso leaning slightly forward toward the overlook -->
        <path d="M -9 -25 L -7 -52 Q -2 -56 7 -53 L 10 -25 Z" />

        <!-- Hiking backpack with top sleeping pad roll -->
        <rect x="-21" y="-54" width="13" height="25" rx="3.5" />
        <ellipse cx="-14.5" cy="-56.5" rx="6.5" ry="3.4" />
        <rect x="-22.5" y="-44" width="4" height="11" rx="1.5" />

        <!-- Neck & Head (wearing subtle brimmed ranger cap) -->
        <rect x="-1" y="-59" width="5.5" height="6" />
        <circle cx="3" cy="-63.5" r="6.2" />
        <path d="M 5 -66.5 L 13 -65 L 6 -63 Z" />

        <!-- Raised arm with hand shielding brow -->
        <path d="M 6 -49 L 15 -56 L 11 -64.5 L 7.5 -63.5 L 10.5 -56.5 L 4 -52 Z" />

        <!-- Back arm holding trekking pole -->
        <path d="M -3 -48 L -6 -32 L -1 -31 L 1 -46 Z" />
        <line x1="-5" y1="-36" x2="17" y2="2" stroke="${silhouetteColor}" stroke-width="1.8" stroke-linecap="round" />
      </g>
    </g>
  `;
}

/**
 * Delicate winding S-curve alpine river emerging from the lowest valley saddle
 * of the mid-valley ridge, safely away from the lookout, and naturally occluded
 * by the closer ridge in front of it.
 */
function buildRiverSvg(
  width: number,
  height: number,
  unit: number,
  valleyLayer: RidgeLayer,
  avoidX: number,
  rng: () => number,
  palette: ColorPalette,
): string {
  // Search the left-to-center region (0.18..0.52 * width) for the lowest valley saddle (max Y),
  // staying safely clear of the lookout position on the right.
  const minX = width * 0.18;
  const maxX = Math.max(minX + width * 0.08, Math.min(width * 0.52, avoidX - width * 0.16));

  let saddle = { x: width * 0.34, y: valleyLayer.sampleY(width * 0.34) };
  let foundSaddle = false;
  for (const pt of valleyLayer.points) {
    if (pt.x >= minX && pt.x <= maxX) {
      if (!foundSaddle || pt.y > saddle.y) {
        saddle = pt;
        foundSaddle = true;
      }
    }
  }

  const startX = saddle.x;
  const startY = saddle.y + 4 * unit;
  const endY = height * 0.96;
  const phase = randomRange(rng, -0.35, 0.35);
  const safeRightLimit = avoidX - width * 0.15;

  // Tapered ribbon polygon built from left and right banks along a refined perspective S-curve
  const steps = 36;
  const sampleCenter = (t: number): { x: number; y: number } => {
    const y = startY + (endY - startY) * t;
    const wave =
      Math.sin(t * Math.PI * 2.15 + phase) * width * (0.018 + t * 0.044) +
      Math.cos(t * Math.PI * 1.15) * width * 0.01;
    const drift = -width * 0.025 * t;
    const rawX = startX + drift + wave;
    const x = Math.max(width * 0.08, Math.min(safeRightLimit, rawX));
    return { x, y };
  };

  const leftBank: string[] = [];
  const rightBank: string[] = [];
  const centerLine: string[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = sampleCenter(t);
    // Graceful, refined perspective widening from distant stream to soft valley river
    const halfW = width * (0.0018 + Math.pow(t, 1.75) * (0.016 - 0.0018));

    if (i === 0) {
      leftBank.push(`M ${fmt(pt.x - halfW)} ${fmt(pt.y)}`);
      centerLine.push(`M ${fmt(pt.x)} ${fmt(pt.y)}`);
    } else {
      leftBank.push(`L ${fmt(pt.x - halfW)} ${fmt(pt.y)}`);
      centerLine.push(`L ${fmt(pt.x)} ${fmt(pt.y)}`);
    }
    rightBank.unshift(`L ${fmt(pt.x + halfW)} ${fmt(pt.y)}`);
  }

  const ribbonPath = [...leftBank, ...rightBank, 'Z'].join(' ');
  const shimmerPath = centerLine.join(' ');

  return `
    <g class="rc-alpine-river">
      <!-- Soft atmospheric valley mist around river -->
      <path d="${ribbonPath}" fill="${palette.mistColor}" opacity="0.16" filter="url(#rc-river-blur)" />
      <!-- Refined translucent valley river ribbon -->
      <path d="${ribbonPath}" fill="url(#rc-river-grad)" opacity="0.62" />
      <!-- Delicate specular highlight thread -->
      <path d="${shimmerPath}" fill="none" stroke="${palette.skyHorizon}" stroke-width="${fmt(Math.max(0.9, width * 0.0009))}" stroke-linecap="round" opacity="0.34" />
    </g>
  `;
}

/**
 * Rich 3-layer volumetric cumulus cloud builder:
 * 1. Sunlit Crown / Top Rim Layer (celestial / skyHorizon tinted, shifted toward light)
 * 2. Volumetric Main Body Layer (overlapping rounded cumulus puffs with gently undulating undersides)
 * 3. Shaded Under-Belly / Depth Layer (skyMid / ridges[0] tinted with soft atmospheric depth)
 */
function buildCloudsSvg(
  width: number,
  height: number,
  unit: number,
  celestialX: number,
  rng: () => number,
  palette: ColorPalette,
  weather: SceneConfig['weather'],
  nightFactor: number,
): string {
  const cloudCount =
    weather === 'overcast' || weather === 'storm'
      ? 8
      : weather === 'rain' || weather === 'snow'
        ? 6
        : 4;

  const baseOpacity =
    weather === 'overcast' || weather === 'storm'
      ? 0.52
      : weather === 'rain'
        ? 0.44
        : 0.34 * (1 - nightFactor * 0.35);

  const cloudParts: string[] = [];

  for (let i = 0; i < cloudCount; i++) {
    // Distribute clouds gracefully across the sky without awkward clumping
    const bandStart = (i / cloudCount) * 0.84 + 0.06;
    const bandEnd = ((i + 1) / cloudCount) * 0.84 + 0.08;
    const cx = width * randomRange(rng, bandStart, bandEnd);
    const cy = randomRange(rng, height * 0.11, height * 0.37);
    const cw = randomRange(rng, width * 0.14, width * 0.27);
    const ch = randomRange(rng, height * 0.032, height * 0.064);

    // Subtle horizontal light shift toward the sun/moon
    const lightDir = celestialX >= cx ? 1 : -1;
    const crownDx = lightDir * ch * 0.12;
    const crownDy = -ch * 0.16;

    interface Puff {
      x: number;
      y: number;
      rx: number;
      ry: number;
      isCrown: boolean;
      isBelly: boolean;
    }

    const puffs: Puff[] = [];
    const lobeCount = Math.floor(randomRange(rng, 5, 8)); // 5..7 main cumulus lobes

    // Upper & mid billowing cumulus lobes with varied radii
    for (let l = 0; l < lobeCount; l++) {
      const t = lobeCount === 1 ? 0.5 : l / (lobeCount - 1); // 0..1 left to right
      const bell = Math.sin(t * Math.PI); // tallest in center, tapering smoothly at flanks
      const px = cx + (t - 0.5) * cw * 0.82 + randomRange(rng, -cw * 0.04, cw * 0.04);
      const puffR = ch * (0.42 + bell * 0.56) * randomRange(rng, 0.86, 1.16);
      const py = cy - bell * ch * 0.44 + randomRange(rng, -ch * 0.08, ch * 0.1);
      const rx = puffR * randomRange(rng, 1.08, 1.38);
      const ry = puffR * randomRange(rng, 0.82, 1.04);

      puffs.push({
        x: px,
        y: py,
        rx,
        ry,
        isCrown: bell > 0.32,
        isBelly: false,
      });
    }

    // Soft pillowy lower-belly puffs creating a gently undulating underside (never flat!)
    const bellyCount = Math.max(4, lobeCount - 1);
    for (let b = 0; b < bellyCount; b++) {
      const t = bellyCount === 1 ? 0.5 : b / (bellyCount - 1);
      const bell = Math.sin(t * Math.PI);
      const px = cx + (t - 0.5) * cw * 0.78 + randomRange(rng, -cw * 0.03, cw * 0.03);
      const undulate = Math.sin(t * Math.PI * 2.4 + i * 1.7) * ch * 0.12;
      const py = cy + ch * (0.14 + bell * 0.08) + undulate;
      const rx = ch * (0.58 + bell * 0.45) * randomRange(rng, 0.95, 1.25);
      const ry = ch * (0.3 + bell * 0.2) * randomRange(rng, 0.88, 1.12);

      puffs.push({
        x: px,
        y: py,
        rx,
        ry,
        isCrown: false,
        isBelly: true,
      });
    }

    const opScale = randomRange(rng, 0.76, 1.14);
    const bodyOp = Math.min(0.68, baseOpacity * opScale);
    const crownOp = Math.min(0.62, bodyOp * (isDarkWeather(weather) ? 0.58 : 0.92));
    const shadowOp = Math.min(0.42, bodyOp * (isDarkWeather(weather) ? 0.82 : 0.62));

    // Layer 1: Sunlit Crown / Top Rim (shifted upward toward the light)
    const crownShapes = puffs
      .filter((p) => p.isCrown)
      .map(
        (p) =>
          `<ellipse cx="${fmt(p.x + crownDx)}" cy="${fmt(p.y + crownDy)}" rx="${fmt(p.rx * 1.04)}" ry="${fmt(p.ry * 1.02)}" />`,
      )
      .join('');

    // Layer 2: Volumetric Main Body (unified cumulus silhouette with undulating underside)
    const bodyShapes = puffs
      .map(
        (p) =>
          `<ellipse cx="${fmt(p.x)}" cy="${fmt(p.y)}" rx="${fmt(p.rx)}" ry="${fmt(p.ry)}" />`,
      )
      .join('');

    // Inner mid-upper sunlit highlight puffs for multi-layered volume
    const innerHighlightShapes = puffs
      .filter((p) => p.isCrown)
      .map(
        (p) =>
          `<ellipse cx="${fmt(p.x + crownDx * 0.65)}" cy="${fmt(p.y - p.ry * 0.14)}" rx="${fmt(p.rx * 0.82)}" ry="${fmt(p.ry * 0.72)}" />`,
      )
      .join('');

    // Layer 3: Shaded Under-Belly / Depth Layer (shifted down, soft atmospheric shadow)
    const bellyShapes = puffs
      .filter((p) => p.isBelly)
      .map(
        (p) =>
          `<ellipse cx="${fmt(p.x - crownDx * 0.45)}" cy="${fmt(p.y + ch * 0.12)}" rx="${fmt(p.rx * 0.96)}" ry="${fmt(p.ry * 0.86)}" />`,
      )
      .join('');

    const deepCoreShapes = puffs
      .filter((p) => p.isBelly)
      .map(
        (p) =>
          `<ellipse cx="${fmt(p.x - crownDx * 0.6)}" cy="${fmt(p.y + ch * 0.2)}" rx="${fmt(p.rx * 0.72)}" ry="${fmt(p.ry * 0.58)}" />`,
      )
      .join('');

    cloudParts.push(`
      <g class="rc-cloud">
        <!-- Soft atmospheric depth shadow behind under-belly -->
        <g fill="${palette.skyMid}" opacity="${fmt(shadowOp * 0.68)}" filter="url(#rc-cloud-soft)">
          ${bellyShapes}
        </g>
        <!-- Layer 1: Sunlit Crown / Top Rim -->
        <g fill="${nightFactor > 0.5 ? palette.skyHorizon : palette.celestial}" opacity="${fmt(crownOp)}">
          ${crownShapes}
        </g>
        <!-- Layer 2: Volumetric Main Body -->
        <g fill="${palette.mistColor}" opacity="${fmt(bodyOp)}">
          ${bodyShapes}
        </g>
        <!-- Subtle inner sunlit puff highlight -->
        <g fill="${palette.skyHorizon}" opacity="${fmt(crownOp * 0.42)}">
          ${innerHighlightShapes}
        </g>
        <!-- Layer 3: Shaded Under-Belly / 3D Depth -->
        <g fill="${palette.skyMid}" opacity="${fmt(shadowOp * 0.72)}" filter="url(#rc-cloud-soft)">
          ${bellyShapes}
        </g>
        <g fill="${palette.ridges[0]}" opacity="${fmt(shadowOp * 0.45)}" filter="url(#rc-cloud-soft)">
          ${deepCoreShapes}
        </g>
      </g>
    `);
  }

  return `<g class="rc-clouds" data-unit="${fmt(unit)}">${cloudParts.join('')}</g>`;
}

function isDarkWeather(weather: SceneConfig['weather']): boolean {
  return weather === 'storm' || weather === 'overcast' || weather === 'rain';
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

  const starCount = Math.round(95 + (width / 1920) * 65);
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

/**
 * Graceful flock of 10–14 varied small birds curving smoothly near the watchtower / sky.
 */
function buildBirdsSvg(
  width: number,
  height: number,
  rng: () => number,
  color: string,
  nightFactor: number,
  weather: SceneConfig['weather'],
  focusX: number,
  focusY: number,
): string {
  if (nightFactor > 0.78 || weather === 'storm' || weather === 'rain') return '';

  const unit = Math.min(width, height) / 1080;
  const count = Math.floor(randomRange(rng, 10, 15)); // 10..14 birds
  const anchorX = Math.max(width * 0.18, Math.min(width * 0.82, focusX - width * 0.08));
  const anchorY = Math.max(height * 0.16, Math.min(height * 0.42, focusY - height * 0.06));

  const birds: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const spread = (t - 0.5) * width * 0.24;
    const curveY = Math.sin(t * Math.PI * 1.45) * 44 * unit - (t - 0.5) * 34 * unit;
    const bx = anchorX + spread + randomRange(rng, -14, 14) * unit;
    const by = anchorY + curveY + randomRange(rng, -11, 11) * unit;

    // Distant smaller birds near the tail of the flock, crisp larger birds near the lead
    const depthScale = 0.68 + Math.sin(t * Math.PI) * 0.42;
    const span = randomRange(rng, 6.2, 11.2) * unit * depthScale;
    const lift = span * randomRange(rng, 0.3, 0.48);
    const tilt = randomRange(rng, -0.18, 0.18);
    const strokeW = Math.max(1.0, 1.65 * unit * depthScale);
    const op = randomRange(rng, 0.56, 0.86) * (1 - nightFactor * 0.35);

    const lx = bx - span;
    const ly = by + lift * (0.28 + tilt);
    const rx = bx + span;
    const ry = by + lift * (0.28 - tilt);

    birds.push(
      `<path d="M ${fmt(lx)} ${fmt(ly)} Q ${fmt(bx - span * 0.44)} ${fmt(by - lift)} ${fmt(bx)} ${fmt(by)} Q ${fmt(bx + span * 0.44)} ${fmt(by - lift)} ${fmt(rx)} ${fmt(ry)}" fill="none" stroke="${color}" stroke-width="${fmt(strokeW)}" stroke-linecap="round" opacity="${fmt(op)}" />`,
    );
  }

  return `<g class="rc-birds">${birds.join('')}</g>`;
}

function buildWeatherOverlaySvg(
  width: number,
  height: number,
  rng: () => number,
  weather: SceneConfig['weather'],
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

  return '';
}

/**
 * Renders the Firewatch Lookout wilderness wallpaper style as a crisp, self-contained SVG string.
 */
export function renderWildernessSvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  const baseSeed = hashSeed(config.seed || 'ridgecraft');
  const rng = createRng(baseSeed);
  const unit = Math.min(width, height) / 1080;

  // Celestial arc based on time of day
  const h = ((config.timeOfDay % 24) + 24) % 24;
  const dayArc = isNight
    ? (h >= 20 ? h - 20 : h + 4) / 10
    : Math.max(0, Math.min(1, (h - 5.5) / 14.5));

  const celestialX = width * (0.16 + dayArc * 0.68);
  const arcElevation = Math.sin(Math.max(0.08, Math.min(0.92, dayArc)) * Math.PI);
  const celestialY = height * (0.55 - arcElevation * 0.34);
  const celestialRadius = Math.min(width, height) * (isNight ? 0.044 : 0.068);

  // Build layered mountain ridges
  const ridgeCount = Math.max(4, Math.min(6, Math.round(config.ridgeCount)));
  const ridgeColors = palette.ridges.slice(palette.ridges.length - ridgeCount);
  const layers: RidgeLayer[] = [];

  const samples = Math.max(100, Math.round(width / 15));
  const aspectScale = Math.max(0.8, width / height / (16 / 9));

  for (let i = 0; i < ridgeCount; i++) {
    const depthRatio = ridgeCount === 1 ? 1 : i / (ridgeCount - 1);
    const noise = createNoise1D(baseSeed + (i + 1) * 7919);
    const offset = randomRange(rng, 0, 120);

    const baseY = height * (0.45 + depthRatio * 0.39);
    const amplitude = height * (0.22 - depthRatio * 0.085);
    const freq = (1.6 + depthRatio * 1.45) * aspectScale;
    const isForeground = i === ridgeCount - 1;

    const sampleY = (x: number): number => {
      const nx = x / width;
      const raw = fbm1D(noise, offset + nx * freq, i < 2 ? 5 : 4, 2.05, 0.48);
      const ridgeShape = i < 2 ? 1 - Math.abs(raw * 2 - 1) * 0.85 : raw;
      const valleyDip = isForeground
        ? Math.cos((nx - 0.5) * Math.PI * 2) * height * 0.052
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

  // Choose prominent ridge crest for watchtower / cabin on the 2nd-closest ridge
  const landmarkLayerIndex = Math.max(0, ridgeCount - 2);
  const landmarkLayer = layers[landmarkLayerIndex];
  const landmarkRegionStart = Math.floor(samples * 0.6);
  const landmarkRegionEnd = Math.floor(samples * 0.8);
  let bestPoint = landmarkLayer.points[Math.floor(samples * 0.7)];
  for (let idx = landmarkRegionStart; idx <= landmarkRegionEnd; idx++) {
    if (landmarkLayer.points[idx].y < bestPoint.y) {
      bestPoint = landmarkLayer.points[idx];
    }
  }

  // Choose rocky outcrop crest on the closest ridge for the hiker
  const fgLayerIndex = ridgeCount - 1;
  const fgLayer = layers[fgLayerIndex];
  const hikerX = width * 0.74;
  const hikerY = fgLayer.sampleY(hikerX) - 6 * unit;

  const effectiveMist = Math.min(
    1,
    config.mistIntensity +
      (config.weather === 'mist' ? 0.42 : config.weather === 'rain' ? 0.16 : 0),
  );

  const riverLayerIndex = Math.max(1, ridgeCount - 3);
  const ridgeSvgParts: string[] = [];
  let birdFocusX = bestPoint.x;
  let birdFocusY = bestPoint.y - 170 * unit;

  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const pathCommands = [
      `M 0 ${height}`,
      ...layer.points.map((pt) => `L ${fmt(pt.x)} ${fmt(pt.y)}`),
      `L ${width} ${height}`,
      'Z',
    ].join(' ');

    // Atmospheric mist band behind every ridge except the farthest
    if (i > 0 && effectiveMist > 0.03) {
      const mistTop = height * (0.36 + layer.depthRatio * 0.34);
      const mistH = height * (0.28 + effectiveMist * 0.12);
      const mistOpacity = effectiveMist * (0.48 - layer.depthRatio * 0.22);
      ridgeSvgParts.push(
        `<rect x="0" y="${fmt(mistTop)}" width="${width}" height="${fmt(mistH)}" fill="url(#rc-mist-grad)" opacity="${fmt(Math.max(0.04, mistOpacity))}" />`,
      );
    }

    // Landmark on 2nd-closest ridge (watchtower or cabin) + optional power lines
    if (i === landmarkLayerIndex) {
      if (config.landmark === 'watchtower') {
        const wt = buildWatchtowerSvg(
          bestPoint.x,
          bestPoint.y + 4 * unit,
          unit,
          layer.color,
          palette.accentLight,
          nightFactor,
        );
        birdFocusX = bestPoint.x;
        birdFocusY = wt.topY + 28 * unit;

        if (config.showPowerLines) {
          ridgeSvgParts.push(
            buildPowerLinesSvg(wt.attachLeft, -1, layer, width, unit, layer.color),
          );
        }
        ridgeSvgParts.push(wt.svg);
      } else if (config.landmark === 'cabin') {
        if (config.showPowerLines) {
          ridgeSvgParts.push(
            buildPowerLinesSvg(
              { x: bestPoint.x - 9.5 * unit, y: bestPoint.y - 14 * unit },
              -1,
              layer,
              width,
              unit,
              layer.color,
              false,
            ),
          );
        }
        ridgeSvgParts.push(
          buildCabinSvg(
            bestPoint.x,
            bestPoint.y + 4 * unit,
            unit,
            layer.color,
            palette.accentLight,
            palette.mistColor,
            nightFactor,
          ),
        );
      } else if (config.showPowerLines) {
        ridgeSvgParts.push(
          buildPowerLinesSvg(
            { x: bestPoint.x, y: bestPoint.y },
            -1,
            layer,
            width,
            unit,
            layer.color,
            true,
          ),
        );
      }
    }

    // Main ridge silhouette
    ridgeSvgParts.push(`<path d="${pathCommands}" fill="${layer.color}" />`);

    // Gleaming S-curve alpine river snaking through the mid-valley mist
    if (config.showRiver && i === riverLayerIndex) {
      ridgeSvgParts.push(
        buildRiverSvg(width, height, unit, layer, bestPoint.x, rng, palette),
      );
    }

    // Crisp varied pine silhouettes on the closest 3 ridges
    const isForested = i >= ridgeCount - 3;
    if (isForested && config.treeDensity > 0.02) {
      const forestOrder = i - (ridgeCount - 3); // 0, 1, 2 (closest)
      const treeNoise = createNoise1D(baseSeed + (i + 11) * 3571);
      const treeRng = createRng(baseSeed + (i + 29) * 1009);
      const spacing = (22 - config.treeDensity * 11) * (1 + (2 - forestOrder) * 0.2) * unit;
      const treePaths: string[] = [];

      for (let x = -spacing; x <= width + spacing; x += spacing) {
        const jitterX = x + randomRange(treeRng, -spacing * 0.44, spacing * 0.44);
        const clampedX = Math.max(0, Math.min(width, jitterX));

        // Keep a clean scenic clearing right around the watchtower or cabin
        if (
          i === landmarkLayerIndex &&
          (config.landmark === 'watchtower' || config.landmark === 'cabin') &&
          Math.abs(clampedX - bestPoint.x) < 42 * unit
        ) {
          continue;
        }

        // Keep a scenic clearing right around the foreground hiker
        if (
          i === fgLayerIndex &&
          config.landmark === 'hiker' &&
          Math.abs(clampedX - hikerX) < 58 * unit
        ) {
          continue;
        }

        const groveMask = treeNoise(clampedX / (130 * unit));
        if (groveMask < 0.32 - config.treeDensity * 0.24) continue;

        const baseY = layer.sampleY(clampedX) + 5 * unit;
        const sizeScale = (0.46 + forestOrder * 0.36) * unit;
        // Natural forest canopy distribution: dominant spire pines, medium trees & saplings
        const canopyRoll = treeRng();
        let heightMult: number;
        let widthRatio: number;
        let tiers: number;
        if (canopyRoll > 0.84) {
          // Tall dominant spire pine (~1.35x)
          heightMult = randomRange(treeRng, 1.24, 1.44);
          widthRatio = randomRange(treeRng, 0.25, 0.33);
          tiers = Math.floor(randomRange(treeRng, 9, 11)); // 9..10
        } else if (canopyRoll < 0.24) {
          // Smaller forest sapling (~0.55x)
          heightMult = randomRange(treeRng, 0.48, 0.64);
          widthRatio = randomRange(treeRng, 0.31, 0.4);
          tiers = Math.floor(randomRange(treeRng, 7, 9)); // 7..8
        } else {
          // Medium wilderness spruce/fir
          heightMult = randomRange(treeRng, 0.82, 1.12);
          widthRatio = randomRange(treeRng, 0.28, 0.37);
          tiers = Math.floor(randomRange(treeRng, 7, 10)); // 7..9
        }

        const treeH = randomRange(treeRng, 46, 68) * sizeScale * heightMult;
        const treeW = treeH * widthRatio;
        const lean = randomRange(treeRng, -2.6, 2.6) * sizeScale;

        treePaths.push(buildPineTreePath(clampedX, baseY, treeH, treeW, lean, tiers, treeRng));
      }

      // Add taller framing pines near the left & right foreground edges for poster depth
      if (i === fgLayerIndex) {
        const edgeRng = createRng(baseSeed + 9941);
        const leftSpecs = [
          { nx: 0.015, h: 262, wRatio: 0.3, tiers: 12 },
          { nx: 0.052, h: 202, wRatio: 0.32, tiers: 11 },
          { nx: 0.095, h: 150, wRatio: 0.34, tiers: 10 },
        ];
        const rightSpecs = [
          { nx: 0.985, h: 272, wRatio: 0.3, tiers: 12 },
          { nx: 0.946, h: 210, wRatio: 0.32, tiers: 11 },
          { nx: 0.902, h: 152, wRatio: 0.34, tiers: 10 },
        ];
        for (const spec of [...leftSpecs, ...rightSpecs]) {
          const ex = width * spec.nx + randomRange(edgeRng, -8, 8) * unit;
          const ey = layer.sampleY(ex) + 22 * unit;
          const eh = spec.h * unit * (0.78 + config.treeDensity * 0.32);
          const ew = eh * spec.wRatio;
          const lean = (spec.nx < 0.5 ? 1 : -1) * randomRange(edgeRng, 1, 3.6) * unit;
          treePaths.push(buildPineTreePath(ex, ey, eh, ew, lean, spec.tiers, edgeRng));
        }
      }

      if (treePaths.length > 0) {
        ridgeSvgParts.push(`<path d="${treePaths.join(' ')}" fill="${layer.color}" />`);
      }
    }

    // Foreground lookout hiker standing on rocky cliff outcrop
    if (i === fgLayerIndex && config.landmark === 'hiker') {
      ridgeSvgParts.push(buildHikerSvg(hikerX, hikerY, unit, layer.color, true));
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
  const birdColor = ridgeColors[Math.max(0, ridgeColors.length - 2)];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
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
      <stop offset="42%" stop-color="${palette.accentLight}" stop-opacity="0.34" />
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

    <linearGradient id="rc-river-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.skyHorizon}" stop-opacity="0.82" />
      <stop offset="50%" stop-color="${palette.mistColor}" stop-opacity="0.72" />
      <stop offset="100%" stop-color="${palette.skyHorizon}" stop-opacity="0.45" />
    </linearGradient>

    <filter id="rc-river-blur" x="-20%" y="-10%" width="140%" height="120%">
      <feGaussianBlur stdDeviation="${fmt(6 * unit)}" />
    </filter>

    <filter id="rc-cloud-soft" x="-18%" y="-25%" width="136%" height="150%">
      <feGaussianBlur stdDeviation="${fmt(2.8 * unit)}" />
    </filter>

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
  ${config.showClouds ? buildCloudsSvg(width, height, unit, celestialX, rng, palette, config.weather, nightFactor) : ''}

  <!-- Graceful Flock of Birds -->
  ${config.showBirds ? buildBirdsSvg(width, height, rng, birdColor, nightFactor, config.weather, birdFocusX, birdFocusY) : ''}

  <!-- Mountain, Watchtower, River & Forest Layers -->
  <g class="rc-terrain">
    ${ridgeSvgParts.join('\n    ')}
  </g>

  <!-- Weather Effects -->
  ${buildWeatherOverlaySvg(width, height, rng, config.weather)}

  <!-- Subtle Vignette -->
  <rect width="${width}" height="${height}" fill="url(#rc-vignette)" pointer-events="none" />

  <!-- Poster Film Grain -->
  ${
    grainOpacity > 0.004
      ? `<rect width="${width}" height="${height}" filter="url(#rc-grain)" opacity="${fmt(grainOpacity)}" style="mix-blend-mode: overlay" pointer-events="none" />`
      : ''
  }
</svg>`;
}

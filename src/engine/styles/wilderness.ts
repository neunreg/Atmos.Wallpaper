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
 * Builds a crisp, natural multi-tiered spruce/fir silhouette path.
 */
function buildPineTreePath(
  cx: number,
  baseY: number,
  height: number,
  width: number,
  lean: number,
  tiers: number,
  asym: number,
): string {
  const topX = cx + lean;
  const topY = baseY - height;

  const rightPoints: string[] = [];
  const leftPoints: string[] = [];

  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const t1 = (i + 1) / tiers;
    const tierTopY = topY + height * (t0 * 0.76);
    const tierBotY = topY + height * (t1 * 0.91);
    const baseHalfW = width * (0.18 + Math.pow(t1, 0.92) * 0.44);
    const rightHalfW = baseHalfW * (1 + asym * (i % 2 === 0 ? 0.1 : -0.07));
    const leftHalfW = baseHalfW * (1 - asym * (i % 2 === 0 ? 0.08 : -0.1));
    const insetRatio = 0.44 - t0 * 0.06;
    const midX = cx + lean * (1 - t1);

    if (i === 0) {
      rightPoints.push(`M ${fmt(topX)} ${fmt(topY)}`);
    } else {
      rightPoints.push(`L ${fmt(midX + rightHalfW * insetRatio)} ${fmt(tierTopY)}`);
    }
    rightPoints.push(`L ${fmt(midX + rightHalfW)} ${fmt(tierBotY)}`);

    leftPoints.unshift(`L ${fmt(midX - leftHalfW)} ${fmt(tierBotY)}`);
    if (i > 0) {
      leftPoints.unshift(`L ${fmt(midX - leftHalfW * insetRatio)} ${fmt(tierTopY)}`);
    }
  }

  const trunkHalfW = Math.max(1.0, width * 0.085);
  const trunkBottom = baseY + height * 0.14;

  return [
    ...rightPoints,
    `L ${fmt(cx + trunkHalfW)} ${fmt(topY + height * 0.89)}`,
    `L ${fmt(cx + trunkHalfW)} ${fmt(trunkBottom)}`,
    `L ${fmt(cx - trunkHalfW)} ${fmt(trunkBottom)}`,
    `L ${fmt(cx - trunkHalfW)} ${fmt(topY + height * 0.89)}`,
    ...leftPoints,
    'Z',
  ].join(' ');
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
 */
function buildPowerLinesSvg(
  startPt: { x: number; y: number },
  direction: -1 | 1,
  layer: RidgeLayer,
  width: number,
  unit: number,
  color: string,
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
  }

  const poles: PoleAnchor[] = [];
  for (let i = 1; i <= poleCount; i++) {
    const px = startPt.x + direction * stepX * i * (0.94 + i * 0.04);
    if (px < width * 0.04 || px > width * 0.96) break;
    const baseY = layer.sampleY(px) + 6 * u;
    const scale = 1 - (i - 1) * 0.14;
    const poleH = 82 * u * scale;
    const topY = baseY - poleH;
    const armY = topY + 9 * u * scale;
    const armHalfW = 13.5 * u * scale;
    poles.push({ x: px, topY, armY, armHalfW, baseY });
  }

  if (poles.length === 0) return '';

  const parts: string[] = [];

  // Draw poles
  for (let i = 0; i < poles.length; i++) {
    const p = poles[i];
    const scale = 1 - i * 0.14;
    const topW = 1.6 * u * scale;
    const botW = 3.2 * u * scale;

    // Tapered wooden mast
    parts.push(
      `<polygon points="${fmt(p.x - topW * 0.5)},${fmt(p.topY)} ${fmt(p.x + topW * 0.5)},${fmt(p.topY)} ${fmt(p.x + botW * 0.5)},${fmt(p.baseY + 10 * u)} ${fmt(p.x - botW * 0.5)},${fmt(p.baseY + 10 * u)}" fill="${color}" />`,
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
    const wireAnchors: Array<{ x: number; y: number }> = [
      { x: startPt.x, y: startPt.y + c * 4.5 * u },
      ...poles.map((p) => ({ x: p.x + p.armHalfW * off, y: p.armY - 1.5 * u })),
    ];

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
 * Gleaming winding S-curve alpine river ribbon snaking through the mid-valley mist.
 */
function buildRiverSvg(
  width: number,
  height: number,
  rng: () => number,
  palette: ColorPalette,
): string {
  const startX = width * randomRange(rng, 0.36, 0.54);
  const startY = height * 0.56;
  const endY = height * 0.96;
  const endX = startX + width * 0.04;

  // Tapered ribbon polygon built from left and right banks along the S-curve
  const steps = 36;
  const sampleCenter = (t: number): { x: number; y: number } => {
    const y = startY + (endY - startY) * t;
    const wave =
      Math.sin(t * Math.PI * 2.35) * width * (0.04 + t * 0.095) +
      Math.cos(t * Math.PI * 1.1) * width * 0.02;
    const drift = (endX - startX) * t;
    return { x: startX + drift + wave, y };
  };

  const leftBank: string[] = [];
  const rightBank: string[] = [];
  const centerLine: string[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = sampleCenter(t);
    // Perspective widening from narrow distant creek to gleaming valley river
    const halfW = width * (0.0022 + Math.pow(t, 1.85) * 0.042);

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
      <!-- Soft river mist glow -->
      <path d="${ribbonPath}" fill="${palette.skyHorizon}" opacity="0.22" filter="url(#rc-river-blur)" />
      <!-- Gleaming S-curve water ribbon -->
      <path d="${ribbonPath}" fill="url(#rc-river-grad)" opacity="0.82" />
      <!-- Delicate specular highlight thread -->
      <path d="${shimmerPath}" fill="none" stroke="${palette.celestial}" stroke-width="${fmt(Math.max(1.2, width * 0.0014))}" stroke-linecap="round" opacity="0.52" />
    </g>
  `;
}

function buildCloudsSvg(
  width: number,
  height: number,
  rng: () => number,
  palette: ColorPalette,
  weather: SceneConfig['weather'],
  nightFactor: number,
): string {
  const cloudCount =
    weather === 'overcast' || weather === 'storm'
      ? 9
      : weather === 'rain' || weather === 'snow'
        ? 7
        : 4;

  const baseOpacity =
    weather === 'overcast' || weather === 'storm'
      ? 0.42
      : weather === 'rain'
        ? 0.34
        : 0.22 * (1 - nightFactor * 0.45);

  const cloudParts: string[] = [];

  for (let i = 0; i < cloudCount; i++) {
    const cx = randomRange(rng, width * 0.06, width * 0.94);
    const cy = randomRange(rng, height * 0.1, height * 0.4);
    const cw = randomRange(rng, width * 0.13, width * 0.28);
    const ch = randomRange(rng, height * 0.017, height * 0.04);

    const puff1R = ch * 1.15;
    const puff2R = ch * 1.45;
    const puff3R = ch * 0.95;

    const d = [
      `M ${fmt(cx - cw * 0.5)} ${fmt(cy)}`,
      `Q ${fmt(cx - cw * 0.42)} ${fmt(cy - puff1R)} ${fmt(cx - cw * 0.2)} ${fmt(cy - puff1R * 0.85)}`,
      `Q ${fmt(cx - cw * 0.04)} ${fmt(cy - puff2R * 1.25)} ${fmt(cx + cw * 0.16)} ${fmt(cy - puff2R * 0.75)}`,
      `Q ${fmt(cx + cw * 0.38)} ${fmt(cy - puff3R)} ${fmt(cx + cw * 0.5)} ${fmt(cy)}`,
      'Z',
    ].join(' ');

    const opacity = baseOpacity * randomRange(rng, 0.65, 1.15);
    cloudParts.push(
      `<path d="${d}" fill="${palette.mistColor}" opacity="${fmt(Math.min(0.65, opacity))}" />`,
    );
  }

  return `<g class="rc-clouds">${cloudParts.join('')}</g>`;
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
              { x: bestPoint.x - 16 * unit, y: bestPoint.y - 18 * unit },
              -1,
              layer,
              width,
              unit,
              layer.color,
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
            { x: bestPoint.x, y: bestPoint.y - 68 * unit },
            -1,
            layer,
            width,
            unit,
            layer.color,
          ),
        );
      }
    }

    // Main ridge silhouette
    ridgeSvgParts.push(`<path d="${pathCommands}" fill="${layer.color}" />`);

    // Gleaming S-curve alpine river snaking through the mid-valley mist
    if (config.showRiver && i === riverLayerIndex) {
      ridgeSvgParts.push(buildRiverSvg(width, height, rng, palette));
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
        const treeH = randomRange(treeRng, 36, 78) * sizeScale;
        const treeW = treeH * randomRange(treeRng, 0.32, 0.45);
        const lean = randomRange(treeRng, -2.8, 2.8) * sizeScale;
        const tiers = treeH > 54 * sizeScale ? 5 : 4;
        const asym = randomRange(treeRng, -0.8, 0.8);

        treePaths.push(buildPineTreePath(clampedX, baseY, treeH, treeW, lean, tiers, asym));
      }

      // Add taller framing pines near the left & right foreground edges for poster depth
      if (i === fgLayerIndex) {
        const edgeRng = createRng(baseSeed + 9941);
        const leftSpecs = [
          { nx: 0.015, h: 255, wRatio: 0.34 },
          { nx: 0.052, h: 195, wRatio: 0.36 },
          { nx: 0.095, h: 145, wRatio: 0.38 },
        ];
        const rightSpecs = [
          { nx: 0.985, h: 265, wRatio: 0.34 },
          { nx: 0.946, h: 205, wRatio: 0.36 },
          { nx: 0.902, h: 148, wRatio: 0.38 },
        ];
        for (const spec of [...leftSpecs, ...rightSpecs]) {
          const ex = width * spec.nx + randomRange(edgeRng, -8, 8) * unit;
          const ey = layer.sampleY(ex) + 22 * unit;
          const eh = spec.h * unit * (0.78 + config.treeDensity * 0.32);
          const ew = eh * spec.wRatio;
          const lean = (spec.nx < 0.5 ? 1 : -1) * randomRange(edgeRng, 1, 4) * unit;
          treePaths.push(buildPineTreePath(ex, ey, eh, ew, lean, 6, randomRange(edgeRng, -0.6, 0.6)));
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
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="0.95" />
      <stop offset="45%" stop-color="${palette.skyHorizon}" stop-opacity="0.85" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0.68" />
    </linearGradient>

    <filter id="rc-river-blur" x="-20%" y="-10%" width="140%" height="120%">
      <feGaussianBlur stdDeviation="${fmt(6 * unit)}" />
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
  ${config.showClouds ? buildCloudsSvg(width, height, rng, palette, config.weather, nightFactor) : ''}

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

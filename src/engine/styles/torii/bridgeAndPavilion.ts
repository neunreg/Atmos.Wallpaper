function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface ArchBridgeOptions {
  xLeft: number;
  xRight: number;
  deckY: number;
  springY: number;
  fill: string;
  accentColor: string;
  nightFactor: number;
  unit: number;
}

/**
 * Builds a crisp, 100% flat-silhouette parabolic alpine arch viaduct bridge
 * with a clean roadway deck, subtle parapet railing, tapered parabolic arch rib,
 * evenly spaced spandrel piers, sturdy cliffside abutments, and optional tiny
 * warm twilight bridge lamps when `nightFactor > 0.35`.
 */
export function buildArchBridgeSvg(opts: ArchBridgeOptions): string {
  const { xLeft, xRight, deckY, springY, fill, accentColor, nightFactor, unit } = opts;

  const span = Math.max(1, xRight - xLeft);
  const verticalDrop = Math.max(48 * unit, springY - deckY);
  const crownY = deckY + Math.max(12 * unit, verticalDrop * 0.14);
  const archRise = Math.max(36 * unit, springY - crownY);

  const deckH = Math.max(7.5 * unit, span * 0.0135);
  const parapetH = Math.max(3.2 * unit, deckH * 0.44);
  const parapetRailH = Math.max(1.4 * unit, parapetH * 0.36);

  const ribCrownThick = Math.max(7.2 * unit, span * 0.0125);
  const ribSpringThick = ribCrownThick * 2.2;

  const archCenterY = (t: number): number => {
    const u = 2 * t - 1; // -1..1 across [xLeft, xRight]
    return crownY + archRise * u * u;
  };

  // Smooth tapered parabolic arch rib extending slightly into both abutments
  const samples = 56;
  const tStart = -0.02;
  const tEnd = 1.02;
  const upperPts: Array<{ x: number; y: number }> = [];
  const lowerPts: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= samples; i++) {
    const t = lerp(tStart, tEnd, i / samples);
    const x = lerp(xLeft, xRight, t);
    const u = Math.abs(2 * t - 1);
    const thick = lerp(ribCrownThick, ribSpringThick, Math.min(1.04, u * u));
    const cy = archCenterY(t);
    upperPts.push({ x, y: cy - thick * 0.36 });
    lowerPts.push({ x, y: cy + thick * 0.64 });
  }

  const archRibParts: string[] = [`M ${fmt(upperPts[0].x)} ${fmt(upperPts[0].y)}`];
  for (let i = 1; i <= samples; i++) {
    archRibParts.push(`L ${fmt(upperPts[i].x)} ${fmt(upperPts[i].y)}`);
  }
  for (let i = samples; i >= 0; i--) {
    archRibParts.push(`L ${fmt(lowerPts[i].x)} ${fmt(lowerPts[i].y)}`);
  }
  archRibParts.push('Z');

  // Evenly spaced vertical spandrel piers connecting the arch rib to the roadway deck
  const pierCount = clamp(Math.round(span / (46 * unit)), 10, 18);
  const pierW = Math.max(3.0 * unit, span * 0.0064);
  const piers: string[] = [];

  for (let i = 1; i < pierCount; i++) {
    const t = i / pierCount;
    const px = lerp(xLeft, xRight, t);
    const pyTop = deckY + deckH * 0.45;
    const pyBot = archCenterY(t) + ribCrownThick * 0.25;
    const ph = pyBot - pyTop;
    if (ph > 1.5 * unit) {
      piers.push(
        `<rect x="${fmt(px - pierW * 0.5)}" y="${fmt(pyTop)}" width="${fmt(pierW)}" height="${fmt(ph)}" fill="${fill}" />`,
      );
    }
  }

  // Sturdy battered cliffside abutments anchored deep into the gorge walls
  const abutTopW = Math.max(18 * unit, span * 0.036);
  const abutBotW = abutTopW * 1.32;
  const abutH = Math.max(verticalDrop * 1.55, 110 * unit);
  const abutBotY = deckY + abutH;

  const leftAbutCx = xLeft - abutTopW * 0.08;
  const rightAbutCx = xRight + abutTopW * 0.08;

  const leftAbutPath = [
    `M ${fmt(leftAbutCx - abutTopW * 0.5)} ${fmt(deckY)}`,
    `L ${fmt(leftAbutCx + abutTopW * 0.5)} ${fmt(deckY)}`,
    `L ${fmt(leftAbutCx + abutBotW * 0.5)} ${fmt(abutBotY)}`,
    `L ${fmt(leftAbutCx - abutBotW * 0.5)} ${fmt(abutBotY)}`,
    'Z',
  ].join(' ');

  const rightAbutPath = [
    `M ${fmt(rightAbutCx - abutTopW * 0.5)} ${fmt(deckY)}`,
    `L ${fmt(rightAbutCx + abutTopW * 0.5)} ${fmt(deckY)}`,
    `L ${fmt(rightAbutCx + abutBotW * 0.5)} ${fmt(abutBotY)}`,
    `L ${fmt(rightAbutCx - abutBotW * 0.5)} ${fmt(abutBotY)}`,
    'Z',
  ].join(' ');

  // Clean horizontal roadway deck extending into both cliffs + subtle flat parapet railing
  const deckExt = span * 0.16;
  const deckX0 = xLeft - deckExt;
  const deckX1 = xRight + deckExt;
  const deckW = deckX1 - deckX0;
  const railTopY = deckY - parapetH;

  // Parapet vertical balusters + optional tiny warm twilight lamps (only when nightFactor > 0.35)
  const railPosts: string[] = [];
  const lamps: string[] = [];
  const postStep = Math.max(18 * unit, span / 26);
  const postStrokeW = Math.max(1.0 * unit, 1.25 * unit);
  const showLamps = nightFactor > 0.35;
  const lampOp = showLamps ? clamp((nightFactor - 0.35) / 0.55, 0.12, 0.85) : 0;
  let postIdx = 0;

  for (let x = deckX0 + postStep * 0.5; x < deckX1; x += postStep) {
    railPosts.push(
      `<line x1="${fmt(x)}" y1="${fmt(railTopY)}" x2="${fmt(x)}" y2="${fmt(deckY + 0.5 * unit)}" stroke="${fill}" stroke-width="${fmt(postStrokeW)}" />`,
    );

    if (showLamps && postIdx % 4 === 2 && x > xLeft + span * 0.06 && x < xRight - span * 0.06) {
      const lampY = railTopY - 4.6 * unit;
      lamps.push(
        `<line x1="${fmt(x)}" y1="${fmt(railTopY)}" x2="${fmt(x)}" y2="${fmt(lampY)}" stroke="${fill}" stroke-width="${fmt(1.0 * unit)}" />`,
        `<circle cx="${fmt(x)}" cy="${fmt(lampY)}" r="${fmt(4.4 * unit)}" fill="${accentColor}" opacity="${fmt(lampOp * 0.32)}" filter="url(#ts-soft-glow)" />`,
        `<circle cx="${fmt(x)}" cy="${fmt(lampY)}" r="${fmt(1.35 * unit)}" fill="${accentColor}" opacity="${fmt(lampOp)}" />`,
      );
    }

    postIdx++;
  }

  return `
    <g class="ts-arch-bridge">
      <path d="${leftAbutPath}" fill="${fill}" />
      <path d="${rightAbutPath}" fill="${fill}" />
      ${piers.join('')}
      <path d="${archRibParts.join(' ')}" fill="${fill}" />
      <rect x="${fmt(deckX0)}" y="${fmt(deckY)}" width="${fmt(deckW)}" height="${fmt(deckH)}" fill="${fill}" />
      <rect x="${fmt(deckX0)}" y="${fmt(railTopY - parapetRailH * 0.5)}" width="${fmt(deckW)}" height="${fmt(parapetRailH)}" fill="${fill}" />
      <g class="ts-bridge-rail">${railPosts.join('')}</g>
      ${lamps.length > 0 ? `<g class="ts-bridge-lamps">${lamps.join('')}</g>` : ''}
    </g>`;
}

export interface CliffPavilionOptions {
  cx: number;
  baseY: number;
  height: number;
  fill: string;
  unit: number;
}

/**
 * Builds a graceful curved Japanese hip-and-gable roof silhouette with gently upturned eaves.
 */
function buildCurvedRoofPath(opts: {
  cx: number;
  ridgeY: number;
  ridgeHalfW: number;
  eaveY: number;
  eaveHalfW: number;
  eaveUpturn: number;
  eaveDrop: number;
  wallHalfW: number;
  wallJoinY: number;
}): string {
  const { cx, ridgeY, ridgeHalfW, eaveY, eaveHalfW, eaveUpturn, eaveDrop, wallHalfW, wallJoinY } =
    opts;

  const rTipX = cx + eaveHalfW;
  const rTipY = eaveY - eaveUpturn;
  const rUnderX = cx + eaveHalfW * 0.94;
  const rUnderY = eaveY + eaveDrop;

  const lTipX = cx - eaveHalfW;
  const lTipY = rTipY;
  const lUnderX = cx - eaveHalfW * 0.94;
  const lUnderY = rUnderY;

  return [
    `M ${fmt(cx - ridgeHalfW)} ${fmt(ridgeY)}`,
    `L ${fmt(cx + ridgeHalfW)} ${fmt(ridgeY)}`,
    `C ${fmt(cx + lerp(ridgeHalfW, eaveHalfW, 0.42))} ${fmt(lerp(ridgeY, eaveY, 0.72))}, ${fmt(cx + eaveHalfW * 0.84)} ${fmt(eaveY + eaveDrop * 0.35)}, ${fmt(rTipX)} ${fmt(rTipY)}`,
    `L ${fmt(rUnderX)} ${fmt(rUnderY)}`,
    `Q ${fmt(cx + lerp(wallHalfW, eaveHalfW, 0.46))} ${fmt(eaveY + eaveDrop * 0.95)} ${fmt(cx + wallHalfW)} ${fmt(wallJoinY)}`,
    `L ${fmt(cx - wallHalfW)} ${fmt(wallJoinY)}`,
    `Q ${fmt(cx - lerp(wallHalfW, eaveHalfW, 0.46))} ${fmt(eaveY + eaveDrop * 0.95)} ${fmt(lUnderX)} ${fmt(lUnderY)}`,
    `L ${fmt(lTipX)} ${fmt(lTipY)}`,
    `C ${fmt(cx - eaveHalfW * 0.84)} ${fmt(eaveY + eaveDrop * 0.35)}, ${fmt(cx - lerp(ridgeHalfW, eaveHalfW, 0.42))} ${fmt(lerp(ridgeY, eaveY, 0.72))}, ${fmt(cx - ridgeHalfW)} ${fmt(ridgeY)}`,
    'Z',
  ].join(' ');
}

/**
 * Builds a graceful, understated 100% flat-silhouette 2-tier Japanese alpine cliffside
 * temple pavilion / lookout with a delicate single needle spire (sorin), curved upturned
 * eaves, an airy open-columned upper lantern gallery, a deeply seated base, and soft
 * organic flanking foliage canopies that blend seamlessly into the cliffside.
 */
export function buildCliffPavilionSvg(opts: CliffPavilionOptions): string {
  const { cx, baseY, height, fill, unit } = opts;

  const h = Math.max(16 * unit, height);
  const topY = baseY - h;
  const deepBaseY = baseY + h * 0.25;

  // 1. Delicate single vertical needle spire (sorin) at apex — no chunky cross-bars
  const spireTopY = topY;
  const spireBaseY = topY + h * 0.165;
  const spireHalfW = Math.max(1.05 * unit, h * 0.0095);
  const spirePath = [
    `M ${fmt(cx)} ${fmt(spireTopY)}`,
    `L ${fmt(cx + spireHalfW)} ${fmt(spireBaseY)}`,
    `L ${fmt(cx - spireHalfW)} ${fmt(spireBaseY)}`,
    'Z',
  ].join(' ');

  // Subtle lotus finial collar where the needle spire meets the upper roof crest
  const collarY = spireBaseY - h * 0.012;
  const collarRx = spireHalfW * 2.25;
  const collarRy = Math.max(1.2 * unit, h * 0.012);

  // 2. Upper curved hip-and-gable roof with gentle upturned eaves
  const upperRidgeY = topY + h * 0.16;
  const upperEaveY = topY + h * 0.365;
  const upperGalleryHalfW = h * 0.135;
  const upperWallJoinY = topY + h * 0.378;

  const upperRoofPath = buildCurvedRoofPath({
    cx,
    ridgeY: upperRidgeY,
    ridgeHalfW: h * 0.048,
    eaveY: upperEaveY,
    eaveHalfW: h * 0.275,
    eaveUpturn: h * 0.032,
    eaveDrop: h * 0.018,
    wallHalfW: upperGalleryHalfW,
    wallJoinY: upperWallJoinY,
  });

  // 3. Slim open-columned lantern gallery (clean sky-through bays between 4 slender pillars)
  const lowerRidgeY = topY + h * 0.53;
  const galleryTopY = upperWallJoinY - h * 0.008;
  const galleryBotY = lowerRidgeY + h * 0.015;
  const galleryH = galleryBotY - galleryTopY;
  const lintelH = Math.max(1.5 * unit, h * 0.022);
  const colW = Math.max(1.4 * unit, h * 0.021);
  const colOffsets = [
    -upperGalleryHalfW * 0.86,
    -upperGalleryHalfW * 0.31,
    upperGalleryHalfW * 0.31,
    upperGalleryHalfW * 0.86,
  ];
  const galleryColumns = colOffsets
    .map(
      (dx) =>
        `<rect x="${fmt(cx + dx - colW * 0.5)}" y="${fmt(galleryTopY)}" width="${fmt(colW)}" height="${fmt(galleryH)}" fill="${fill}" />`,
    )
    .join('');

  // Delicate lookout gallery balustrade rail just above the lower roof
  const railHalfW = upperGalleryHalfW * 1.1;
  const railY = lowerRidgeY - h * 0.036;
  const railH = Math.max(1.1 * unit, h * 0.014);
  const sillY = lowerRidgeY - h * 0.012;
  const sillH = Math.max(1.6 * unit, h * 0.024);

  // 4. Slightly wider lower curved roof tier with graceful upturned eaves
  const lowerEaveY = topY + h * 0.745;
  const lowerWallHalfW = h * 0.205;
  const lowerWallJoinY = topY + h * 0.76;

  const lowerRoofPath = buildCurvedRoofPath({
    cx,
    ridgeY: lowerRidgeY,
    ridgeHalfW: h * 0.14,
    eaveY: lowerEaveY,
    eaveHalfW: h * 0.385,
    eaveUpturn: h * 0.036,
    eaveDrop: h * 0.022,
    wallHalfW: lowerWallHalfW,
    wallJoinY: lowerWallJoinY,
  });

  // 5. Lower pavilion core seated deeply into the cliff (down to baseY + height * 0.25)
  const lowerLedgeHalfW = lowerWallHalfW * 1.08;
  const lowerLedgeH = Math.max(1.8 * unit, h * 0.024);
  const baseFootHalfW = lowerWallHalfW * 1.24;
  const lowerCorePath = [
    `M ${fmt(cx - lowerWallHalfW)} ${fmt(lowerWallJoinY - h * 0.01)}`,
    `L ${fmt(cx + lowerWallHalfW)} ${fmt(lowerWallJoinY - h * 0.01)}`,
    `L ${fmt(cx + baseFootHalfW)} ${fmt(deepBaseY)}`,
    `L ${fmt(cx - baseFootHalfW)} ${fmt(deepBaseY)}`,
    'Z',
  ].join(' ');

  // 6. Soft organic rounded foliage/canopy bushes flanking the base so it blends into the cliffside
  const foliageClusters: Array<{ dx: number; dy: number; rx: number; ry: number }> = [
    // Left flank organic canopy cluster
    { dx: -h * 0.22, dy: -h * 0.075, rx: h * 0.115, ry: h * 0.092 },
    { dx: -h * 0.32, dy: -h * 0.025, rx: h * 0.125, ry: h * 0.095 },
    { dx: -h * 0.41, dy: h * 0.04, rx: h * 0.105, ry: h * 0.082 },
    { dx: -h * 0.14, dy: -h * 0.02, rx: h * 0.095, ry: h * 0.078 },
    // Right flank organic canopy cluster (slightly asymmetrical for natural look)
    { dx: h * 0.21, dy: -h * 0.09, rx: h * 0.11, ry: h * 0.088 },
    { dx: h * 0.31, dy: -h * 0.035, rx: h * 0.13, ry: h * 0.098 },
    { dx: h * 0.4, dy: h * 0.035, rx: h * 0.098, ry: h * 0.078 },
    { dx: h * 0.15, dy: -h * 0.015, rx: h * 0.09, ry: h * 0.074 },
  ];

  const foliageEllipses = foliageClusters
    .map(
      (c) =>
        `<ellipse cx="${fmt(cx + c.dx)}" cy="${fmt(baseY + c.dy)}" rx="${fmt(c.rx)}" ry="${fmt(c.ry)}" fill="${fill}" />`,
    )
    .join('');

  // Grounded foliage skirt connecting the rounded bush canopies down to deepBaseY
  const foliageSkirtPath = [
    `M ${fmt(cx - h * 0.46)} ${fmt(baseY + h * 0.05)}`,
    `Q ${fmt(cx - h * 0.32)} ${fmt(baseY - h * 0.06)} ${fmt(cx - h * 0.18)} ${fmt(baseY - h * 0.04)}`,
    `L ${fmt(cx + h * 0.18)} ${fmt(baseY - h * 0.04)}`,
    `Q ${fmt(cx + h * 0.32)} ${fmt(baseY - h * 0.06)} ${fmt(cx + h * 0.45)} ${fmt(baseY + h * 0.045)}`,
    `L ${fmt(cx + h * 0.48)} ${fmt(deepBaseY)}`,
    `L ${fmt(cx - h * 0.49)} ${fmt(deepBaseY)}`,
    'Z',
  ].join(' ');

  return `
    <g class="ts-cliff-pavilion">
      <path d="${spirePath}" fill="${fill}" />
      <ellipse cx="${fmt(cx)}" cy="${fmt(collarY)}" rx="${fmt(collarRx)}" ry="${fmt(collarRy)}" fill="${fill}" />
      <path d="${upperRoofPath}" fill="${fill}" />
      <rect x="${fmt(cx - upperGalleryHalfW)}" y="${fmt(galleryTopY)}" width="${fmt(upperGalleryHalfW * 2)}" height="${fmt(lintelH)}" fill="${fill}" />
      ${galleryColumns}
      <rect x="${fmt(cx - railHalfW)}" y="${fmt(railY)}" width="${fmt(railHalfW * 2)}" height="${fmt(railH)}" fill="${fill}" />
      <rect x="${fmt(cx - railHalfW * 0.96)}" y="${fmt(sillY)}" width="${fmt(railHalfW * 1.92)}" height="${fmt(sillH)}" fill="${fill}" />
      <path d="${lowerRoofPath}" fill="${fill}" />
      <rect x="${fmt(cx - lowerLedgeHalfW)}" y="${fmt(lowerWallJoinY - h * 0.005)}" width="${fmt(lowerLedgeHalfW * 2)}" height="${fmt(lowerLedgeH)}" fill="${fill}" />
      <path d="${lowerCorePath}" fill="${fill}" />
      <path d="${foliageSkirtPath}" fill="${fill}" />
      ${foliageEllipses}
    </g>`;
}

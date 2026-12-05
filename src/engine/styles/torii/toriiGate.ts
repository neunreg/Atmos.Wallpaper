function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface ToriiGateOptions {
  cx: number;
  baseY: number;
  height: number;
  fill: string;
  accentColor: string;
  nightFactor: number;
  showLantern?: boolean;
  /** Optional terrain height sampler so each pillar & lantern seats deeply into sloped ridges without ever floating. */
  sampleGroundY?: (x: number) => number;
  unit: number;
}

/**
 * Builds a crisp, 100% flat-silhouette Myōjin-style Japanese Torii gate.
 * Every architectural element (kasagi, shimaki, nuki, gakuzuka, daiwa, kusabi,
 * and korobi-tapered pillars) is filled with the solid `fill` color—no rim
 * highlights, gradients, or drop shadows.
 *
 * When `sampleGroundY` is provided, each pillar and optional stone lantern
 * (tōrō) extends deeply into sloped terrain along its natural taper angle so
 * the gate never floats on uneven ridges.
 */
export function buildToriiGateSvg(opts: ToriiGateOptions): string {
  const { cx, baseY, height, fill, accentColor, nightFactor, showLantern, sampleGroundY, unit } =
    opts;

  const h = height;
  const topY = baseY - h;

  // Classic refined Myōjin Torii proportions
  const pillarSpreadTop = h * 0.36;
  const pillarSpreadBottom = h * 0.41; // Subtle inward lean (korobi)
  const pillarWTop = h * 0.068;
  const pillarWBot = h * 0.082;

  // Kasagi (gracefully upturned sweeping top lintel)
  const kasagiHalfW = h * 0.66;
  const kasagiY = topY + h * 0.078;
  const kasagiThickCenter = h * 0.05;
  const kasagiThickTip = h * 0.066;
  const kasagiUpturn = h * 0.072;

  // Shimaki (secondary curved beam nestled directly beneath kasagi)
  const shimakiHalfW = h * 0.57;
  const shimakiTopY = kasagiY + kasagiThickCenter * 0.85;
  const shimakiThick = h * 0.036;
  const shimakiUpturn = h * 0.044;

  // Nuki (horizontal tie beam with subtly tapered ends)
  const nukiHalfW = h * 0.54;
  const nukiY = topY + h * 0.255;
  const nukiH = h * 0.045;

  // Gakuzuka (central framed name tablet between shimaki and nuki)
  const gakuW = h * 0.074;
  const gakuTopY = shimakiTopY + shimakiThick * 0.65;
  const gakuBotY = nukiY + nukiH * 0.4;

  // Pillar reference coordinates at top (under shimaki) and nominal baseY
  const lTopX = cx - pillarSpreadTop;
  const lBotX = cx - pillarSpreadBottom;
  const rTopX = cx + pillarSpreadTop;
  const rBotX = cx + pillarSpreadBottom;
  const pillarTopY = shimakiTopY + shimakiThick * 0.4;
  const pillarSpanY = Math.max(1, baseY - pillarTopY);

  // Ground seating: extend each pillar deeply into the slope along its korobi taper
  const leftFootY = sampleGroundY
    ? Math.max(baseY, sampleGroundY(lBotX)) + 20 * unit
    : baseY + 12 * unit;
  const rightFootY = sampleGroundY
    ? Math.max(baseY, sampleGroundY(rBotX)) + 20 * unit
    : baseY + 12 * unit;

  const tLeft = (leftFootY - pillarTopY) / pillarSpanY;
  const lFootOuterX = lerp(lTopX - pillarWTop * 0.5, lBotX - pillarWBot * 0.5, tLeft);
  const lFootInnerX = lerp(lTopX + pillarWTop * 0.5, lBotX + pillarWBot * 0.5, tLeft);

  const tRight = (rightFootY - pillarTopY) / pillarSpanY;
  const rFootInnerX = lerp(rTopX - pillarWTop * 0.5, rBotX - pillarWBot * 0.5, tRight);
  const rFootOuterX = lerp(rTopX + pillarWTop * 0.5, rBotX + pillarWBot * 0.5, tRight);

  const leftPillar = [
    `M ${fmt(lTopX - pillarWTop * 0.5)} ${fmt(pillarTopY)}`,
    `L ${fmt(lTopX + pillarWTop * 0.5)} ${fmt(pillarTopY)}`,
    `L ${fmt(lFootInnerX)} ${fmt(leftFootY)}`,
    `L ${fmt(lFootOuterX)} ${fmt(leftFootY)}`,
    'Z',
  ].join(' ');

  const rightPillar = [
    `M ${fmt(rTopX - pillarWTop * 0.5)} ${fmt(pillarTopY)}`,
    `L ${fmt(rTopX + pillarWTop * 0.5)} ${fmt(pillarTopY)}`,
    `L ${fmt(rFootOuterX)} ${fmt(rightFootY)}`,
    `L ${fmt(rFootInnerX)} ${fmt(rightFootY)}`,
    'Z',
  ].join(' ');

  // Daiwa (top collar rings on pillars just below shimaki)
  const daiwaH = h * 0.026;
  const daiwaW = pillarWTop * 1.32;
  const daiwaY = pillarTopY + h * 0.006;

  // Kasagi path
  const kasagiPath = [
    `M ${fmt(cx - kasagiHalfW)} ${fmt(kasagiY - kasagiUpturn)}`,
    `C ${fmt(cx - kasagiHalfW * 0.62)} ${fmt(kasagiY + kasagiUpturn * 0.14)}, ${fmt(cx - kasagiHalfW * 0.28)} ${fmt(kasagiY)}, ${fmt(cx)} ${fmt(kasagiY)}`,
    `C ${fmt(cx + kasagiHalfW * 0.28)} ${fmt(kasagiY)}, ${fmt(cx + kasagiHalfW * 0.62)} ${fmt(kasagiY + kasagiUpturn * 0.14)}, ${fmt(cx + kasagiHalfW)} ${fmt(kasagiY - kasagiUpturn)}`,
    `L ${fmt(cx + kasagiHalfW * 0.94)} ${fmt(kasagiY - kasagiUpturn * 0.65 + kasagiThickTip)}`,
    `C ${fmt(cx + kasagiHalfW * 0.56)} ${fmt(kasagiY + kasagiThickCenter * 1.12)}, ${fmt(cx + kasagiHalfW * 0.25)} ${fmt(kasagiY + kasagiThickCenter)}, ${fmt(cx)} ${fmt(kasagiY + kasagiThickCenter)}`,
    `C ${fmt(cx - kasagiHalfW * 0.25)} ${fmt(kasagiY + kasagiThickCenter)}, ${fmt(cx - kasagiHalfW * 0.56)} ${fmt(kasagiY + kasagiThickCenter * 1.12)}, ${fmt(cx - kasagiHalfW * 0.94)} ${fmt(kasagiY - kasagiUpturn * 0.65 + kasagiThickTip)}`,
    'Z',
  ].join(' ');

  // Shimaki path
  const shimakiPath = [
    `M ${fmt(cx - shimakiHalfW)} ${fmt(shimakiTopY - shimakiUpturn)}`,
    `Q ${fmt(cx)} ${fmt(shimakiTopY + shimakiUpturn * 0.28)} ${fmt(cx + shimakiHalfW)} ${fmt(shimakiTopY - shimakiUpturn)}`,
    `L ${fmt(cx + shimakiHalfW * 0.95)} ${fmt(shimakiTopY - shimakiUpturn * 0.7 + shimakiThick)}`,
    `Q ${fmt(cx)} ${fmt(shimakiTopY + shimakiThick + shimakiUpturn * 0.22)} ${fmt(cx - shimakiHalfW * 0.95)} ${fmt(shimakiTopY - shimakiUpturn * 0.7 + shimakiThick)}`,
    'Z',
  ].join(' ');

  // Nuki path
  const nukiPath = [
    `M ${fmt(cx - nukiHalfW)} ${fmt(nukiY + nukiH * 0.12)}`,
    `L ${fmt(cx + nukiHalfW)} ${fmt(nukiY + nukiH * 0.12)}`,
    `L ${fmt(cx + nukiHalfW * 0.97)} ${fmt(nukiY + nukiH)}`,
    `L ${fmt(cx - nukiHalfW * 0.97)} ${fmt(nukiY + nukiH)}`,
    'Z',
  ].join(' ');

  // Kusabi wedges flanking pillar/nuki intersections
  const wedgeW = pillarWTop * 1.46;
  const wedgeH = nukiH * 1.36;
  const nukiCenterFrac = clamp((nukiY + nukiH * 0.5 - pillarTopY) / pillarSpanY, 0, 1);
  const lNukiX = lerp(lTopX, lBotX, nukiCenterFrac);
  const rNukiX = lerp(rTopX, rBotX, nukiCenterFrac);

  // Optional stone lantern (tōrō) seated firmly into the terrain beside the Torii
  let lanternSvg = '';
  if (showLantern) {
    const lx = cx - pillarSpreadBottom * 1.65;
    const lanternGroundY = sampleGroundY ? sampleGroundY(lx) : baseY;
    const lanternFootY = lanternGroundY + 14 * unit;
    const lh = h * 0.255;
    const lw = lh * 0.44;
    const night = clamp(nightFactor, 0, 1);

    // Pedestal (kiso): visible base sits on lanternGroundY and extends down to lanternFootY
    const baseTopY = lanternGroundY - lh * 0.12;
    const pedestalPath = [
      `M ${fmt(lx - lw * 0.42)} ${fmt(baseTopY)}`,
      `L ${fmt(lx + lw * 0.42)} ${fmt(baseTopY)}`,
      `L ${fmt(lx + lw * 0.48)} ${fmt(lanternFootY)}`,
      `L ${fmt(lx - lw * 0.48)} ${fmt(lanternFootY)}`,
      'Z',
    ].join(' ');

    // Mid-platform (chūdai) flared beneath the fire-box
    const platformTopY = lanternGroundY - lh * 0.57;
    const platformBotY = lanternGroundY - lh * 0.48;
    const platformPath = [
      `M ${fmt(lx - lw * 0.38)} ${fmt(platformTopY)}`,
      `L ${fmt(lx + lw * 0.38)} ${fmt(platformTopY)}`,
      `L ${fmt(lx + lw * 0.24)} ${fmt(platformBotY)}`,
      `L ${fmt(lx - lw * 0.24)} ${fmt(platformBotY)}`,
      'Z',
    ].join(' ');

    // Curved pyramidal roof (kasa) with small lotus-bud finial (hōju)
    const roofBaseY = lanternGroundY - lh * 0.8;
    const roofPeakY = lanternGroundY - lh * 1.07;
    const roofPath = [
      `M ${fmt(lx - lw * 0.64)} ${fmt(roofBaseY)}`,
      `Q ${fmt(lx - lw * 0.24)} ${fmt(roofBaseY - lh * 0.08)} ${fmt(lx)} ${fmt(roofPeakY)}`,
      `Q ${fmt(lx + lw * 0.24)} ${fmt(roofBaseY - lh * 0.08)} ${fmt(lx + lw * 0.64)} ${fmt(roofBaseY)}`,
      `L ${fmt(lx + lw * 0.52)} ${fmt(roofBaseY + lh * 0.04)}`,
      `L ${fmt(lx - lw * 0.52)} ${fmt(roofBaseY + lh * 0.04)}`,
      'Z',
    ].join(' ');

    // Fire-box window: subtle during day, softly glowing at dusk/night
    const winCx = lx;
    const winCy = lanternGroundY - lh * 0.685;
    const winW = lw * 0.3;
    const winH = lh * 0.16;
    const windowOpacity = lerp(0.2, 0.92, night);

    const glowHalos =
      night > 0.12
        ? [
            `<circle cx="${fmt(winCx)}" cy="${fmt(winCy)}" r="${fmt(lw * 0.92)}" fill="${accentColor}" opacity="${fmt(night * 0.14)}" />`,
            `<circle cx="${fmt(winCx)}" cy="${fmt(winCy)}" r="${fmt(lw * 0.52)}" fill="${accentColor}" opacity="${fmt(night * 0.24)}" />`,
          ].join('')
        : '';

    lanternSvg = `
      <g class="ts-stone-lantern">
        <path d="${pedestalPath}" fill="${fill}" />
        <rect x="${fmt(lx - lw * 0.16)}" y="${fmt(lanternGroundY - lh * 0.52)}" width="${fmt(lw * 0.32)}" height="${fmt(lh * 0.44)}" fill="${fill}" />
        <path d="${platformPath}" fill="${fill}" />
        <rect x="${fmt(lx - lw * 0.33)}" y="${fmt(lanternGroundY - lh * 0.8)}" width="${fmt(lw * 0.66)}" height="${fmt(lh * 0.24)}" fill="${fill}" />
        <path d="${roofPath}" fill="${fill}" />
        <circle cx="${fmt(lx)}" cy="${fmt(roofPeakY - lh * 0.03)}" r="${fmt(lw * 0.085)}" fill="${fill}" />
        ${glowHalos}
        <rect x="${fmt(winCx - winW * 0.5)}" y="${fmt(winCy - winH * 0.5)}" width="${fmt(winW)}" height="${fmt(winH)}" rx="${fmt(0.6 * unit)}" fill="${accentColor}" opacity="${fmt(windowOpacity)}" />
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
      ${lanternSvg}
    </g>`;
}

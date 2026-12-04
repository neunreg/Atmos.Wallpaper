import type { ColorPalette, SceneConfig } from '../../types/scene';
import { createRng, hashSeed, randomRange } from '../prng';

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

function buildStarsSvg(
  width: number,
  horizonY: number,
  rng: () => number,
  nightFactor: number,
  weather: SceneConfig['weather'],
): string {
  if (nightFactor <= 0.12 || weather === 'overcast' || weather === 'storm') return '';
  const visibility =
    nightFactor * (weather === 'mist' || weather === 'rain' || weather === 'snow' ? 0.35 : 1);
  if (visibility <= 0.08) return '';

  const starCount = Math.round(75 + (width / 1920) * 50);
  const stars: string[] = [];

  for (let i = 0; i < starCount; i++) {
    const x = rng() * width;
    const y = Math.pow(rng(), 1.3) * horizonY * 0.92;
    const r = randomRange(rng, 0.55, 1.85) * (width / 1920);
    const fadeByY = 1 - y / (horizonY * 1.05);
    const op = visibility * fadeByY * randomRange(rng, 0.3, 0.9);
    stars.push(
      `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="#fffaf0" opacity="${fmt(op)}" />`,
    );
  }

  return `<g class="hl-stars">${stars.join('')}</g>`;
}

function isDarkWeather(weather: SceneConfig['weather']): boolean {
  return weather === 'storm' || weather === 'overcast' || weather === 'rain';
}

/**
 * Rich 3-layer volumetric cumulus cloud builder for the Horizon Lake sky:
 * 1. Sunlit Crown / Top Rim Layer (celestial / skyHorizon tinted, shifted toward the sun)
 * 2. Volumetric Main Body Layer (overlapping rounded cumulus lobes with gently undulating undersides)
 * 3. Shaded Under-Belly / Depth Layer (skyMid / ridges[0] tinted with soft atmospheric blur)
 */
function buildSoftCloudsSvg(
  width: number,
  horizonY: number,
  sunX: number,
  rng: () => number,
  palette: ColorPalette,
  weather: SceneConfig['weather'],
  nightFactor: number,
): string {
  const count =
    weather === 'overcast' || weather === 'storm'
      ? 7
      : weather === 'rain' || weather === 'snow'
        ? 6
        : 4;

  const baseOpacity =
    weather === 'overcast' || weather === 'storm'
      ? 0.46
      : weather === 'rain'
        ? 0.38
        : 0.28 * (1 - nightFactor * 0.35);

  const clouds: string[] = [];
  for (let i = 0; i < count; i++) {
    const bandStart = (i / count) * 0.84 + 0.06;
    const bandEnd = ((i + 1) / count) * 0.84 + 0.08;
    const cx = width * randomRange(rng, bandStart, bandEnd);
    const cy = randomRange(rng, horizonY * 0.16, horizonY * 0.62);
    const cw = randomRange(rng, width * 0.16, width * 0.31);
    const ch = randomRange(rng, horizonY * 0.052, horizonY * 0.105);

    const lightDir = sunX >= cx ? 1 : -1;
    const crownDx = lightDir * ch * 0.12;
    const crownDy = -ch * 0.15;

    interface Puff {
      x: number;
      y: number;
      rx: number;
      ry: number;
      isCrown: boolean;
      isBelly: boolean;
    }

    const puffs: Puff[] = [];
    const lobeCount = Math.floor(randomRange(rng, 5, 8));

    // Upper & mid billowing cumulus puffs
    for (let l = 0; l < lobeCount; l++) {
      const t = lobeCount === 1 ? 0.5 : l / (lobeCount - 1);
      const bell = Math.sin(t * Math.PI);
      const px = cx + (t - 0.5) * cw * 0.82 + randomRange(rng, -cw * 0.035, cw * 0.035);
      const puffR = ch * (0.4 + bell * 0.56) * randomRange(rng, 0.86, 1.15);
      const py = cy - bell * ch * 0.42 + randomRange(rng, -ch * 0.08, ch * 0.09);
      const rx = puffR * randomRange(rng, 1.12, 1.44);
      const ry = puffR * randomRange(rng, 0.8, 1.02);

      puffs.push({
        x: px,
        y: py,
        rx,
        ry,
        isCrown: bell > 0.3,
        isBelly: false,
      });
    }

    // Soft pillowy lower-belly puffs with gently undulating underside (never flat!)
    const bellyCount = Math.max(4, lobeCount - 1);
    for (let b = 0; b < bellyCount; b++) {
      const t = bellyCount === 1 ? 0.5 : b / (bellyCount - 1);
      const bell = Math.sin(t * Math.PI);
      const px = cx + (t - 0.5) * cw * 0.78 + randomRange(rng, -cw * 0.03, cw * 0.03);
      const undulate = Math.sin(t * Math.PI * 2.3 + i * 1.9) * ch * 0.11;
      const py = cy + ch * (0.14 + bell * 0.08) + undulate;
      const rx = ch * (0.6 + bell * 0.46) * randomRange(rng, 0.95, 1.26);
      const ry = ch * (0.28 + bell * 0.2) * randomRange(rng, 0.88, 1.12);

      puffs.push({
        x: px,
        y: py,
        rx,
        ry,
        isCrown: false,
        isBelly: true,
      });
    }

    const opScale = randomRange(rng, 0.78, 1.14);
    const bodyOp = Math.min(0.62, baseOpacity * opScale);
    const crownOp = Math.min(0.58, bodyOp * (isDarkWeather(weather) ? 0.56 : 0.94));
    const shadowOp = Math.min(0.38, bodyOp * (isDarkWeather(weather) ? 0.8 : 0.58));

    const crownShapes = puffs
      .filter((p) => p.isCrown)
      .map(
        (p) =>
          `<ellipse cx="${fmt(p.x + crownDx)}" cy="${fmt(p.y + crownDy)}" rx="${fmt(p.rx * 1.04)}" ry="${fmt(p.ry * 1.02)}" />`,
      )
      .join('');

    const bodyShapes = puffs
      .map(
        (p) =>
          `<ellipse cx="${fmt(p.x)}" cy="${fmt(p.y)}" rx="${fmt(p.rx)}" ry="${fmt(p.ry)}" />`,
      )
      .join('');

    const innerHighlightShapes = puffs
      .filter((p) => p.isCrown)
      .map(
        (p) =>
          `<ellipse cx="${fmt(p.x + crownDx * 0.65)}" cy="${fmt(p.y - p.ry * 0.14)}" rx="${fmt(p.rx * 0.82)}" ry="${fmt(p.ry * 0.72)}" />`,
      )
      .join('');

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

    clouds.push(`
      <g class="hl-cloud">
        <!-- Soft atmospheric wisp under-shadow -->
        <g fill="${palette.skyMid}" opacity="${fmt(shadowOp * 0.64)}" filter="url(#hl-soft-blur)">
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
        <!-- Subtle inner sunlit cumulus highlight -->
        <g fill="${palette.skyHorizon}" opacity="${fmt(crownOp * 0.44)}">
          ${innerHighlightShapes}
        </g>
        <!-- Layer 3: Shaded Under-Belly / Depth -->
        <g fill="${palette.skyMid}" opacity="${fmt(shadowOp * 0.7)}" filter="url(#hl-soft-blur)">
          ${bellyShapes}
        </g>
        <g fill="${palette.ridges[0]}" opacity="${fmt(shadowOp * 0.42)}" filter="url(#hl-soft-blur)">
          ${deepCoreShapes}
        </g>
      </g>
    `);
  }

  return `<g class="hl-clouds">${clouds.join('')}</g>`;
}

/**
 * Generates smooth sweeping cubic-Bezier rolling hill paths that frame the giant sun.
 */
function buildRollingHills(
  width: number,
  horizonY: number,
  hillCount: number,
  rng: () => number,
): string[] {
  const paths: string[] = [];

  for (let i = 0; i < hillCount; i++) {
    const depth = hillCount === 1 ? 1 : i / (hillCount - 1); // 0 = farthest, 1 = closest

    // Back hills rise higher and broader; closer hills sweep gracefully from left & right flanks
    const leftPeakY = horizonY - horizonY * (0.28 - depth * 0.06) * randomRange(rng, 0.88, 1.14);
    const rightPeakY = horizonY - horizonY * (0.26 - depth * 0.05) * randomRange(rng, 0.88, 1.14);

    // Center valley saddle dips cleanly toward the shoreline so the giant sun shines unobstructed
    const saddleX = width * randomRange(rng, 0.44, 0.56);
    const saddleY = horizonY - horizonY * (0.045 - depth * 0.032);

    const leftCrestX = width * randomRange(rng, 0.12, 0.24);
    const rightCrestX = width * randomRange(rng, 0.76, 0.88);
    const leftEdgeY = leftPeakY + horizonY * randomRange(rng, 0.02, 0.09);
    const rightEdgeY = rightPeakY + horizonY * randomRange(rng, 0.02, 0.09);

    const d = [
      `M -4 ${fmt(horizonY + 4)}`,
      `L -4 ${fmt(leftEdgeY)}`,
      `C ${fmt(leftCrestX * 0.45)} ${fmt(leftPeakY - horizonY * 0.03)}, ${fmt(leftCrestX * 0.85)} ${fmt(leftPeakY)}, ${fmt(leftCrestX)} ${fmt(leftPeakY)}`,
      `C ${fmt(leftCrestX + (saddleX - leftCrestX) * 0.45)} ${fmt(leftPeakY)}, ${fmt(saddleX - (saddleX - leftCrestX) * 0.38)} ${fmt(saddleY)}, ${fmt(saddleX)} ${fmt(saddleY)}`,
      `C ${fmt(saddleX + (rightCrestX - saddleX) * 0.38)} ${fmt(saddleY)}, ${fmt(rightCrestX - (rightCrestX - saddleX) * 0.45)} ${fmt(rightPeakY)}, ${fmt(rightCrestX)} ${fmt(rightPeakY)}`,
      `C ${fmt(rightCrestX + (width - rightCrestX) * 0.35)} ${fmt(rightPeakY)}, ${fmt(width * 0.94)} ${fmt(rightEdgeY - horizonY * 0.02)}, ${fmt(width + 4)} ${fmt(rightEdgeY)}`,
      `L ${fmt(width + 4)} ${fmt(horizonY + 4)}`,
      'Z',
    ].join(' ');

    paths.push(d);
  }

  return paths;
}

/**
 * Solitary minimalist rowboat with silhouetted rower, oar, water ripples,
 * and subtle inverted low-opacity reflection beneath the hull.
 */
function buildRowboatSvg(
  boatX: number,
  boatY: number,
  unit: number,
  silhouetteColor: string,
  highlightColor: string,
): string {
  const s = unit * 1.18;

  // Local coordinates: origin at waterline center of hull
  const boatSilhouette = `
    <!-- Curved skiff hull -->
    <path d="M -34 -3 Q -22 7 0 7 Q 23 7 36 -4 Q 24 -1 0 -1 Q -22 -1 -34 -3 Z" />
    <!-- Seated rower silhouette -->
    <path d="M -6 -2 L -8 -16 Q -4 -20 3 -18 L 6 -2 Z" />
    <!-- Rower head & slight brim -->
    <circle cx="-1" cy="-23.5" r="4.1" />
    <!-- Arms angled toward oar -->
    <path d="M 1 -15 L 11 -11 L 9 -8 L -1 -12 Z" />
    <!-- Slender oar dipping into the calm lake -->
    <line x1="-2" y1="-12" x2="26" y2="11" stroke="${silhouetteColor}" stroke-width="1.65" stroke-linecap="round" />
    <ellipse cx="27.5" cy="12" rx="4.2" ry="1.6" transform="rotate(36 27.5 12)" />
  `;

  return `
    <g class="hl-rowboat">
      <!-- Subtle inverted water reflection directly beneath the hull -->
      <g transform="translate(${fmt(boatX)}, ${fmt(boatY + 12 * s)}) scale(${fmt(s)}, ${fmt(-s * 0.72)})" fill="${silhouetteColor}" opacity="0.26" filter="url(#hl-boat-reflect-blur)">
        ${boatSilhouette}
      </g>

      <!-- Gentle horizontal water ripples around hull and oar tip -->
      <ellipse cx="${fmt(boatX)}" cy="${fmt(boatY + 6.5 * s)}" rx="${fmt(46 * s)}" ry="${fmt(2.2 * s)}" fill="none" stroke="${highlightColor}" stroke-width="${fmt(1.0 * s)}" opacity="0.34" />
      <ellipse cx="${fmt(boatX)}" cy="${fmt(boatY + 9.5 * s)}" rx="${fmt(62 * s)}" ry="${fmt(2.8 * s)}" fill="none" stroke="${highlightColor}" stroke-width="${fmt(0.75 * s)}" opacity="0.18" />
      <ellipse cx="${fmt(boatX + 27 * s)}" cy="${fmt(boatY + 11.5 * s)}" rx="${fmt(11 * s)}" ry="${fmt(1.6 * s)}" fill="none" stroke="${highlightColor}" stroke-width="${fmt(0.9 * s)}" opacity="0.32" />

      <!-- Crisp rowboat & rower silhouette -->
      <g transform="translate(${fmt(boatX)}, ${fmt(boatY)}) scale(${fmt(s)})" fill="${silhouetteColor}">
        ${boatSilhouette}
      </g>
    </g>
  `;
}

function buildDistantBirdsSvg(
  sunX: number,
  sunY: number,
  sunR: number,
  rng: () => number,
  color: string,
  nightFactor: number,
  weather: SceneConfig['weather'],
  unit: number,
): string {
  if (nightFactor > 0.75 || weather === 'storm' || weather === 'rain') return '';
  const count = Math.floor(randomRange(rng, 5, 9));
  const birds: string[] = [];

  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const bx = sunX - sunR * 0.55 + t * sunR * 1.1 + randomRange(rng, -12, 12) * unit;
    const by = sunY - sunR * 0.28 + Math.sin(t * Math.PI * 1.3) * 26 * unit + randomRange(rng, -8, 8) * unit;
    const span = randomRange(rng, 5.2, 8.8) * unit;
    const lift = span * randomRange(rng, 0.28, 0.42);
    birds.push(
      `<path d="M ${fmt(bx - span)} ${fmt(by + lift * 0.25)} Q ${fmt(bx - span * 0.45)} ${fmt(by - lift)} ${fmt(bx)} ${fmt(by)} Q ${fmt(bx + span * 0.45)} ${fmt(by - lift)} ${fmt(bx + span)} ${fmt(by + lift * 0.25)}" fill="none" stroke="${color}" stroke-width="${fmt(1.35 * unit)}" stroke-linecap="round" opacity="0.62" />`,
    );
  }

  return `<g class="hl-birds">${birds.join('')}</g>`;
}

function buildWeatherOverlaySvg(
  width: number,
  height: number,
  horizonY: number,
  rng: () => number,
  weather: SceneConfig['weather'],
): string {
  const unit = width / 1920;

  if (weather === 'rain' || weather === 'storm') {
    const count = weather === 'storm' ? 190 : 125;
    const streaks: string[] = [];
    for (let i = 0; i < count; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const len = randomRange(rng, 26, 68) * unit;
      const dx = -len * 0.16;
      const op = randomRange(rng, 0.08, 0.22);
      streaks.push(
        `<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(x + dx)}" y2="${fmt(y + len)}" stroke="#dbeafe" stroke-width="${fmt(1.05 * unit)}" opacity="${fmt(op)}" />`,
      );
    }
    return `<g class="hl-weather-rain">${streaks.join('')}</g>`;
  }

  if (weather === 'snow') {
    const count = 140;
    const flakes: string[] = [];
    for (let i = 0; i < count; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const r = randomRange(rng, 1.0, 3.2) * unit;
      const op = randomRange(rng, 0.18, 0.65);
      flakes.push(
        `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="#f8fafc" opacity="${fmt(op)}" />`,
      );
    }
    return `<g class="hl-weather-snow">${flakes.join('')}</g>`;
  }

  if (weather === 'mist') {
    return `<rect x="0" y="${fmt(horizonY - height * 0.14)}" width="${width}" height="${fmt(height * 0.34)}" fill="url(#hl-lake-mist)" opacity="0.52" />`;
  }

  return '';
}

/**
 * Renders the minimalist serene Horizon Lake sunset/sunrise wallpaper as a self-contained SVG string.
 */
export function renderHorizonLakeSvg(
  config: SceneConfig,
  width: number,
  height: number,
  palette: ColorPalette,
  nightFactor: number,
  isNight: boolean,
): string {
  const baseSeed = hashSeed(config.seed || 'horizon-lake');
  const rng = createRng(baseSeed);
  const unit = Math.min(width, height) / 1080;

  // Crisp horizontal shoreline at 54% of viewport height
  const horizonY = height * 0.54;
  const lakeHeight = height - horizonY;

  // Giant luminous gradient sun/moon (~26% of viewport height)
  const sunR = Math.min(height * 0.265, width * 0.36);
  const sunX = width * randomRange(rng, 0.47, 0.53);
  const sunY = horizonY - sunR * 0.22;

  const celestialOpacity =
    config.weather === 'storm' ? 0.22 : config.weather === 'overcast' ? 0.45 : 1;

  // Build smooth sweeping cubic-Bezier rolling hills
  const hillCount = Math.max(3, Math.min(5, Math.round(config.ridgeCount) - 1));
  const hillPaths = buildRollingHills(width, horizonY, hillCount, rng);

  // Assign each hill a subtle vertical gradient using palette.ridges
  const hillGradDefs: string[] = [];
  const hillElements: string[] = [];
  const hillReflectionElements: string[] = [];

  for (let i = 0; i < hillCount; i++) {
    const colorIdx = Math.min(
      palette.ridges.length - 1,
      Math.max(0, palette.ridges.length - hillCount - 1 + i),
    );
    const topColor = palette.ridges[colorIdx];
    const botColor = palette.ridges[Math.min(palette.ridges.length - 1, colorIdx + 1)];

    hillGradDefs.push(`
    <linearGradient id="hl-hill-grad-${i}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${topColor}" />
      <stop offset="100%" stop-color="${botColor}" />
    </linearGradient>`);

    hillElements.push(`<path d="${hillPaths[i]}" fill="url(#hl-hill-grad-${i})" />`);
    hillReflectionElements.push(
      `<path d="${hillPaths[i]}" fill="${botColor}" opacity="${fmt(0.14 + (i / hillCount) * 0.14)}" />`,
    );
  }

  // Horizontal water sheen / shimmer bars catching the giant sun's reflection
  const sheenLines: string[] = [];
  const sheenCount = 26;
  for (let i = 0; i < sheenCount; i++) {
    const t = i / (sheenCount - 1);
    const easedT = Math.pow(t, 1.35);
    const sy = horizonY + 8 * unit + easedT * (lakeHeight - 24 * unit);
    const halfW = sunR * (0.95 - easedT * 0.58) * randomRange(rng, 0.72, 1.18);
    const thickness = Math.max(1.0, (2.8 - easedT * 1.1) * unit);
    const op = (0.42 - easedT * 0.28) * celestialOpacity * randomRange(rng, 0.7, 1.15);
    const xJitter = randomRange(rng, -sunR * 0.08, sunR * 0.08);
    sheenLines.push(
      `<rect x="${fmt(sunX + xJitter - halfW)}" y="${fmt(sy)}" width="${fmt(halfW * 2)}" height="${fmt(thickness)}" rx="${fmt(thickness * 0.5)}" fill="${palette.celestial}" opacity="${fmt(Math.max(0.04, op))}" />`,
    );
  }

  // Solitary rowboat positioned gracefully in the sun's reflection
  const boatX = sunX + randomRange(rng, -width * 0.025, width * 0.025);
  const boatY = horizonY + lakeHeight * 0.42;
  const boatColor = palette.ridges[palette.ridges.length - 1];

  const effectiveMist = Math.min(1, config.mistIntensity + (config.weather === 'mist' ? 0.38 : 0));
  const grainOpacity = Math.max(0, Math.min(1, config.grainIntensity)) * 0.075;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <!-- Sky gradient -->
    <linearGradient id="hl-sky-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.skyTop}" />
      <stop offset="56%" stop-color="${palette.skyMid}" />
      <stop offset="100%" stop-color="${palette.skyHorizon}" />
    </linearGradient>

    <!-- Giant sun/moon vertical luminous gradient -->
    <linearGradient id="hl-sun-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.celestial}" />
      <stop offset="68%" stop-color="${isNight ? palette.celestial : palette.accentLight}" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" />
    </linearGradient>

    <!-- Soft outer atmospheric halo around the giant sun/moon -->
    <radialGradient id="hl-sun-halo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="0.58" />
      <stop offset="48%" stop-color="${palette.celestialGlow}" stop-opacity="0.22" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0" />
    </radialGradient>

    <!-- Serene lake water base gradient -->
    <linearGradient id="hl-water-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" />
      <stop offset="32%" stop-color="${palette.skyMid}" />
      <stop offset="100%" stop-color="${palette.ridges[palette.ridges.length - 2]}" />
    </linearGradient>

    <!-- Vertical blurred reflection column of the giant sun -->
    <linearGradient id="hl-sun-reflect-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.celestial}" stop-opacity="0.78" />
      <stop offset="42%" stop-color="${palette.celestialGlow}" stop-opacity="0.46" />
      <stop offset="100%" stop-color="${palette.celestialGlow}" stop-opacity="0.04" />
    </linearGradient>

    <!-- Subtle lake mist gradient -->
    <linearGradient id="hl-lake-mist" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${palette.mistColor}" stop-opacity="0" />
      <stop offset="50%" stop-color="${palette.mistColor}" stop-opacity="0.62" />
      <stop offset="100%" stop-color="${palette.mistColor}" stop-opacity="0" />
    </linearGradient>

    <!-- Rolling hill depth gradients -->
    ${hillGradDefs.join('')}

    <!-- Gaussian blur filters for reflections and soft atmospheric clouds -->
    <filter id="hl-reflect-blur" x="-30%" y="-15%" width="160%" height="130%">
      <feGaussianBlur stdDeviation="${fmt(22 * unit)}" />
    </filter>

    <filter id="hl-hill-reflect-blur" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="${fmt(6 * unit)}" />
    </filter>

    <filter id="hl-boat-reflect-blur" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="${fmt(1.8 * unit)}" />
    </filter>

    <filter id="hl-soft-blur" x="-18%" y="-25%" width="136%" height="150%">
      <feGaussianBlur stdDeviation="${fmt(3.0 * unit)}" />
    </filter>

    <!-- Clean horizon clips for sky/hills vs reflective lake -->
    <clipPath id="hl-sky-clip">
      <rect x="0" y="0" width="${width}" height="${fmt(horizonY)}" />
    </clipPath>

    <clipPath id="hl-water-clip">
      <rect x="0" y="${fmt(horizonY)}" width="${width}" height="${fmt(lakeHeight)}" />
    </clipPath>

    <radialGradient id="hl-vignette" cx="50%" cy="50%" r="74%">
      <stop offset="60%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.28" />
    </radialGradient>

    ${
      grainOpacity > 0.004
        ? `<filter id="hl-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>`
        : ''
    }
  </defs>

  <!-- Sky above shoreline -->
  <rect x="0" y="0" width="${width}" height="${fmt(horizonY + 2)}" fill="url(#hl-sky-grad)" />

  <!-- Sky Elements (clipped cleanly at shoreline) -->
  <g clip-path="url(#hl-sky-clip)">
    <!-- Stars -->
    ${config.showStars ? buildStarsSvg(width, horizonY, rng, nightFactor, config.weather) : ''}

    <!-- Giant Luminous Gradient Sun / Moon -->
    <g class="hl-celestial" opacity="${fmt(celestialOpacity)}">
      <circle cx="${fmt(sunX)}" cy="${fmt(sunY)}" r="${fmt(sunR * 2.15)}" fill="url(#hl-sun-halo)" />
      <circle cx="${fmt(sunX)}" cy="${fmt(sunY)}" r="${fmt(sunR)}" fill="url(#hl-sun-grad)" />
    </g>

    <!-- Volumetric Multi-Layered Clouds -->
    ${config.showClouds ? buildSoftCloudsSvg(width, horizonY, sunX, rng, palette, config.weather, nightFactor) : ''}

    <!-- Distant Minimalist Birds -->
    ${config.showBirds ? buildDistantBirdsSvg(sunX, sunY, sunR, rng, palette.ridges[palette.ridges.length - 2], nightFactor, config.weather, unit) : ''}

    <!-- Smooth Sweeping Cubic-Bezier Rolling Hills -->
    <g class="hl-hills">
      ${hillElements.join('\n      ')}
    </g>

    <!-- Soft Horizon Atmospheric Mist -->
    ${
      effectiveMist > 0.04
        ? `<rect x="0" y="${fmt(horizonY - height * 0.16)}" width="${width}" height="${fmt(height * 0.2)}" fill="url(#hl-lake-mist)" opacity="${fmt(effectiveMist * 0.48)}" />`
        : ''
    }
  </g>

  <!-- Serene Reflective Lake (below shoreline) -->
  <g class="hl-lake" clip-path="url(#hl-water-clip)">
    <!-- Base water gradient -->
    <rect x="0" y="${fmt(horizonY)}" width="${width}" height="${fmt(lakeHeight)}" fill="url(#hl-water-grad)" />

    <!-- Subtle inverted reflection of the rolling hills -->
    <g transform="translate(0, ${fmt(horizonY * 1.48)}) scale(1, -0.48)" filter="url(#hl-hill-reflect-blur)">
      ${hillReflectionElements.join('\n      ')}
    </g>

    <!-- Soft Gaussian-blurred vertical light reflection of the giant sun -->
    <g opacity="${fmt(celestialOpacity)}" filter="url(#hl-reflect-blur)">
      <!-- Wide ambient water glow beneath the sun -->
      <ellipse cx="${fmt(sunX)}" cy="${fmt(horizonY + lakeHeight * 0.22)}" rx="${fmt(sunR * 1.35)}" ry="${fmt(lakeHeight * 0.45)}" fill="${palette.celestialGlow}" opacity="0.34" />
      <!-- Tapering luminous reflection column -->
      <polygon points="${fmt(sunX - sunR * 0.88)},${fmt(horizonY)} ${fmt(sunX + sunR * 0.88)},${fmt(horizonY)} ${fmt(sunX + sunR * 0.34)},${fmt(height + 10)} ${fmt(sunX - sunR * 0.34)},${fmt(height + 10)}" fill="url(#hl-sun-reflect-grad)" />
    </g>

    <!-- Subtle horizontal water sheen & shimmer bars -->
    <g class="hl-water-sheen">
      ${sheenLines.join('\n      ')}
    </g>

    <!-- Crisp subtle shoreline gleam -->
    <line x1="0" y1="${fmt(horizonY + 0.75 * unit)}" x2="${width}" y2="${fmt(horizonY + 0.75 * unit)}" stroke="${palette.celestial}" stroke-width="${fmt(1.5 * unit)}" opacity="${fmt(0.32 * celestialOpacity)}" />

    <!-- Minimalist Solitary Rowboat + Inverted Reflection -->
    ${config.showBoat ? buildRowboatSvg(boatX, boatY, unit, boatColor, palette.celestial) : ''}
  </g>

  <!-- Optional Weather Overlay -->
  ${buildWeatherOverlaySvg(width, height, horizonY, rng, config.weather)}

  <!-- Subtle Vignette -->
  <rect width="${width}" height="${height}" fill="url(#hl-vignette)" pointer-events="none" />

  <!-- Poster Film Grain -->
  ${
    grainOpacity > 0.004
      ? `<rect width="${width}" height="${height}" filter="url(#hl-grain)" opacity="${fmt(grainOpacity)}" style="mix-blend-mode: overlay" pointer-events="none" />`
      : ''
  }
</svg>`;
}

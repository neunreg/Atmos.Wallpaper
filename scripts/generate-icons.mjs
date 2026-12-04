import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = resolve(__dirname, '..', 'src-tauri', 'icons');
const publicDir = resolve(__dirname, '..', 'public');

/**
 * Atmos Wallpaper — Layered Atmospheric Waves App Icon (512x512 viewBox).
 * Style-agnostic geometric emblem featuring three sweeping translucent wave bands
 * beneath a soft atmospheric glow, engineered to stay crisp from 16px system tray
 * icons up to 512px HiDPI displays.
 */
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <clipPath id="atmos-badge-clip">
      <rect x="16" y="16" width="480" height="480" rx="112" ry="112" />
    </clipPath>

    <!-- Atmospheric sky gradient (deep twilight zenith to serene horizon) -->
    <linearGradient id="atmos-sky" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0%" stop-color="#0a1128" />
      <stop offset="42%" stop-color="#17305c" />
      <stop offset="78%" stop-color="#2a6f97" />
      <stop offset="100%" stop-color="#62b6cb" />
    </linearGradient>

    <!-- Subtle warm golden-hour atmospheric bloom -->
    <radialGradient id="atmos-bloom" cx="68%" cy="28%" r="44%">
      <stop offset="0%" stop-color="#ffe5b4" stop-opacity="0.92" />
      <stop offset="28%" stop-color="#ffbe76" stop-opacity="0.52" />
      <stop offset="65%" stop-color="#f08a5d" stop-opacity="0.16" />
      <stop offset="100%" stop-color="#f08a5d" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="atmos-orb" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff8e1" />
      <stop offset="100%" stop-color="#ffd17a" />
    </linearGradient>

    <!-- Wave 1 (back translucent sky/mist band) -->
    <linearGradient id="atmos-wave-1" x1="0" y1="0" x2="1" y2="0.8">
      <stop offset="0%" stop-color="#90e0ef" stop-opacity="0.72" />
      <stop offset="55%" stop-color="#48cae4" stop-opacity="0.62" />
      <stop offset="100%" stop-color="#ffb870" stop-opacity="0.58" />
    </linearGradient>

    <!-- Wave 2 (mid luminous cerulean-indigo band) -->
    <linearGradient id="atmos-wave-2" x1="0" y1="0.1" x2="1" y2="0.9">
      <stop offset="0%" stop-color="#2a6f97" stop-opacity="0.88" />
      <stop offset="50%" stop-color="#1d4e89" stop-opacity="0.86" />
      <stop offset="100%" stop-color="#4ea8de" stop-opacity="0.82" />
    </linearGradient>

    <!-- Wave 3 (foreground deep obsidian-navy band) -->
    <linearGradient id="atmos-wave-3" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f2547" stop-opacity="0.96" />
      <stop offset="60%" stop-color="#0a1730" stop-opacity="0.98" />
      <stop offset="100%" stop-color="#060d1f" stop-opacity="1" />
    </linearGradient>

    <!-- Crisp translucent wave crest highlights -->
    <linearGradient id="atmos-crest-1" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.15" />
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.65" />
      <stop offset="100%" stop-color="#ffe8c2" stop-opacity="0.45" />
    </linearGradient>

    <linearGradient id="atmos-crest-2" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#90e0ef" stop-opacity="0.55" />
      <stop offset="55%" stop-color="#e0fbfc" stop-opacity="0.72" />
      <stop offset="100%" stop-color="#90e0ef" stop-opacity="0.2" />
    </linearGradient>

    <linearGradient id="atmos-rim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#caf0f8" stop-opacity="0.38" />
      <stop offset="50%" stop-color="#90e0ef" stop-opacity="0.12" />
      <stop offset="100%" stop-color="#050b18" stop-opacity="0.55" />
    </linearGradient>
  </defs>

  <g clip-path="url(#atmos-badge-clip)">
    <!-- Sky canvas -->
    <rect x="16" y="16" width="480" height="480" fill="url(#atmos-sky)" />

    <!-- Subtle atmospheric bloom & celestial orb -->
    <rect x="16" y="16" width="480" height="480" fill="url(#atmos-bloom)" />
    <circle cx="344" cy="146" r="46" fill="url(#atmos-orb)" opacity="0.95" />

    <!-- Layer 1: High translucent atmospheric wave -->
    <path
      d="M 16 258
         C 118 194, 214 202, 312 246
         C 390 280, 446 268, 496 232
         L 496 496 L 16 496 Z"
      fill="url(#atmos-wave-1)"
    />
    <path
      d="M 16 258
         C 118 194, 214 202, 312 246
         C 390 280, 446 268, 496 232"
      fill="none"
      stroke="url(#atmos-crest-1)"
      stroke-width="6"
      stroke-linecap="round"
    />

    <!-- Layer 2: Mid sweeping translucent atmospheric wave -->
    <path
      d="M 16 322
         C 104 358, 188 264, 294 294
         C 382 320, 442 296, 496 266
         L 496 496 L 16 496 Z"
      fill="url(#atmos-wave-2)"
    />
    <path
      d="M 16 322
         C 104 358, 188 264, 294 294
         C 382 320, 442 296, 496 266"
      fill="none"
      stroke="url(#atmos-crest-2)"
      stroke-width="6"
      stroke-linecap="round"
    />

    <!-- Layer 3: Foreground deep atmospheric wave -->
    <path
      d="M 16 376
         C 128 324, 232 394, 344 366
         C 414 348, 460 356, 496 372
         L 496 496 L 16 496 Z"
      fill="url(#atmos-wave-3)"
    />
    <path
      d="M 16 376
         C 128 324, 232 394, 344 366
         C 414 348, 460 356, 496 372"
      fill="none"
      stroke="#48cae4"
      stroke-opacity="0.48"
      stroke-width="5"
      stroke-linecap="round"
    />
  </g>

  <!-- Crisp inner badge border -->
  <rect
    x="18"
    y="18"
    width="476"
    height="476"
    rx="110"
    ry="110"
    fill="none"
    stroke="url(#atmos-rim)"
    stroke-width="4"
  />
</svg>
`;

/**
 * Render the master SVG into a crisp PNG buffer at the requested square size.
 * @param {number} size
 * @returns {Buffer}
 */
function renderPng(size) {
  const resvg = new Resvg(ICON_SVG, {
    fitTo: {
      mode: 'width',
      value: size,
    },
  });
  const rendered = resvg.render();
  return Buffer.from(rendered.asPng());
}

/**
 * Build a standard Vista+ multi-resolution Windows ICO file embedding PNG frames.
 * @param {Array<{ size: number, data: Buffer }>} frames
 * @returns {Buffer}
 */
function buildIco(frames) {
  const headerSize = 6;
  const entrySize = 16;
  const directorySize = headerSize + entrySize * frames.length;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Image type: 1 = ICO
  header.writeUInt16LE(frames.length, 4);

  const entries = [];
  let offset = directorySize;

  for (const { size, data } of frames) {
    const entry = Buffer.alloc(entrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // Width (0 means 256)
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // Height (0 means 256)
    entry.writeUInt8(0, 2); // Color palette count (0 for PNG)
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(data.length, 8); // Image data size in bytes
    entry.writeUInt32LE(offset, 12); // Offset from beginning of file
    entries.push(entry);
    offset += data.length;
  }

  return Buffer.concat([header, ...entries, ...frames.map((f) => f.data)]);
}

function main() {
  mkdirSync(iconsDir, { recursive: true });
  mkdirSync(publicDir, { recursive: true });

  const faviconPath = resolve(publicDir, 'favicon.svg');
  writeFileSync(faviconPath, ICON_SVG, 'utf8');
  console.log(`Generated public/favicon.svg (${ICON_SVG.length} bytes)`);

  const pngOutputs = [
    { filename: '32x32.png', size: 32 },
    { filename: '128x128.png', size: 128 },
    { filename: '128x128@2x.png', size: 256 },
    { filename: 'icon.png', size: 512 },
  ];

  const pngCache = new Map();
  const getPng = (size) => {
    if (!pngCache.has(size)) {
      pngCache.set(size, renderPng(size));
    }
    return pngCache.get(size);
  };

  for (const { filename, size } of pngOutputs) {
    const outPath = resolve(iconsDir, filename);
    const buf = getPng(size);
    writeFileSync(outPath, buf);
    console.log(`Generated ${filename} (${size}x${size}, ${buf.length} bytes)`);
  }

  const icoSizes = [16, 32, 48, 256];
  const icoFrames = icoSizes.map((size) => ({ size, data: getPng(size) }));
  const icoBuffer = buildIco(icoFrames);
  const icoPath = resolve(iconsDir, 'icon.ico');
  writeFileSync(icoPath, icoBuffer);
  console.log(
    `Generated icon.ico (${icoSizes.join('/')}px PNG frames, ${icoBuffer.length} bytes)`,
  );
}

main();

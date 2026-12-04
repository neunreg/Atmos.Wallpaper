import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = resolve(__dirname, '..', 'src-tauri', 'icons');

/**
 * Branded RidgeCraft Firewatch App Icon (512x512 viewBox).
 * Designed with bold silhouettes and high-contrast warm sunset hues so it stays
 * razor-sharp from 16x16 Windows system-tray icons up to 512x512 HiDPI displays.
 */
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <clipPath id="badge-clip">
      <rect x="16" y="16" width="480" height="480" rx="112" ry="112" />
    </clipPath>

    <linearGradient id="sky-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1b0d26" />
      <stop offset="28%" stop-color="#4e1a36" />
      <stop offset="54%" stop-color="#b83b2e" />
      <stop offset="76%" stop-color="#ef8332" />
      <stop offset="100%" stop-color="#ffd166" />
    </linearGradient>

    <radialGradient id="sun-glow" cx="50%" cy="44%" r="36%">
      <stop offset="0%" stop-color="#fff4c4" stop-opacity="0.95" />
      <stop offset="35%" stop-color="#ffc857" stop-opacity="0.55" />
      <stop offset="70%" stop-color="#f07138" stop-opacity="0.18" />
      <stop offset="100%" stop-color="#f07138" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="sun-disc" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff9db" />
      <stop offset="100%" stop-color="#ffcf5c" />
    </linearGradient>

    <linearGradient id="ridge-far" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#8f2f43" />
      <stop offset="100%" stop-color="#5e1d34" />
    </linearGradient>

    <linearGradient id="ridge-mid" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#521933" />
      <stop offset="100%" stop-color="#310f24" />
    </linearGradient>

    <linearGradient id="ridge-near" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#280d20" />
      <stop offset="100%" stop-color="#140712" />
    </linearGradient>

    <radialGradient id="window-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff6b8" stop-opacity="0.95" />
      <stop offset="60%" stop-color="#ffb703" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#ffb703" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="rim-highlight" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffe5b4" stop-opacity="0.34" />
      <stop offset="50%" stop-color="#ff9e5e" stop-opacity="0.12" />
      <stop offset="100%" stop-color="#140712" stop-opacity="0.45" />
    </linearGradient>
  </defs>

  <g clip-path="url(#badge-clip)">
    <!-- Sunset sky -->
    <rect x="16" y="16" width="480" height="480" fill="url(#sky-grad)" />

    <!-- Subtle twilight stars near top edge -->
    <g fill="#ffe8c2" opacity="0.65">
      <circle cx="96" cy="84" r="3" />
      <circle cx="164" cy="64" r="2.2" />
      <circle cx="358" cy="72" r="2.6" />
      <circle cx="418" cy="108" r="2.2" />
      <circle cx="122" cy="126" r="1.8" />
    </g>

    <!-- Golden sun halo + disc -->
    <rect x="16" y="16" width="480" height="480" fill="url(#sun-glow)" />
    <circle cx="256" cy="218" r="78" fill="url(#sun-disc)" />

    <!-- Distant mountain ridge -->
    <path
      d="M 16 322
         L 92 262 L 154 290 L 214 248 L 284 274 L 356 232 L 424 272 L 496 246
         L 496 496 L 16 496 Z"
      fill="url(#ridge-far)"
    />

    <!-- Midground mountain ridge (central lookout peak) -->
    <path
      d="M 16 356
         L 78 318 L 156 346 L 222 292 L 256 276 L 292 294 L 368 338 L 444 298 L 496 324
         L 496 496 L 16 496 Z"
      fill="url(#ridge-mid)"
    />

    <!-- Fire Lookout Watchtower silhouette perched on the central peak -->
    <g id="watchtower">
      <!-- Warm beacon aura around lookout cab window -->
      <circle cx="256" cy="210" r="34" fill="url(#window-glow)" />

      <!-- Support stilts & cross-bracing -->
      <g stroke="#1b0917" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <line x1="238" y1="226" x2="226" y2="294" />
        <line x1="274" y1="226" x2="286" y2="294" />
        <line x1="256" y1="226" x2="256" y2="288" />
        <line x1="234" y1="246" x2="278" y2="246" />
        <line x1="230" y1="270" x2="282" y2="270" />
        <line x1="234" y1="246" x2="281" y2="270" />
        <line x1="278" y1="246" x2="231" y2="270" />
      </g>

      <!-- Observation deck & railing -->
      <rect x="218" y="220" width="76" height="8" rx="2.5" fill="#1b0917" />
      <rect x="222" y="210" width="68" height="4" rx="1.5" fill="#1b0917" />
      <rect x="223" y="212" width="4" height="10" fill="#1b0917" />
      <rect x="285" y="212" width="4" height="10" fill="#1b0917" />

      <!-- Lookout cabin body -->
      <rect x="232" y="196" width="48" height="26" rx="2" fill="#1b0917" />

      <!-- Glowing amber lookout window -->
      <rect x="238" y="202" width="36" height="12" rx="1.5" fill="#ffe17d" />
      <rect x="254.5" y="202" width="3" height="12" fill="#1b0917" />

      <!-- Pitched lookout roof with subtle overhang -->
      <path d="M 218 198 L 256 174 L 294 198 Z" fill="#1b0917" />
      <rect x="253.5" y="164" width="5" height="14" rx="2" fill="#1b0917" />
    </g>

    <!-- Foreground dark ridge with pine silhouettes framing the lookout -->
    <path
      d="M 16 392
         L 58 370 L 116 404 L 182 376 L 256 418 L 332 374 L 404 402 L 462 368 L 496 388
         L 496 496 L 16 496 Z"
      fill="url(#ridge-near)"
    />

    <!-- Bold pine tree silhouettes on left & right foreground ridges -->
    <g fill="#140712">
      <!-- Left cluster -->
      <path d="M 62 316 L 86 382 L 38 382 Z" />
      <path d="M 62 338 L 92 404 L 32 404 Z" />
      <path d="M 102 344 L 122 404 L 82 404 Z" />
      <path d="M 142 356 L 158 408 L 126 408 Z" />

      <!-- Right cluster -->
      <path d="M 450 314 L 474 380 L 426 380 Z" />
      <path d="M 450 336 L 480 402 L 420 402 Z" />
      <path d="M 408 344 L 428 404 L 388 404 Z" />
      <path d="M 368 356 L 384 408 L 352 408 Z" />
    </g>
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
    stroke="url(#rim-highlight)"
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
    `Generated icon.ico (${icoSizes.join('/')}px PNG frames, ${icoBuffer.length} bytes)`
  );
}

main();

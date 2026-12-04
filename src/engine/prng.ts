/**
 * Deterministic seeded PRNG and 1D smooth noise utilities for procedural landscapes.
 */

export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed: string | number): () => number {
  let state = typeof seed === 'string' ? hashSeed(seed) : seed >>> 0;
  if (state === 0) state = 0x6d2b79f5;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

/**
 * Generates a 1D smooth fractal noise sampler in [0, 1] using cosine-interpolated value noise.
 */
export function createNoise1D(seed: number, tableSize = 256): (x: number) => number {
  const rng = createRng(seed);
  const values = new Float64Array(tableSize);
  for (let i = 0; i < tableSize; i++) {
    values[i] = rng();
  }

  return (x: number): number => {
    const scaled = ((x % tableSize) + tableSize) % tableSize;
    const i0 = Math.floor(scaled);
    const i1 = (i0 + 1) % tableSize;
    const frac = scaled - i0;
    const smooth = (1 - Math.cos(frac * Math.PI)) * 0.5;
    return values[i0] * (1 - smooth) + values[i1] * smooth;
  };
}

/**
 * Multi-octave fractal Brownian motion (fBm) in [0, 1].
 */
export function fbm1D(
  noise: (x: number) => number,
  x: number,
  octaves = 4,
  lacunarity = 2.05,
  gain = 0.48,
): number {
  let amplitude = 1;
  let frequency = 1;
  let sum = 0;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    sum += noise(x * frequency) * amplitude;
    norm += amplitude;
    frequency *= lacunarity;
    amplitude *= gain;
  }

  return sum / norm;
}

const ADJECTIVES = [
  'amber',
  'aspen',
  'cedar',
  'cinder',
  'cobalt',
  'crimson',
  'ember',
  'glacier',
  'granite',
  'hemlock',
  'juniper',
  'lichen',
  'misty',
  'obsidian',
  'ochre',
  'pine',
  'quartz',
  'scarlet',
  'shoshone',
  'timber',
  'velvet',
  'wyoming',
];

const NOUNS = [
  'basin',
  'canyon',
  'crest',
  'divide',
  'hollow',
  'lookout',
  'mesa',
  'overlook',
  'pass',
  'peak',
  'ridge',
  'summit',
  'trail',
  'valley',
  'watch',
];

export function generateRandomSeed(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const num = Math.floor(10 + Math.random() * 89);
  return `${adj}-${noun}-${num}`;
}

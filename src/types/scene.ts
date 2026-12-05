export type WallpaperStyle =
  | 'wilderness'
  | 'horizon-lake'
  | 'torii-sanctuary'
  | 'midnight-city'
  | 'windmill-meadow'
  | 'pixel-lighthouse'
  | 'abstract-waves'
  | 'ascii-art';

export type WeatherCondition = 'clear' | 'mist' | 'overcast' | 'rain' | 'snow' | 'storm';

export type LandmarkType = 'watchtower' | 'cabin' | 'hiker' | 'campfire' | 'observatory' | 'none';

export type MonitorFitMode = 'fill' | 'span';

export interface MonitorInfo {
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  scaleFactor: number;
  isPrimary: boolean;
}

export interface MultiMonitorLayout {
  monitors: MonitorInfo[];
  totalWidth: number;
  totalHeight: number;
  primaryWidth: number;
  primaryHeight: number;
}

export type SanctuaryLandmark = 'valley-torii' | 'summit-torii' | 'arch-bridge';

export type PixelScale = 'fine' | 'medium' | 'chunky';

export type AbstractMode = 'silk-ribbons' | 'fluted-glass' | 'eclipse-orb';

export type AsciiDensity = 'compact' | 'balanced' | 'detailed';

export type AsciiCharset = 'classic' | 'blocks' | 'matrix';

export type PaletteId =
  | 'dynamic'
  | 'glacier-watch'
  | 'shoshone-dusk'
  | 'midnight-pines'
  | 'wyoming-ember'
  | 'cascade-dawn'
  | 'alpine-mist'
  | 'emerald-lake'
  | 'aurora-borealis'
  | 'mint-skyline'
  | 'silk-ember'
  | 'cobalt-prism'
  | 'terminal-phosphor';

export interface ResolutionPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  aspect: string;
}

export interface ColorPalette {
  id: PaletteId;
  name: string;
  description: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  celestial: string;
  celestialGlow: string;
  /** Ordered from farthest mountain ridge (index 0) to closest foreground (last). */
  ridges: [string, string, string, string, string, string];
  mistColor: string;
  accentLight: string;
}

export interface SceneConfig {
  style: WallpaperStyle;
  seed: string;
  paletteId: PaletteId;
  /** Hours in 0..24 range (e.g. 18.5 = 6:30 PM). */
  timeOfDay: number;
  /** When true, timeOfDay stays synced to the user's system clock. */
  liveTimeSync: boolean;
  weather: WeatherCondition;
  /** Number of mountain/forest/city/wave layers (4..6). */
  ridgeCount: number;
  /** Forest pine density or skyline building density (0..1). */
  treeDensity: number;
  /** Atmospheric mist intensity (0..1). */
  mistIntensity: number;
  /** Subtle poster film grain intensity (0..1). */
  grainIntensity: number;
  landmark: LandmarkType;
  /** Combinable landmarks for wilderness scenes (multiple landmarks can be active simultaneously). */
  landmarks: LandmarkType[];
  showPowerLines: boolean;
  showRiver: boolean;
  showBirds: boolean;
  showClouds: boolean;
  showStars: boolean;
  showBoat: boolean;
  /** Torii & Valley Bridge style landmark variant. */
  sanctuaryLandmark: SanctuaryLandmark;
  /** Moonrise Skyline glowing building windows toggle. */
  showCityLights: boolean;
  /** Moonlit Windmill shooting star & tree swing toggles. */
  showShootingStar: boolean;
  /** Pixel Lighthouse grid granularity. */
  pixelScale: PixelScale;
  /** Silk Waves & Fluted Glass abstract sub-mode. */
  abstractMode: AbstractMode;
  /** Optional halftone dot-matrix texture for abstract modes. */
  showHalftone: boolean;
  /** ASCII Art character grid density. */
  asciiDensity: AsciiDensity;
  /** ASCII Art character ramp preset. */
  asciiCharset: AsciiCharset;
  /** Subtle CRT scanline overlay for ASCII Art. */
  showScanlines: boolean;
  resolutionId: string;
  /** Optional custom tint shift (-180..180 degrees) applied to palette. */
  hueShift: number;
}

export interface SavedScene {
  id: string;
  name: string;
  createdAt: number;
  config: SceneConfig;
}

export interface LiveWeatherData {
  locationName: string;
  temperatureC: number;
  condition: WeatherCondition;
  description: string;
  updatedAt: number;
}

export interface StyleDefinition {
  id: WallpaperStyle;
  name: string;
  tagline: string;
  recommendedPalette: PaletteId;
}

export const WALLPAPER_STYLES: StyleDefinition[] = [
  {
    id: 'wilderness',
    name: 'Firewatch Lookout',
    tagline: 'Layered alpine ridges, pines & 4-bay lattice watchtower',
    recommendedPalette: 'glacier-watch',
  },
  {
    id: 'horizon-lake',
    name: 'Horizon Lake',
    tagline: 'Giant sunset, smooth emerald hills & calm boat reflection',
    recommendedPalette: 'emerald-lake',
  },
  {
    id: 'torii-sanctuary',
    name: 'Torii & Valley Bridge',
    tagline: 'Misty cedar valleys, shrine gates, pagoda & arched bridge',
    recommendedPalette: 'glacier-watch',
  },
  {
    id: 'midnight-city',
    name: 'Moonrise Skyline',
    tagline: 'Giant glowing moon behind layered city towers & lit windows',
    recommendedPalette: 'mint-skyline',
  },
  {
    id: 'windmill-meadow',
    name: 'Moonlit Windmill',
    tagline: 'Cozy hilltop windmill, glowing cottage, tree swing & shooting star',
    recommendedPalette: 'aurora-borealis',
  },
  {
    id: 'pixel-lighthouse',
    name: 'Pixel Lighthouse',
    tagline: 'Crisp retro pixel-art coastal beacon, dithered clouds & sea',
    recommendedPalette: 'alpine-mist',
  },
  {
    id: 'abstract-waves',
    name: 'Silk & Fluted Glass',
    tagline: '3D layered silk ribbons, fluted prism slats & eclipse aura',
    recommendedPalette: 'silk-ember',
  },
  {
    id: 'ascii-art',
    name: 'ASCII Terminal',
    tagline: 'Procedural monospace ASCII landscapes, weather & CRT glow',
    recommendedPalette: 'terminal-phosphor',
  },
];

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
  { id: '1080p', label: 'Full HD', width: 1920, height: 1080, aspect: '16:9' },
  { id: '1440p', label: 'QHD / 2K', width: 2560, height: 1440, aspect: '16:9' },
  { id: '4k', label: '4K UHD', width: 3840, height: 2160, aspect: '16:9' },
  { id: 'ultrawide', label: 'Ultrawide', width: 3440, height: 1440, aspect: '21:9' },
  { id: 'super-ultrawide', label: 'Super Ultrawide', width: 5120, height: 1440, aspect: '32:9' },
  { id: 'dual-1080p', label: 'Dual 1080p', width: 3840, height: 1080, aspect: '32:9' },
  { id: 'mobile', label: 'Mobile', width: 1440, height: 3200, aspect: '9:20' },
];

export const DEFAULT_SCENE_CONFIG: SceneConfig = {
  style: 'wilderness',
  seed: 'shoshone-74',
  paletteId: 'glacier-watch',
  timeOfDay: 19.25,
  liveTimeSync: false,
  weather: 'clear',
  ridgeCount: 6,
  treeDensity: 0.78,
  mistIntensity: 0.4,
  grainIntensity: 0.25,
  landmark: 'watchtower',
  landmarks: ['watchtower'],
  showPowerLines: true,
  showRiver: false,
  showBirds: true,
  showClouds: true,
  showStars: true,
  showBoat: true,
  sanctuaryLandmark: 'valley-torii',
  showCityLights: true,
  showShootingStar: true,
  pixelScale: 'medium',
  abstractMode: 'silk-ribbons',
  showHalftone: false,
  asciiDensity: 'balanced',
  asciiCharset: 'classic',
  showScanlines: true,
  resolutionId: '1440p',
  hueShift: 0,
};

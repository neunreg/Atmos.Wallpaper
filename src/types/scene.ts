export type WallpaperStyle =
  | 'wilderness'
  | 'horizon-lake'
  | 'silk-waves'
  | 'liquid-obsidian'
  | 'fluted-glass';

export type WeatherCondition = 'clear' | 'mist' | 'overcast' | 'rain' | 'snow' | 'storm';

export type LandmarkType = 'watchtower' | 'cabin' | 'hiker' | 'none';

export type PaletteId =
  | 'dynamic'
  | 'shoshone-dusk'
  | 'glacier-watch'
  | 'wyoming-ember'
  | 'cascade-dawn'
  | 'midnight-pines'
  | 'alpine-mist'
  | 'emerald-lake'
  | 'cobalt-silk'
  | 'neon-velvet'
  | 'obsidian-chrome'
  | 'bauhaus-prism'
  | 'aurora-borealis';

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
  /** Number of mountain/forest ridge layers (4..6) or wave/blob layers. */
  ridgeCount: number;
  /** Forest pine density along closer ridges (0..1). */
  treeDensity: number;
  /** Atmospheric mist intensity (0..1) or wave glow softness. */
  mistIntensity: number;
  /** Subtle poster film grain intensity (0..1). */
  grainIntensity: number;
  landmark: LandmarkType;
  showPowerLines: boolean;
  showRiver: boolean;
  showBirds: boolean;
  showClouds: boolean;
  showStars: boolean;
  /** Style-specific controls for abstract & lake themes. */
  showBoat: boolean;
  /** Softness / blur amount for Silk Waves & Liquid Obsidian (0..1). */
  softness: number;
  /** Vertical rib density for Fluted Glass (8..32). */
  fluteCount: number;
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
    id: 'silk-waves',
    name: 'Velvet Silk',
    tagline: 'Smooth flowing dark gradients & luminous satin folds',
    recommendedPalette: 'cobalt-silk',
  },
  {
    id: 'liquid-obsidian',
    name: 'Liquid Obsidian',
    tagline: 'OLED dark organic forms with crisp silver rim lighting',
    recommendedPalette: 'obsidian-chrome',
  },
  {
    id: 'fluted-glass',
    name: 'Fluted Glass',
    tagline: 'Architectural ribbed glass over bold prism geometry',
    recommendedPalette: 'bauhaus-prism',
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
  showPowerLines: true,
  showRiver: false,
  showBirds: true,
  showClouds: true,
  showStars: true,
  showBoat: true,
  softness: 0.65,
  fluteCount: 16,
  resolutionId: '1440p',
  hueShift: 0,
};

import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Compass,
  Download,
  Image as ImageIcon,
  Landmark,
  Layers,
  Loader2,
  MapPin,
  Monitor,
  MonitorCheck,
  Palette,
  RotateCcw,
  Search,
  Shuffle,
  Sliders,
  Sparkles,
  Sun,
  Terminal,
  Trees,
  Wand2,
  Waves,
  Wind,
} from 'lucide-react';
import { CURATED_PALETTES, formatTimeOfDay, getTimePhaseLabel } from '../engine/palettes';
import type {
  AbstractMode,
  AsciiCharset,
  AsciiDensity,
  LandmarkType,
  LiveWeatherData,
  MonitorFitMode,
  MultiMonitorLayout,
  PaletteId,
  PixelScale,
  SanctuaryLandmark,
  SceneConfig,
  WallpaperStyle,
  WeatherCondition,
} from '../types/scene';
import { RESOLUTION_PRESETS, WALLPAPER_STYLES } from '../types/scene';

interface StudioSidebarProps {
  config: SceneConfig;
  onChange: (patch: Partial<SceneConfig>) => void;
  onRandomize: () => void;
  onDownloadPng: () => Promise<void>;
  onDownloadSvg: () => void;
  onOpenWindowsHelper: () => void;
  isExporting: boolean;
  liveWeather: LiveWeatherData | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onSyncGpsWeather: () => Promise<void>;
  onSearchCityWeather: (city: string) => Promise<void>;
  isDesktop?: boolean;
  isApplying?: boolean;
  justApplied?: boolean;
  onApplyDesktop?: () => Promise<void>;
  monitorLayout?: MultiMonitorLayout | null;
  monitorFitMode?: MonitorFitMode;
  onChangeMonitorFitMode?: (mode: MonitorFitMode) => void;
}

type StudioTab = 'styles' | 'atmosphere' | 'palette' | 'export';

const WEATHER_OPTIONS: Array<{
  id: WeatherCondition;
  label: string;
  Icon: typeof Sun;
}> = [
  { id: 'clear', label: 'Clear', Icon: Sun },
  { id: 'mist', label: 'Mist', Icon: CloudFog },
  { id: 'overcast', label: 'Cloudy', Icon: Cloud },
  { id: 'rain', label: 'Rain', Icon: CloudRain },
  { id: 'snow', label: 'Snow', Icon: CloudSnow },
  { id: 'storm', label: 'Storm', Icon: CloudLightning },
];

const TIME_PRESETS = [
  { label: 'Dawn', hour: 5.75 },
  { label: 'Noon', hour: 13.0 },
  { label: 'Dusk', hour: 19.25 },
  { label: 'Night', hour: 23.0 },
];

const STYLE_ICONS: Record<WallpaperStyle, typeof Sun> = {
  wilderness: Trees,
  'horizon-lake': Waves,
  'torii-sanctuary': Landmark,
  'midnight-city': Building2,
  'windmill-meadow': Wind,
  'pixel-lighthouse': Compass,
  'abstract-waves': Layers,
  'ascii-art': Terminal,
};

const HUE_PRESETS = [-60, 0, 60, 120] as const;

const WILDERNESS_LANDMARKS: Array<{
  id: Exclude<LandmarkType, 'none'>;
  label: string;
  hint: string;
}> = [
  { id: 'watchtower', label: 'Watchtower', hint: '4-bay ridge lookout tower' },
  { id: 'cabin', label: 'Cabin', hint: 'Warm glowing forest cabin' },
  { id: 'hiker', label: 'Hiker', hint: 'Lone ridge silhouette' },
  { id: 'campfire', label: 'Campfire', hint: 'Cinematic foreground camp & tent' },
  { id: 'observatory', label: 'Observatory', hint: 'Cinematic alpine dome & sky beam' },
];

function ToggleRow({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onToggle(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-lg px-1 py-2 text-left transition hover:bg-white/[0.04]"
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-zinc-100">{label}</div>
        {description && <div className="mt-0.5 text-xs text-zinc-400">{description}</div>}
      </div>
      <span
        className={`relative inline-flex h-[22px] w-10 shrink-0 items-center rounded-full border transition-colors ${
          checked ? 'border-sky-400/70 bg-[#00a2ff]' : 'border-white/25 bg-transparent'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full shadow-sm transition-transform ${
            checked ? 'translate-x-[19px] bg-white' : 'translate-x-[2px] bg-zinc-400'
          }`}
        />
      </span>
    </button>
  );
}

export function StudioSidebar({
  config,
  onChange,
  onRandomize,
  onDownloadPng,
  onDownloadSvg,
  onOpenWindowsHelper,
  isExporting,
  liveWeather,
  weatherLoading,
  weatherError,
  onSyncGpsWeather,
  onSearchCityWeather,
  isDesktop = false,
  isApplying = false,
  justApplied = false,
  onApplyDesktop,
  monitorLayout = null,
  monitorFitMode = 'fill',
  onChangeMonitorFitMode,
}: StudioSidebarProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('styles');
  const [cityInput, setCityInput] = useState('');
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const styleDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!styleMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (styleDropdownRef.current && !styleDropdownRef.current.contains(e.target as Node)) {
        setStyleMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStyleMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [styleMenuOpen]);

  const handleCitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityInput.trim()) return;
    void onSearchCityWeather(cityInput);
  };

  const handleSelectStyle = (styleId: WallpaperStyle) => {
    const def = WALLPAPER_STYLES.find((s) => s.id === styleId);
    onChange({
      style: styleId,
      ...(def ? { paletteId: def.recommendedPalette, liveTimeSync: false, hueShift: 0 } : {}),
    });
    setStyleMenuOpen(false);
  };

  const activeStyle = WALLPAPER_STYLES.find((s) => s.id === config.style);
  const ActiveStyleIcon = STYLE_ICONS[config.style] ?? Layers;
  const activeRecPal =
    activeStyle && activeStyle.recommendedPalette !== 'dynamic'
      ? CURATED_PALETTES[activeStyle.recommendedPalette]
      : null;

  const activeLandmarks: LandmarkType[] = Array.isArray(config.landmarks)
    ? config.landmarks.filter((lm) => lm !== 'none')
    : config.landmark && config.landmark !== 'none'
      ? [config.landmark]
      : [];

  const toggleLandmark = (lm: Exclude<LandmarkType, 'none'>) => {
    const exists = activeLandmarks.includes(lm);
    const nextLandmarks = exists
      ? activeLandmarks.filter((item) => item !== lm)
      : [...activeLandmarks, lm];
    onChange({
      landmarks: nextLandmarks,
      landmark: nextLandmarks[0] ?? 'none',
    });
  };

  const tabs: Array<{ id: StudioTab; label: string; Icon: typeof Sun }> = [
    { id: 'styles', label: 'Styles', Icon: Wand2 },
    { id: 'atmosphere', label: 'Sky', Icon: Sun },
    { id: 'palette', label: 'Colors', Icon: Palette },
    { id: 'export', label: 'Export', Icon: Download },
  ];

  return (
    <aside className="acrylic-panel fixed top-4 right-4 bottom-4 z-30 flex w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl sm:w-[390px] lg:w-[410px]">
      {/* Studio Tab Bar */}
      <div className="border-b border-white/[0.08] p-3">
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/30 p-1">
          {tabs.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center gap-1 rounded-lg py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-[#323236] text-white shadow-sm'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Control Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {activeTab === 'styles' && (
          <>
            {/* Sleek Wallpaper Style Dropdown */}
            <section className="space-y-2" ref={styleDropdownRef}>
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                  Wallpaper Style
                </span>
                <span className="text-[11px] font-medium text-zinc-500">
                  {WALLPAPER_STYLES.length} styles
                </span>
              </div>

              <div className="relative">
                <button
                  type="button"
                  aria-expanded={styleMenuOpen}
                  aria-haspopup="listbox"
                  onClick={() => setStyleMenuOpen((v) => !v)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                    styleMenuOpen
                      ? 'border-white/25 bg-[#2a2a2e]'
                      : 'border-white/10 bg-[#232326] hover:border-white/20 hover:bg-[#2a2a2e]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-zinc-100">
                      <ActiveStyleIcon className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-white">
                          {activeStyle?.name ?? config.style}
                        </span>
                        {activeRecPal && (
                          <span
                            className="h-2 w-6 shrink-0 rounded-full ring-1 ring-white/15"
                            style={{
                              background: `linear-gradient(90deg, ${activeRecPal.skyTop}, ${activeRecPal.skyHorizon}, ${activeRecPal.ridges[2]})`,
                            }}
                          />
                        )}
                      </div>
                      {activeStyle && (
                        <p className="mt-0.5 truncate text-xs text-zinc-400">
                          {activeStyle.tagline}
                        </p>
                      )}
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
                      styleMenuOpen ? 'rotate-180 text-white' : ''
                    }`}
                    strokeWidth={1.75}
                  />
                </button>

                {styleMenuOpen && (
                  <div
                    role="listbox"
                    className="absolute right-0 left-0 z-40 mt-1.5 max-h-[340px] space-y-0.5 overflow-y-auto rounded-xl border border-white/12 bg-[#1c1c20] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
                  >
                    {WALLPAPER_STYLES.map((st) => {
                      const selected = config.style === st.id;
                      const StyleIcon = STYLE_ICONS[st.id] ?? Layers;
                      const recPal =
                        st.recommendedPalette !== 'dynamic'
                          ? CURATED_PALETTES[st.recommendedPalette]
                          : null;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => handleSelectStyle(st.id)}
                          className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                            selected
                              ? 'bg-[#323236] text-white'
                              : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                                selected
                                  ? 'bg-white/12 text-white'
                                  : 'bg-white/[0.05] text-zinc-400'
                              }`}
                            >
                              <StyleIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-xs font-semibold">{st.name}</span>
                                {recPal && (
                                  <span
                                    className="h-1.5 w-5 shrink-0 rounded-full ring-1 ring-white/15"
                                    style={{
                                      background: `linear-gradient(90deg, ${recPal.skyTop}, ${recPal.skyHorizon}, ${recPal.ridges[2]})`,
                                    }}
                                  />
                                )}
                              </div>
                              <p className="truncate text-[11px] text-zinc-400">{st.tagline}</p>
                            </div>
                          </div>
                          {selected && (
                            <Check className="h-4 w-4 shrink-0 text-sky-400" strokeWidth={2} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* World Seed */}
            <section className="acrylic-surface space-y-2.5 rounded-2xl p-4">
              <label className="block text-sm font-semibold text-zinc-100">World Seed</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={config.seed}
                  onChange={(e) => onChange({ seed: e.target.value })}
                  className="min-w-0 flex-1 rounded-xl border border-white/12 bg-black/35 px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-sky-400 focus:outline-none"
                />
                <button
                  onClick={onRandomize}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
                  title="Randomize seed (Space)"
                >
                  <Shuffle className="h-4 w-4" />
                  Roll
                </button>
              </div>
            </section>

            {/* Style-Specific Settings */}
            <section className="acrylic-surface space-y-4 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-base font-semibold text-white">
                  <Sliders className="h-4 w-4 text-sky-400" />
                  Style Settings
                </div>
                {activeStyle && (
                  <span className="truncate rounded-lg bg-white/8 px-2 py-0.5 text-xs font-medium text-amber-200/90">
                    {activeStyle.name}
                  </span>
                )}
              </div>

              {config.style === 'wilderness' && (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-zinc-300">
                        Landmarks (Combine any)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            activeLandmarks.length > 0
                              ? 'bg-white/10 text-zinc-200'
                              : 'bg-white/[0.05] text-zinc-500'
                          }`}
                        >
                          {activeLandmarks.length > 0 ? `${activeLandmarks.length} active` : 'None'}
                        </span>
                        {activeLandmarks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onChange({ landmarks: [], landmark: 'none' })}
                            className="rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[11px] font-medium text-zinc-400 transition hover:bg-white/15 hover:text-white"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {WILDERNESS_LANDMARKS.map(({ id, label, hint }) => {
                        const selected = activeLandmarks.includes(id);
                        return (
                          <button
                            key={id}
                            type="button"
                            aria-pressed={selected}
                            title={hint}
                            onClick={() => toggleLandmark(id)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                              selected
                                ? 'border-white/35 bg-[#323236] text-white'
                                : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                            }`}
                          >
                            {selected && (
                              <Check className="h-3 w-3 text-sky-400" strokeWidth={2.25} />
                            )}
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Mountain Ridges</span>
                      <span className="font-mono text-zinc-200">{config.ridgeCount}</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={6}
                      step={1}
                      value={config.ridgeCount}
                      onChange={(e) => onChange({ ridgeCount: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Pine Forest Density</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.treeDensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={config.treeDensity}
                      onChange={(e) => onChange({ treeDensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Valley Mist</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.mistIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={config.mistIntensity}
                      onChange={(e) => onChange({ mistIntensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Fine Film Grain</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.grainIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={config.grainIntensity}
                      onChange={(e) => onChange({ grainIntensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-3">
                    {(
                      [
                        ['showPowerLines', 'Power Lines & Poles'],
                        ['showRiver', 'Winding Valley River'],
                        ['showBirds', 'Soaring Bird Flock'],
                        ['showClouds', 'Stylized Clouds'],
                        ['showStars', 'Night Starfield'],
                      ] as const
                    ).map(([key, label]) => (
                      <ToggleRow
                        key={key}
                        label={label}
                        checked={config[key]}
                        onToggle={(next) => onChange({ [key]: next })}
                      />
                    ))}
                  </div>
                </>
              )}

              {config.style === 'horizon-lake' && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Hill Layers</span>
                      <span className="font-mono text-zinc-200">{config.ridgeCount}</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={6}
                      step={1}
                      value={config.ridgeCount}
                      onChange={(e) => onChange({ ridgeCount: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Water Glow & Mist</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.mistIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={config.mistIntensity}
                      onChange={(e) => onChange({ mistIntensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Fine Film Grain</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.grainIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={config.grainIntensity}
                      onChange={(e) => onChange({ grainIntensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-3">
                    {(
                      [
                        ['showBoat', 'Solitary Rowboat'],
                        ['showClouds', 'Soft Horizon Clouds'],
                        ['showBirds', 'Distant Birds'],
                        ['showStars', 'Night Starfield'],
                      ] as const
                    ).map(([key, label]) => (
                      <ToggleRow
                        key={key}
                        label={label}
                        checked={config[key]}
                        onToggle={(next) => onChange({ [key]: next })}
                      />
                    ))}
                  </div>
                </>
              )}

              {config.style === 'torii-sanctuary' && (
                <>
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-zinc-300">Sanctuary Landmark</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'valley-torii', label: 'Valley Torii' },
                          { id: 'summit-torii', label: 'Summit Torii' },
                          { id: 'arch-bridge', label: 'Bridge & Pagoda' },
                        ] as Array<{ id: SanctuaryLandmark; label: string }>
                      ).map(({ id, label }) => (
                        <button
                          key={id}
                          onClick={() => onChange({ sanctuaryLandmark: id })}
                          className={`rounded-xl border px-2 py-2 text-xs font-semibold leading-tight transition ${
                            config.sanctuaryLandmark === id
                              ? 'border-white/35 bg-[#323236] text-white'
                              : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Mountain Layers</span>
                      <span className="font-mono text-zinc-200">{config.ridgeCount}</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={6}
                      step={1}
                      value={config.ridgeCount}
                      onChange={(e) => onChange({ ridgeCount: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Forest Density</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.treeDensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={config.treeDensity}
                      onChange={(e) => onChange({ treeDensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Valley Mist</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.mistIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={config.mistIntensity}
                      onChange={(e) => onChange({ mistIntensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-3">
                    {(
                      [
                        ['showBirds', 'Soaring Bird Flock'],
                        ['showClouds', 'Stylized Clouds'],
                        ['showStars', 'Night Starfield'],
                      ] as const
                    ).map(([key, label]) => (
                      <ToggleRow
                        key={key}
                        label={label}
                        checked={config[key]}
                        onToggle={(next) => onChange({ [key]: next })}
                      />
                    ))}
                  </div>
                </>
              )}

              {config.style === 'midnight-city' && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Skyline Layers</span>
                      <span className="font-mono text-zinc-200">{config.ridgeCount}</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={6}
                      step={1}
                      value={config.ridgeCount}
                      onChange={(e) => onChange({ ridgeCount: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Building Density</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.treeDensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={config.treeDensity}
                      onChange={(e) => onChange({ treeDensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Urban Haze</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.mistIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={config.mistIntensity}
                      onChange={(e) => onChange({ mistIntensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-3">
                    {(
                      [
                        ['showCityLights', 'Glowing City Windows'],
                        ['showBirds', 'Night Birds'],
                        ['showClouds', 'Drifting Clouds'],
                        ['showStars', 'Night Starfield'],
                      ] as const
                    ).map(([key, label]) => (
                      <ToggleRow
                        key={key}
                        label={label}
                        checked={config[key]}
                        onToggle={(next) => onChange({ [key]: next })}
                      />
                    ))}
                  </div>
                </>
              )}

              {config.style === 'windmill-meadow' && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Rolling Hills</span>
                      <span className="font-mono text-zinc-200">{config.ridgeCount}</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={6}
                      step={1}
                      value={config.ridgeCount}
                      onChange={(e) => onChange({ ridgeCount: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Meadow Mist</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.mistIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={config.mistIntensity}
                      onChange={(e) => onChange({ mistIntensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-3">
                    {(
                      [
                        ['showShootingStar', 'Shooting Star'],
                        ['showClouds', 'Soft Clouds'],
                        ['showStars', 'Night Starfield'],
                      ] as const
                    ).map(([key, label]) => (
                      <ToggleRow
                        key={key}
                        label={label}
                        checked={config[key]}
                        onToggle={(next) => onChange({ [key]: next })}
                      />
                    ))}
                  </div>
                </>
              )}

              {config.style === 'pixel-lighthouse' && (
                <>
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-zinc-300">Pixel Size</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'fine', label: 'Fine' },
                          { id: 'medium', label: 'Medium' },
                          { id: 'chunky', label: 'Chunky' },
                        ] as Array<{ id: PixelScale; label: string }>
                      ).map(({ id, label }) => (
                        <button
                          key={id}
                          onClick={() => onChange({ pixelScale: id })}
                          className={`rounded-xl border py-2 text-xs font-semibold transition ${
                            config.pixelScale === id
                              ? 'border-white/35 bg-[#323236] text-white'
                              : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-3">
                    {(
                      [
                        ['showBirds', 'Seabirds'],
                        ['showClouds', 'Pixel Clouds'],
                        ['showStars', 'Pixel Stars'],
                      ] as const
                    ).map(([key, label]) => (
                      <ToggleRow
                        key={key}
                        label={label}
                        checked={config[key]}
                        onToggle={(next) => onChange({ [key]: next })}
                      />
                    ))}
                  </div>
                </>
              )}

              {config.style === 'abstract-waves' && (
                <>
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-zinc-300">Abstract Mode</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'silk-ribbons', label: 'Silk Ribbons' },
                          { id: 'fluted-glass', label: 'Fluted Glass' },
                          { id: 'eclipse-orb', label: 'Eclipse Orb' },
                        ] as Array<{ id: AbstractMode; label: string }>
                      ).map(({ id, label }) => (
                        <button
                          key={id}
                          onClick={() => onChange({ abstractMode: id })}
                          className={`rounded-xl border px-2 py-2 text-xs font-semibold leading-tight transition ${
                            config.abstractMode === id
                              ? 'border-white/35 bg-[#323236] text-white'
                              : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Layer / Rib Count</span>
                      <span className="font-mono text-zinc-200">{config.ridgeCount}</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={6}
                      step={1}
                      value={config.ridgeCount}
                      onChange={(e) => onChange({ ridgeCount: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Fine Film Grain</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.grainIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={config.grainIntensity}
                      onChange={(e) => onChange({ grainIntensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-3">
                    <ToggleRow
                      label="Halftone Dot-Matrix Overlay"
                      checked={config.showHalftone}
                      onToggle={(next) => onChange({ showHalftone: next })}
                    />
                  </div>
                </>
              )}

              {config.style === 'ascii-art' && (
                <>
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-zinc-300">Character Density</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'compact', label: 'Compact' },
                          { id: 'balanced', label: 'Balanced' },
                          { id: 'detailed', label: 'Detailed' },
                        ] as Array<{ id: AsciiDensity; label: string }>
                      ).map(({ id, label }) => (
                        <button
                          key={id}
                          onClick={() => onChange({ asciiDensity: id })}
                          className={`rounded-xl border py-2 text-xs font-semibold transition ${
                            config.asciiDensity === id
                              ? 'border-white/35 bg-[#323236] text-white'
                              : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-sm font-medium text-zinc-300">Character Set</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'classic', label: 'Classic' },
                          { id: 'blocks', label: 'Blocks' },
                          { id: 'matrix', label: 'Matrix' },
                        ] as Array<{ id: AsciiCharset; label: string }>
                      ).map(({ id, label }) => (
                        <button
                          key={id}
                          onClick={() => onChange({ asciiCharset: id })}
                          className={`rounded-xl border py-2 text-xs font-semibold transition ${
                            config.asciiCharset === id
                              ? 'border-white/35 bg-[#323236] text-white'
                              : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-300">Terrain Layers</span>
                      <span className="font-mono text-zinc-200">{config.ridgeCount}</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={6}
                      step={1}
                      value={config.ridgeCount}
                      onChange={(e) => onChange({ ridgeCount: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-3">
                    {(
                      [
                        ['showScanlines', 'CRT Scanlines'],
                        ['showClouds', 'ASCII Clouds'],
                        ['showStars', 'ASCII Stars'],
                      ] as const
                    ).map(([key, label]) => (
                      <ToggleRow
                        key={key}
                        label={label}
                        checked={config[key]}
                        onToggle={(next) => onChange({ [key]: next })}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
          </>
        )}

        {activeTab === 'atmosphere' && (
          <>
            {/* Unified Live Time & Weather Sync */}
            <section
              className={`acrylic-surface space-y-4 rounded-2xl p-4 ${
                config.liveTimeSync || liveWeather ? 'border-emerald-400/35' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-base font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                  Live Time & Weather Sync
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    config.liveTimeSync || liveWeather
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30'
                      : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      config.liveTimeSync || liveWeather ? 'bg-emerald-400' : 'bg-zinc-400'
                    }`}
                  />
                  {config.liveTimeSync && liveWeather
                    ? 'Clock + Weather'
                    : config.liveTimeSync
                      ? 'Live Clock'
                      : liveWeather
                        ? 'Live Weather'
                        : 'Manual'}
                </span>
              </div>

              <ToggleRow
                label="Live Local Clock"
                description="Sun, moon, stars & lighting follow your system clock while keeping your palette"
                checked={config.liveTimeSync}
                onToggle={(next) =>
                  onChange({
                    liveTimeSync: next,
                  })
                }
              />

              <div className="space-y-3 border-t border-white/10 pt-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-zinc-100">Live Local Weather</span>
                  {liveWeather ? (
                    <span className="truncate rounded-lg bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
                      {liveWeather.locationName} · {liveWeather.temperatureC}°C
                    </span>
                  ) : (
                    <span className="text-xs text-zinc-400">Open-Meteo · No API key</span>
                  )}
                </div>

                <form onSubmit={handleCitySubmit} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      value={cityInput}
                      onChange={(e) => setCityInput(e.target.value)}
                      placeholder="City (e.g. Zurich, Seattle, Tokyo)..."
                      className="w-full rounded-xl border border-white/12 bg-black/35 py-2.5 pr-3 pl-9 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={weatherLoading}
                    className="rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-50"
                  >
                    {weatherLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sync'}
                  </button>
                </form>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void onSyncGpsWeather()}
                    disabled={weatherLoading}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/12 bg-black/25 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-white/30 hover:text-white disabled:opacity-50"
                  >
                    {weatherLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <MapPin className="h-4 w-4 text-sky-400" />
                    )}
                    Use GPS Location
                  </button>
                  {isDesktop && (
                    <button
                      type="button"
                      onClick={onOpenWindowsHelper}
                      className="shrink-0 rounded-xl border border-white/12 bg-black/25 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-white/30 hover:text-white"
                      title="Configure automatic background wallpaper refresh"
                    >
                      Auto-Refresh
                    </button>
                  )}
                </div>

                {weatherError && <p className="text-xs text-rose-300">{weatherError}</p>}
              </div>
            </section>

            {/* Manual Time of Day */}
            <section className="acrylic-surface space-y-4 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-base font-semibold text-white">
                  <Clock className="h-4 w-4 text-sky-400" />
                  Time of Day
                </div>
                <span className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-xs text-zinc-200">
                  {formatTimeOfDay(config.timeOfDay)} · {getTimePhaseLabel(config.timeOfDay)}
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={24}
                step={0.05}
                value={config.timeOfDay}
                onChange={(e) =>
                  onChange({
                    timeOfDay: Number(e.target.value),
                    liveTimeSync: false,
                  })
                }
                className="w-full"
              />

              <div className="grid grid-cols-4 gap-2">
                {TIME_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() =>
                      onChange({
                        timeOfDay: preset.hour,
                        liveTimeSync: false,
                      })
                    }
                    className="rounded-xl border border-white/10 bg-black/25 py-2 text-xs font-semibold text-zinc-200 transition hover:border-white/30 hover:bg-white/[0.08] hover:text-white"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Manual Weather Override */}
            <section className="acrylic-surface space-y-4 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-base font-semibold text-white">
                  <Cloud className="h-4 w-4 text-sky-400" />
                  Weather Override
                </div>
                <span className="text-xs font-medium text-zinc-400 capitalize">
                  {config.weather}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {WEATHER_OPTIONS.map(({ id, label, Icon }) => {
                  const selected = config.weather === id;
                  return (
                    <button
                      key={id}
                      onClick={() => onChange({ weather: id })}
                      className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium transition ${
                        selected
                          ? 'border-white/35 bg-[#323236] text-white'
                          : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {activeTab === 'palette' && (
          <>
            {/* Sleek Dynamic Time-of-Day Toggle */}
            <section className="acrylic-surface rounded-xl px-3.5 py-2">
              <ToggleRow
                label="Dynamic Time-of-Day"
                description="Automatically adapt sky & terrain colors to the clock"
                checked={config.paletteId === 'dynamic'}
                onToggle={(next) =>
                  onChange({
                    paletteId: next
                      ? 'dynamic'
                      : activeStyle?.recommendedPalette &&
                          activeStyle.recommendedPalette !== 'dynamic'
                        ? activeStyle.recommendedPalette
                        : 'glacier-watch',
                  })
                }
              />
            </section>

            {/* Compact 3-Column Visual Color Swatch Grid */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                  Color Themes
                </span>
                <span className="text-[11px] font-medium text-zinc-400">
                  {config.paletteId === 'dynamic'
                    ? 'Live Clock'
                    : CURATED_PALETTES[config.paletteId]?.name}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {Object.values(CURATED_PALETTES).map((pal) => {
                  const selected = config.paletteId === pal.id;
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() => onChange({ paletteId: pal.id as PaletteId })}
                      title={pal.description}
                      className={`group flex flex-col overflow-hidden rounded-xl border p-1.5 text-left transition ${
                        selected
                          ? 'border-white/70 bg-[#2e2e33] shadow-sm'
                          : 'border-white/[0.08] bg-[#202024] hover:border-white/25 hover:bg-[#28282d]'
                      }`}
                    >
                      <div
                        className="h-7 w-full rounded-lg ring-1 ring-inset ring-white/10"
                        style={{
                          background: `linear-gradient(115deg, ${pal.skyTop} 0%, ${pal.skyMid} 35%, ${pal.skyHorizon} 65%, ${pal.ridges[2]} 100%)`,
                        }}
                      />
                      <span
                        className={`mt-1.5 truncate px-0.5 text-[11px] font-medium ${
                          selected ? 'text-white' : 'text-zinc-300 group-hover:text-white'
                        }`}
                      >
                        {pal.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Sleek Rainbow Spectrum Hue Bar */}
            <section className="acrylic-surface space-y-3 rounded-xl p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                  Hue Spectrum
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-medium text-zinc-200">
                    {config.hueShift > 0 ? `+${config.hueShift}°` : `${config.hueShift}°`}
                  </span>
                  {config.hueShift !== 0 && (
                    <button
                      type="button"
                      onClick={() => onChange({ hueShift: 0 })}
                      className="inline-flex items-center gap-1 rounded-md bg-white/[0.08] px-1.5 py-0.5 text-[11px] font-medium text-zinc-300 transition hover:bg-white/15 hover:text-white"
                      title="Reset hue shift"
                    >
                      <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={config.hueShift}
                onChange={(e) => onChange({ hueShift: Number(e.target.value) })}
                className="hue-spectrum-slider w-full"
              />

              <div className="grid grid-cols-4 gap-1.5">
                {HUE_PRESETS.map((deg) => {
                  const active = config.hueShift === deg;
                  return (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => onChange({ hueShift: deg })}
                      className={`rounded-lg border py-1 text-[11px] font-medium transition ${
                        active
                          ? 'border-white/40 bg-[#323236] text-white'
                          : 'border-white/[0.07] bg-black/25 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      {deg === 0 ? 'Natural' : deg > 0 ? `+${deg}°` : `${deg}°`}
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {activeTab === 'export' && (
          <>
            {isDesktop && monitorLayout && monitorLayout.monitors.length > 1 && (
              <section className="acrylic-surface space-y-2.5 rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Monitor className="h-4 w-4 text-sky-400" />
                    Multi-Monitor Mode
                  </div>
                  <span className="font-mono text-[11px] font-medium text-zinc-300">
                    {monitorLayout.monitors.length} Monitors · {monitorLayout.totalWidth}×
                    {monitorLayout.totalHeight} Span
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'fill', label: 'Fill Each' },
                      { id: 'span', label: 'Span All' },
                    ] as Array<{ id: MonitorFitMode; label: string }>
                  ).map(({ id, label }) => {
                    const active = monitorFitMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChangeMonitorFitMode?.(id)}
                        className={`rounded-xl border py-2 text-xs font-semibold transition ${
                          active
                            ? 'border-white/35 bg-[#323236] text-white'
                            : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="acrylic-surface space-y-3 rounded-2xl p-4">
              <div className="text-base font-semibold text-white">Display Resolution</div>
              <div className="space-y-2">
                {RESOLUTION_PRESETS.map((res) => {
                  const active = config.resolutionId === res.id;
                  return (
                    <button
                      key={res.id}
                      onClick={() => onChange({ resolutionId: res.id })}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition ${
                        active
                          ? 'border-white/35 bg-[#323236] text-white'
                          : 'border-white/10 bg-black/25 text-zinc-200 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <span className="font-medium">{res.label}</span>
                      <span className="font-mono text-xs text-zinc-300/85">
                        {res.width}×{res.height} ({res.aspect})
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2.5">
              <button
                onClick={() => void onDownloadPng()}
                disabled={isExporting}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-100 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-60"
              >
                {isExporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImageIcon className="h-4 w-4" />
                )}
                {isExporting ? 'Rendering High-Res PNG...' : 'Download PNG Wallpaper'}
              </button>

              <button
                onClick={onDownloadSvg}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 py-3 text-sm font-medium text-white transition hover:bg-white/16"
              >
                <Download className="h-4 w-4" />
                Download Vector SVG (Infinite Res)
              </button>

              <button
                onClick={onOpenWindowsHelper}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-sky-400/35 bg-sky-500/10 py-3 text-sm font-medium text-sky-300 transition hover:bg-sky-500/18"
              >
                <Monitor className="h-4 w-4" />
                {isDesktop ? 'Desktop & System Tray Settings' : 'Download Windows App & Auto-Sync'}
              </button>
            </section>
          </>
        )}
      </div>

      {/* Persistent Footer Quick-Export */}
      <div className="border-t border-white/12 bg-black/20 p-4">
        <div className="flex gap-2.5">
          <button
            onClick={onRandomize}
            className="flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition hover:border-white/30 hover:bg-white/14"
            title="Randomize seed (Space)"
          >
            <Shuffle className="h-4 w-4" />
            New
          </button>
          {isDesktop && onApplyDesktop ? (
            <button
              onClick={() => void onApplyDesktop()}
              disabled={isApplying}
              className={`flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                justApplied
                  ? 'bg-[#00a2ff] text-zinc-950 hover:bg-sky-400'
                  : 'bg-zinc-100 text-zinc-950 hover:bg-white'
              }`}
            >
              {isApplying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : justApplied ? (
                <Check className="h-4 w-4" />
              ) : (
                <MonitorCheck className="h-4 w-4" />
              )}
              {isApplying ? 'Applying...' : justApplied ? 'Applied!' : 'Apply to Desktop'}
            </button>
          ) : (
            <button
              onClick={() => void onDownloadPng()}
              disabled={isExporting}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-60"
            >
              {isExporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Export PNG
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

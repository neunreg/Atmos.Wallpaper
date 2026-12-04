import { useState } from 'react';
import {
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Download,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Monitor,
  Palette,
  Search,
  Shuffle,
  Sliders,
  Sparkles,
  Sun,
  Wand2,
} from 'lucide-react';
import {
  CURATED_PALETTES,
  formatTimeOfDay,
  getTimePhaseLabel,
} from '../engine/palettes';
import type {
  LandmarkType,
  LiveWeatherData,
  PaletteId,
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
}: StudioSidebarProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('styles');
  const [cityInput, setCityInput] = useState('');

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
  };

  const tabs: Array<{ id: StudioTab; label: string; Icon: typeof Sun }> = [
    { id: 'styles', label: 'Styles', Icon: Wand2 },
    { id: 'atmosphere', label: 'Sky', Icon: Sun },
    { id: 'palette', label: 'Colors', Icon: Palette },
    { id: 'export', label: 'Export', Icon: Download },
  ];

  const isLandscapeStyle = config.style === 'wilderness' || config.style === 'horizon-lake';

  return (
    <aside className="flex h-full w-full flex-col border-l border-white/10 bg-zinc-950/92 backdrop-blur-xl md:w-[356px] md:shrink-0">
      {/* Studio Tab Bar */}
      <div className="grid grid-cols-4 gap-1 border-b border-white/10 p-2">
        {tabs.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition ${
                active
                  ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Control Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {activeTab === 'styles' && (
          <>
            {/* Wallpaper Style Picker */}
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                <Layers className="h-3.5 w-3.5 text-amber-400" />
                Wallpaper Style
              </div>
              <div className="space-y-1.5">
                {WALLPAPER_STYLES.map((st) => {
                  const selected = config.style === st.id;
                  const recPal =
                    st.recommendedPalette !== 'dynamic'
                      ? CURATED_PALETTES[st.recommendedPalette]
                      : null;
                  return (
                    <button
                      key={st.id}
                      onClick={() => handleSelectStyle(st.id)}
                      className={`w-full rounded-xl border p-2.5 text-left transition ${
                        selected
                          ? 'border-amber-500/60 bg-amber-500/12'
                          : 'border-white/10 bg-zinc-900/60 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-100">{st.name}</span>
                        {recPal && (
                          <div className="flex overflow-hidden rounded ring-1 ring-white/15">
                            {[recPal.skyTop, recPal.skyHorizon, recPal.celestial, recPal.ridges[2]].map(
                              (hex, idx) => (
                                <span
                                  key={idx}
                                  className="h-3 w-3"
                                  style={{ backgroundColor: hex }}
                                />
                              ),
                            )}
                          </div>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-400">{st.tagline}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Seed */}
            <section className="space-y-2 rounded-xl border border-white/10 bg-zinc-900/60 p-3.5">
              <label className="text-xs font-semibold text-zinc-200">World Seed</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={config.seed}
                  onChange={(e) => onChange({ seed: e.target.value })}
                  className="flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 font-mono text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                />
                <button
                  onClick={onRandomize}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
                  title="Randomize seed (Space)"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Roll
                </button>
              </div>
            </section>

            {/* Style-Specific Settings */}
            <section className="space-y-3.5 rounded-xl border border-white/10 bg-zinc-900/60 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                <Sliders className="h-3.5 w-3.5 text-amber-400" />
                Style Settings
              </div>

              {config.style === 'wilderness' && (
                <>
                  <div className="space-y-1.5">
                    <div className="text-xs text-zinc-400">Landmark</div>
                    <div className="grid grid-cols-4 gap-1">
                      {(['watchtower', 'cabin', 'hiker', 'none'] as LandmarkType[]).map((lm) => (
                        <button
                          key={lm}
                          onClick={() => onChange({ landmark: lm })}
                          className={`rounded-lg border py-1.5 text-[11px] font-medium capitalize transition ${
                            config.landmark === lm
                              ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                              : 'border-white/8 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {lm}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">Mountain Ridges</span>
                      <span className="font-mono text-zinc-200">{config.ridgeCount}</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={6}
                      step={1}
                      value={config.ridgeCount}
                      onChange={(e) => onChange({ ridgeCount: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">Pine Forest Density</span>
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
                      className="w-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">Valley Mist</span>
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
                      className="w-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-2 border-t border-white/8 pt-2.5">
                    {(
                      [
                        ['showPowerLines', 'Utility Poles & Power Lines'],
                        ['showRiver', 'Winding Valley River'],
                        ['showBirds', 'Soaring Bird Flock'],
                        ['showClouds', 'Stylized Clouds'],
                        ['showStars', 'Night Starfield'],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center justify-between text-xs text-zinc-300"
                      >
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={config[key]}
                          onChange={(e) => onChange({ [key]: e.target.checked })}
                          className="h-4 w-4 accent-amber-500"
                        />
                      </label>
                    ))}
                  </div>
                </>
              )}

              {config.style === 'horizon-lake' && (
                <>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">Rolling Hill Layers</span>
                      <span className="font-mono text-zinc-200">{config.ridgeCount}</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={6}
                      step={1}
                      value={config.ridgeCount}
                      onChange={(e) => onChange({ ridgeCount: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">Water Glow & Mist</span>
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
                      className="w-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-2 border-t border-white/8 pt-2.5">
                    {(
                      [
                        ['showBoat', 'Solitary Rowboat & Reflection'],
                        ['showClouds', 'Soft Horizon Clouds'],
                        ['showBirds', 'Distant Birds'],
                        ['showStars', 'Night Starfield'],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center justify-between text-xs text-zinc-300"
                      >
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={config[key]}
                          onChange={(e) => onChange({ [key]: e.target.checked })}
                          className="h-4 w-4 accent-amber-500"
                        />
                      </label>
                    ))}
                  </div>
                </>
              )}

              {(config.style === 'silk-waves' || config.style === 'liquid-obsidian') && (
                <>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">
                        {config.style === 'silk-waves' ? 'Silk Wave Folds' : 'Organic Forms'}
                      </span>
                      <span className="font-mono text-zinc-200">
                        {config.style === 'silk-waves'
                          ? config.ridgeCount
                          : Math.max(2, Math.min(4, config.ridgeCount - 2))}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={6}
                      step={1}
                      value={config.ridgeCount}
                      onChange={(e) => onChange({ ridgeCount: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">
                        {config.style === 'silk-waves' ? 'Satin Glow Softness' : 'Rim Light Softness'}
                      </span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.softness * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.02}
                      value={config.softness}
                      onChange={(e) => onChange({ softness: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                    />
                  </div>
                </>
              )}

              {config.style === 'fluted-glass' && (
                <>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">Vertical Glass Ribs</span>
                      <span className="font-mono text-zinc-200">{config.fluteCount}</span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={32}
                      step={1}
                      value={config.fluteCount}
                      onChange={(e) => onChange({ fluteCount: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">Glass Frost Diffusion</span>
                      <span className="font-mono text-zinc-200">
                        {Math.round(config.softness * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.02}
                      value={config.softness}
                      onChange={(e) => onChange({ softness: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                    />
                  </div>
                </>
              )}

              {/* Universal Poster Film Grain */}
              <div className="space-y-1 border-t border-white/8 pt-2.5">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400">Fine Film Grain</span>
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
                  className="w-full cursor-pointer"
                />
              </div>
            </section>
          </>
        )}

        {activeTab === 'atmosphere' && (
          <>
            {!isLandscapeStyle && (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-3.5 py-2.5 text-[11px] text-amber-200/90">
                Time-of-day lighting also tints <strong>Dynamic</strong> abstract themes! Switch to{' '}
                <strong>Firewatch Lookout</strong> or <strong>Horizon Lake</strong> for full sky &
                weather effects.
              </div>
            )}

            {/* Time of Day Section */}
            <section className="space-y-3 rounded-xl border border-white/10 bg-zinc-900/60 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                  <Clock className="h-3.5 w-3.5 text-amber-400" />
                  Time of Day
                </div>
                <span className="rounded-md bg-white/8 px-2 py-0.5 font-mono text-[11px] text-amber-300">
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
                    paletteId: 'dynamic',
                  })
                }
                className="w-full cursor-pointer"
              />

              <div className="grid grid-cols-4 gap-1.5">
                {TIME_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() =>
                      onChange({
                        timeOfDay: preset.hour,
                        liveTimeSync: false,
                        paletteId: 'dynamic',
                      })
                    }
                    className="rounded-lg border border-white/8 bg-zinc-950/60 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:border-amber-500/40 hover:text-amber-200"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/8 bg-zinc-950/50 px-3 py-2">
                <div>
                  <div className="text-xs font-medium text-zinc-200">Sync to Live Clock</div>
                  <div className="text-[11px] text-zinc-500">
                    Lighting shifts smoothly throughout your day
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.liveTimeSync}
                  onChange={(e) =>
                    onChange({
                      liveTimeSync: e.target.checked,
                      ...(e.target.checked ? { paletteId: 'dynamic' } : {}),
                    })
                  }
                  className="h-4 w-4 accent-amber-500"
                />
              </label>
            </section>

            {/* Weather Section */}
            <section className="space-y-3 rounded-xl border border-white/10 bg-zinc-900/60 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                  <Cloud className="h-3.5 w-3.5 text-amber-400" />
                  Weather & Mood
                </div>
                {liveWeather && (
                  <span className="text-[11px] text-emerald-400">
                    {liveWeather.locationName} · {liveWeather.temperatureC}°C
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {WEATHER_OPTIONS.map(({ id, label, Icon }) => {
                  const selected = config.weather === id;
                  return (
                    <button
                      key={id}
                      onClick={() => onChange({ weather: id })}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium transition ${
                        selected
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                          : 'border-white/8 bg-zinc-950/60 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Live Weather Sync */}
              <div className="space-y-2 border-t border-white/8 pt-3">
                <div className="text-[11px] font-medium text-zinc-400">
                  Live Local Weather (Open-Meteo, no API key)
                </div>

                <form onSubmit={handleCitySubmit} className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      value={cityInput}
                      onChange={(e) => setCityInput(e.target.value)}
                      placeholder="City (e.g. Seattle, Tokyo)..."
                      className="w-full rounded-lg border border-white/10 bg-zinc-950 py-1.5 pr-2.5 pl-8 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={weatherLoading}
                    className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-white/15 disabled:opacity-50"
                  >
                    Sync
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => void onSyncGpsWeather()}
                  disabled={weatherLoading}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-zinc-950/70 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-amber-500/40 hover:text-amber-200 disabled:opacity-50"
                >
                  {weatherLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  Use My Current Location
                </button>

                {weatherError && <p className="text-[11px] text-rose-400">{weatherError}</p>}
              </div>
            </section>
          </>
        )}

        {activeTab === 'palette' && (
          <>
            <section className="space-y-2">
              {/* Dynamic Time-of-Day Card */}
              <button
                onClick={() => onChange({ paletteId: 'dynamic' })}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  config.paletteId === 'dynamic'
                    ? 'border-amber-500/60 bg-amber-500/10'
                    : 'border-white/10 bg-zinc-900/60 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    Dynamic Time-of-Day
                  </span>
                  <span className="text-[10px] tracking-wider text-amber-300 uppercase">Live</span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">
                  Continuously adapts colors to your Time of Day scrubber or live clock.
                </p>
              </button>

              {/* Curated Palettes */}
              {Object.values(CURATED_PALETTES).map((pal) => {
                const selected = config.paletteId === pal.id;
                const swatches = [pal.skyTop, pal.skyMid, pal.skyHorizon, pal.ridges[1], pal.ridges[4]];
                return (
                  <button
                    key={pal.id}
                    onClick={() =>
                      onChange({ paletteId: pal.id as PaletteId, liveTimeSync: false })
                    }
                    className={`w-full rounded-xl border p-2.5 text-left transition ${
                      selected
                        ? 'border-amber-500/60 bg-amber-500/10'
                        : 'border-white/10 bg-zinc-900/60 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-100">{pal.name}</span>
                      <div className="flex overflow-hidden rounded-md ring-1 ring-white/15">
                        {swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="h-3.5 w-4"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400">{pal.description}</p>
                  </button>
                );
              })}
            </section>

            {/* Hue Shift Tweak */}
            <section className="space-y-2 rounded-xl border border-white/10 bg-zinc-900/60 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-200">Color Hue Shift</span>
                <span className="font-mono text-[11px] text-zinc-400">{config.hueShift}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={config.hueShift}
                onChange={(e) => onChange({ hueShift: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
              {config.hueShift !== 0 && (
                <button
                  onClick={() => onChange({ hueShift: 0 })}
                  className="text-[11px] text-amber-400 hover:underline"
                >
                  Reset hue shift
                </button>
              )}
            </section>
          </>
        )}

        {activeTab === 'export' && (
          <>
            <section className="space-y-2.5 rounded-xl border border-white/10 bg-zinc-900/60 p-3.5">
              <div className="text-xs font-semibold text-zinc-200">Display Resolution</div>
              <div className="space-y-1.5">
                {RESOLUTION_PRESETS.map((res) => {
                  const active = config.resolutionId === res.id;
                  return (
                    <button
                      key={res.id}
                      onClick={() => onChange({ resolutionId: res.id })}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs transition ${
                        active
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                          : 'border-white/8 bg-zinc-950/60 text-zinc-300 hover:border-white/20'
                      }`}
                    >
                      <span className="font-medium">{res.label}</span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {res.width}×{res.height} ({res.aspect})
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2">
              <button
                onClick={() => void onDownloadPng()}
                disabled={isExporting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-60"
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
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/8 py-2.5 text-xs font-medium text-zinc-100 transition hover:bg-white/14"
              >
                <Download className="h-4 w-4" />
                Download Vector SVG (Infinite Res)
              </button>

              <button
                onClick={onOpenWindowsHelper}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 py-2.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/20"
              >
                <Monitor className="h-4 w-4" />
                Windows Auto-Apply & Daily Rotation
              </button>
            </section>
          </>
        )}
      </div>

      {/* Persistent Footer Quick-Export */}
      <div className="border-t border-white/10 p-3">
        <div className="flex gap-2">
          <button
            onClick={onRandomize}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-white/25 hover:bg-zinc-800"
            title="Randomize seed (Space)"
          >
            <Shuffle className="h-3.5 w-3.5" />
            New
          </button>
          <button
            onClick={() => void onDownloadPng()}
            disabled={isExporting}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-60"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Export PNG
          </button>
        </div>
      </div>
    </aside>
  );
}

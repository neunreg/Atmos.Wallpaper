import { useState } from 'react';
import {
  Check,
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
  MonitorCheck,
  Palette,
  Search,
  Shuffle,
  Sliders,
  Sparkles,
  Sun,
  Wand2,
  X,
} from 'lucide-react';
import { CURATED_PALETTES, formatTimeOfDay, getTimePhaseLabel } from '../engine/palettes';
import type {
  AbstractMode,
  AsciiCharset,
  AsciiDensity,
  LandmarkType,
  LiveWeatherData,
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

function SliderRow({
  label,
  valueDisplay,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueDisplay: string | number;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#b5bac1]">{label}</span>
        <span className="rounded bg-[#2b2d31] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#f2f3f5]">
          {valueDisplay}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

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
      className="flex w-full items-center justify-between gap-2.5 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-[#313338]"
    >
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-[#f2f3f5]">{label}</div>
        {description && (
          <div className="mt-0.5 text-[11px] leading-snug text-[#949ba4]">{description}</div>
        )}
      </div>
      <span
        className={`relative inline-flex h-[24px] w-[40px] shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-[#23a55a]' : 'bg-[#80848e]'
        }`}
      >
        <span
          className={`inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
          }`}
        >
          {checked ? (
            <Check className="h-3 w-3 text-[#23a55a]" strokeWidth={3} />
          ) : (
            <X className="h-3 w-3 text-[#4e5058]" strokeWidth={3} />
          )}
        </span>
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

  const activeStyle = WALLPAPER_STYLES.find((s) => s.id === config.style);

  const tabs: Array<{ id: StudioTab; label: string; Icon: typeof Sun }> = [
    { id: 'styles', label: 'Scene', Icon: Wand2 },
    { id: 'atmosphere', label: 'Atmosphere', Icon: Sun },
    { id: 'palette', label: 'Palette', Icon: Palette },
    { id: 'export', label: 'Export', Icon: Download },
  ];

  const segmentedBtnClass = (active: boolean) =>
    `rounded-md border px-2 py-1.5 text-[11px] font-semibold leading-tight transition-colors ${
      active
        ? 'border-[#5865f2] bg-[#5865f2] text-white'
        : 'border-[#3f4147] bg-[#2b2d31] text-[#b5bac1] hover:bg-[#383a40] hover:text-[#f2f3f5]'
    }`;

  return (
    <aside className="flex h-full w-[308px] shrink-0 flex-col border-r border-[#1f2023] bg-[#2b2d31] text-[#f2f3f5]">
      {/* Top Segmented Tab Bar */}
      <div className="border-b border-[#1f2023] px-3 py-2.5">
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#1e1f22] p-1">
          {tabs.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5 text-[10.5px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#5865f2] text-white shadow-sm'
                    : 'text-[#b5bac1] hover:bg-[#313338] hover:text-[#f2f3f5]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-3 py-3.5">
        {activeTab === 'styles' && (
          <>
            {/* Wallpaper Style Picker */}
            <section className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#949ba4] uppercase">
                  <Layers className="h-3.5 w-3.5 text-[#949ba4]" />
                  Wallpaper Style
                </div>
                <span className="rounded bg-[#1e1f22] px-1.5 py-0.5 text-[10px] font-semibold text-[#949ba4]">
                  {WALLPAPER_STYLES.length} styles
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {WALLPAPER_STYLES.map((st) => {
                  const selected = config.style === st.id;
                  const recPal =
                    st.recommendedPalette !== 'dynamic'
                      ? CURATED_PALETTES[st.recommendedPalette]
                      : null;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectStyle(st.id)}
                      className={`flex flex-col justify-between rounded-lg border p-2 text-left transition-all ${
                        selected
                          ? 'border-[#5865f2] bg-[#313338] ring-1 ring-[#5865f2]'
                          : 'border-[#3f4147]/50 bg-[#1e1f22] hover:border-[#4e5058] hover:bg-[#313338]/70'
                      }`}
                    >
                      <div>
                        {recPal && (
                          <div className="mb-1.5 flex h-1.5 w-full overflow-hidden rounded-full ring-1 ring-black/30">
                            {[
                              recPal.skyTop,
                              recPal.skyHorizon,
                              recPal.celestial,
                              recPal.ridges[2],
                            ].map((hex, idx) => (
                              <span
                                key={idx}
                                className="h-full flex-1"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        )}
                        <div className="text-[12px] font-semibold leading-tight text-[#f2f3f5]">
                          {st.name}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-[#949ba4]">
                          {st.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* World Seed */}
            <section className="space-y-2 rounded-lg border border-[#3f4147]/60 bg-[#1e1f22] p-3">
              <label className="block text-[11px] font-bold tracking-wider text-[#949ba4] uppercase">
                World Seed
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={config.seed}
                  onChange={(e) => onChange({ seed: e.target.value })}
                  className="min-w-0 flex-1 rounded-md border border-[#3f4147] bg-[#2b2d31] px-2.5 py-1.5 font-mono text-xs text-[#f2f3f5] focus:border-[#5865f2] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onRandomize}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#5865f2] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#4752c4]"
                  title="Randomize seed (Space)"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Shuffle
                </button>
              </div>
            </section>

            {/* Style-Specific Settings */}
            <section className="space-y-3 rounded-lg border border-[#3f4147]/60 bg-[#1e1f22] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#949ba4] uppercase">
                  <Sliders className="h-3.5 w-3.5 text-[#949ba4]" />
                  Style Settings
                </div>
                {activeStyle && (
                  <span className="truncate rounded bg-[#2b2d31] px-2 py-0.5 text-[10.5px] font-semibold text-[#b5bac1]">
                    {activeStyle.name}
                  </span>
                )}
              </div>

              {config.style === 'wilderness' && (
                <>
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#b5bac1]">Landmark</div>
                    <div className="grid grid-cols-4 gap-1">
                      {(['watchtower', 'cabin', 'hiker', 'none'] as LandmarkType[]).map((lm) => (
                        <button
                          key={lm}
                          type="button"
                          onClick={() => onChange({ landmark: lm })}
                          className={`${segmentedBtnClass(config.landmark === lm)} px-1 capitalize`}
                        >
                          {lm}
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderRow
                    label="Mountain Ridges"
                    valueDisplay={config.ridgeCount}
                    min={4}
                    max={6}
                    step={1}
                    value={config.ridgeCount}
                    onChange={(next) => onChange({ ridgeCount: next })}
                  />

                  <SliderRow
                    label="Pine Forest Density"
                    valueDisplay={`${Math.round(config.treeDensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.02}
                    value={config.treeDensity}
                    onChange={(next) => onChange({ treeDensity: next })}
                  />

                  <SliderRow
                    label="Valley Mist"
                    valueDisplay={`${Math.round(config.mistIntensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.02}
                    value={config.mistIntensity}
                    onChange={(next) => onChange({ mistIntensity: next })}
                  />

                  <SliderRow
                    label="Fine Film Grain"
                    valueDisplay={`${Math.round(config.grainIntensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={config.grainIntensity}
                    onChange={(next) => onChange({ grainIntensity: next })}
                  />

                  <div className="space-y-0.5 border-t border-[#3f4147]/60 pt-2.5">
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
                  <SliderRow
                    label="Hill Layers"
                    valueDisplay={config.ridgeCount}
                    min={4}
                    max={6}
                    step={1}
                    value={config.ridgeCount}
                    onChange={(next) => onChange({ ridgeCount: next })}
                  />

                  <SliderRow
                    label="Water Glow & Mist"
                    valueDisplay={`${Math.round(config.mistIntensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.02}
                    value={config.mistIntensity}
                    onChange={(next) => onChange({ mistIntensity: next })}
                  />

                  <SliderRow
                    label="Fine Film Grain"
                    valueDisplay={`${Math.round(config.grainIntensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={config.grainIntensity}
                    onChange={(next) => onChange({ grainIntensity: next })}
                  />

                  <div className="space-y-0.5 border-t border-[#3f4147]/60 pt-2.5">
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
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#b5bac1]">Sanctuary Landmark</div>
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
                          type="button"
                          onClick={() => onChange({ sanctuaryLandmark: id })}
                          className={segmentedBtnClass(config.sanctuaryLandmark === id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderRow
                    label="Mountain Layers"
                    valueDisplay={config.ridgeCount}
                    min={4}
                    max={6}
                    step={1}
                    value={config.ridgeCount}
                    onChange={(next) => onChange({ ridgeCount: next })}
                  />

                  <SliderRow
                    label="Forest Density"
                    valueDisplay={`${Math.round(config.treeDensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.02}
                    value={config.treeDensity}
                    onChange={(next) => onChange({ treeDensity: next })}
                  />

                  <SliderRow
                    label="Valley Mist"
                    valueDisplay={`${Math.round(config.mistIntensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.02}
                    value={config.mistIntensity}
                    onChange={(next) => onChange({ mistIntensity: next })}
                  />

                  <div className="space-y-0.5 border-t border-[#3f4147]/60 pt-2.5">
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
                  <SliderRow
                    label="Skyline Layers"
                    valueDisplay={config.ridgeCount}
                    min={4}
                    max={6}
                    step={1}
                    value={config.ridgeCount}
                    onChange={(next) => onChange({ ridgeCount: next })}
                  />

                  <SliderRow
                    label="Building Density"
                    valueDisplay={`${Math.round(config.treeDensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.02}
                    value={config.treeDensity}
                    onChange={(next) => onChange({ treeDensity: next })}
                  />

                  <SliderRow
                    label="Urban Haze"
                    valueDisplay={`${Math.round(config.mistIntensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.02}
                    value={config.mistIntensity}
                    onChange={(next) => onChange({ mistIntensity: next })}
                  />

                  <div className="space-y-0.5 border-t border-[#3f4147]/60 pt-2.5">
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
                  <SliderRow
                    label="Rolling Hills"
                    valueDisplay={config.ridgeCount}
                    min={4}
                    max={6}
                    step={1}
                    value={config.ridgeCount}
                    onChange={(next) => onChange({ ridgeCount: next })}
                  />

                  <SliderRow
                    label="Meadow Mist"
                    valueDisplay={`${Math.round(config.mistIntensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.02}
                    value={config.mistIntensity}
                    onChange={(next) => onChange({ mistIntensity: next })}
                  />

                  <div className="space-y-0.5 border-t border-[#3f4147]/60 pt-2.5">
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
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#b5bac1]">Pixel Size</div>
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
                          type="button"
                          onClick={() => onChange({ pixelScale: id })}
                          className={segmentedBtnClass(config.pixelScale === id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-0.5 border-t border-[#3f4147]/60 pt-2.5">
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
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#b5bac1]">Abstract Mode</div>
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
                          type="button"
                          onClick={() => onChange({ abstractMode: id })}
                          className={segmentedBtnClass(config.abstractMode === id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderRow
                    label="Layer / Rib Count"
                    valueDisplay={config.ridgeCount}
                    min={4}
                    max={6}
                    step={1}
                    value={config.ridgeCount}
                    onChange={(next) => onChange({ ridgeCount: next })}
                  />

                  <SliderRow
                    label="Fine Film Grain"
                    valueDisplay={`${Math.round(config.grainIntensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={config.grainIntensity}
                    onChange={(next) => onChange({ grainIntensity: next })}
                  />

                  <div className="space-y-0.5 border-t border-[#3f4147]/60 pt-2.5">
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
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#b5bac1]">Character Density</div>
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
                          type="button"
                          onClick={() => onChange({ asciiDensity: id })}
                          className={segmentedBtnClass(config.asciiDensity === id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#b5bac1]">Character Set</div>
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
                          type="button"
                          onClick={() => onChange({ asciiCharset: id })}
                          className={segmentedBtnClass(config.asciiCharset === id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderRow
                    label="Terrain Layers"
                    valueDisplay={config.ridgeCount}
                    min={4}
                    max={6}
                    step={1}
                    value={config.ridgeCount}
                    onChange={(next) => onChange({ ridgeCount: next })}
                  />

                  <div className="space-y-0.5 border-t border-[#3f4147]/60 pt-2.5">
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
              className={`space-y-3 rounded-lg border bg-[#1e1f22] p-3 ${
                config.liveTimeSync || liveWeather ? 'border-[#23a55a]/45' : 'border-[#3f4147]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#949ba4] uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-[#23a55a]" />
                  Live Time & Weather Sync
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    config.liveTimeSync || liveWeather
                      ? 'bg-[#23a55a]/15 text-[#23a55a]'
                      : 'bg-[#2b2d31] text-[#949ba4]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      config.liveTimeSync || liveWeather ? 'bg-[#23a55a]' : 'bg-[#80848e]'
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
                description="Sun, moon, stars & lighting track your system clock"
                checked={config.liveTimeSync}
                onToggle={(next) => onChange({ liveTimeSync: next })}
              />

              <div className="space-y-2 border-t border-[#3f4147]/60 pt-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#f2f3f5]">Live Local Weather</span>
                  {liveWeather ? (
                    <span className="truncate rounded bg-[#23a55a]/15 px-2 py-0.5 text-[11px] font-semibold text-[#23a55a]">
                      {liveWeather.locationName} · {liveWeather.temperatureC}°C
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#949ba4]">Open-Meteo · No API key</span>
                  )}
                </div>

                <form onSubmit={handleCitySubmit} className="flex gap-1.5">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#949ba4]" />
                    <input
                      type="text"
                      value={cityInput}
                      onChange={(e) => setCityInput(e.target.value)}
                      placeholder="City (e.g. Zurich, Seattle, Tokyo)..."
                      className="w-full rounded-md border border-[#3f4147] bg-[#2b2d31] py-1.5 pr-2.5 pl-8 text-xs text-[#f2f3f5] placeholder:text-[#80848e] focus:border-[#5865f2] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={weatherLoading}
                    className="shrink-0 rounded-md bg-[#5865f2] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#4752c4] disabled:opacity-50"
                  >
                    {weatherLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Sync'}
                  </button>
                </form>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void onSyncGpsWeather()}
                    disabled={weatherLoading}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#383a40] py-1.5 text-xs font-semibold text-[#f2f3f5] transition-colors hover:bg-[#43464d] disabled:opacity-50"
                  >
                    {weatherLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MapPin className="h-3.5 w-3.5 text-[#5865f2]" />
                    )}
                    Use GPS Location
                  </button>
                  {isDesktop && (
                    <button
                      type="button"
                      onClick={onOpenWindowsHelper}
                      className="shrink-0 rounded-md border border-[#3f4147] bg-[#2b2d31] px-2.5 py-1.5 text-[11px] font-semibold text-[#b5bac1] transition-colors hover:border-[#5865f2] hover:text-[#f2f3f5]"
                      title="Configure automatic background wallpaper refresh"
                    >
                      Auto-Refresh
                    </button>
                  )}
                </div>

                {weatherError && <p className="text-[11px] text-[#f23f43]">{weatherError}</p>}
              </div>
            </section>

            {/* Manual Time of Day */}
            <section className="space-y-3 rounded-lg border border-[#3f4147]/60 bg-[#1e1f22] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#949ba4] uppercase">
                  <Clock className="h-3.5 w-3.5 text-[#949ba4]" />
                  Time of Day
                </div>
                <span className="rounded bg-[#2b2d31] px-2 py-0.5 font-mono text-[11px] font-medium text-[#f2f3f5]">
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

              <div className="grid grid-cols-4 gap-1.5">
                {TIME_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onChange({
                        timeOfDay: preset.hour,
                        liveTimeSync: false,
                      })
                    }
                    className="rounded-md border border-[#3f4147] bg-[#2b2d31] py-1.5 text-[11px] font-semibold text-[#b5bac1] transition-colors hover:border-[#5865f2] hover:bg-[#383a40] hover:text-[#f2f3f5]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Manual Weather Override */}
            <section className="space-y-3 rounded-lg border border-[#3f4147]/60 bg-[#1e1f22] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#949ba4] uppercase">
                  <Cloud className="h-3.5 w-3.5 text-[#949ba4]" />
                  Weather Override
                </div>
                <span className="text-[11px] font-medium text-[#949ba4] capitalize">
                  {config.weather}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {WEATHER_OPTIONS.map(({ id, label, Icon }) => {
                  const selected = config.weather === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChange({ weather: id })}
                      className={`flex items-center justify-center gap-1.5 rounded-md border py-2 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#5865f2] bg-[#5865f2] text-white'
                          : 'border-[#3f4147] bg-[#2b2d31] text-[#b5bac1] hover:bg-[#383a40] hover:text-[#f2f3f5]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Mist & Film Grain */}
            <section className="space-y-3 rounded-lg border border-[#3f4147]/60 bg-[#1e1f22] p-3">
              <div className="text-[11px] font-bold tracking-wider text-[#949ba4] uppercase">
                Mist & Film Grain
              </div>

              <SliderRow
                label="Atmospheric Mist"
                valueDisplay={`${Math.round(config.mistIntensity * 100)}%`}
                min={0}
                max={1}
                step={0.02}
                value={config.mistIntensity}
                onChange={(next) => onChange({ mistIntensity: next })}
              />

              <SliderRow
                label="Fine Film Grain"
                valueDisplay={`${Math.round(config.grainIntensity * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={config.grainIntensity}
                onChange={(next) => onChange({ grainIntensity: next })}
              />
            </section>
          </>
        )}

        {activeTab === 'palette' && (
          <>
            <section className="space-y-2">
              <div className="px-0.5 text-[11px] font-bold tracking-wider text-[#949ba4] uppercase">
                Color Palette
              </div>

              {/* Dynamic Time-of-Day Card */}
              <button
                type="button"
                onClick={() => onChange({ paletteId: 'dynamic' })}
                className={`w-full rounded-lg border p-3 text-left transition-all ${
                  config.paletteId === 'dynamic'
                    ? 'border-[#5865f2] bg-[#313338] ring-1 ring-[#5865f2]'
                    : 'border-[#3f4147]/60 bg-[#1e1f22] hover:border-[#4e5058] hover:bg-[#313338]/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[#f2f3f5]">
                    <Sparkles className="h-3.5 w-3.5 text-[#5865f2]" />
                    Dynamic Time-of-Day
                  </span>
                  <span className="rounded bg-[#5865f2]/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#949cf7] uppercase">
                    Live
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#949ba4]">
                  Continuously adapts colors to your Time of Day scrubber or live clock.
                </p>
              </button>

              {/* Curated Palettes */}
              {Object.values(CURATED_PALETTES).map((pal) => {
                const selected = config.paletteId === pal.id;
                const swatches = [
                  pal.skyTop,
                  pal.skyMid,
                  pal.skyHorizon,
                  pal.ridges[1],
                  pal.ridges[4],
                ];
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => onChange({ paletteId: pal.id as PaletteId })}
                    className={`w-full rounded-lg border p-2.5 text-left transition-all ${
                      selected
                        ? 'border-[#5865f2] bg-[#313338] ring-1 ring-[#5865f2]'
                        : 'border-[#3f4147]/60 bg-[#1e1f22] hover:border-[#4e5058] hover:bg-[#313338]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[#f2f3f5]">{pal.name}</span>
                      <div className="flex shrink-0 overflow-hidden rounded ring-1 ring-[#3f4147]">
                        {swatches.map((hex, i) => (
                          <span key={i} className="h-3.5 w-4" style={{ backgroundColor: hex }} />
                        ))}
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#949ba4]">
                      {pal.description}
                    </p>
                  </button>
                );
              })}
            </section>

            {/* Hue Shift */}
            <section className="space-y-2 rounded-lg border border-[#3f4147]/60 bg-[#1e1f22] p-3">
              <div className="text-[11px] font-bold tracking-wider text-[#949ba4] uppercase">
                Color Hue Shift
              </div>
              <SliderRow
                label="Hue Rotation"
                valueDisplay={`${config.hueShift}°`}
                min={-180}
                max={180}
                step={1}
                value={config.hueShift}
                onChange={(next) => onChange({ hueShift: next })}
              />
              {config.hueShift !== 0 && (
                <button
                  type="button"
                  onClick={() => onChange({ hueShift: 0 })}
                  className="text-[11px] font-semibold text-[#949cf7] hover:text-white hover:underline"
                >
                  Reset hue shift
                </button>
              )}
            </section>
          </>
        )}

        {activeTab === 'export' && (
          <>
            <section className="space-y-2 rounded-lg border border-[#3f4147]/60 bg-[#1e1f22] p-3">
              <div className="text-[11px] font-bold tracking-wider text-[#949ba4] uppercase">
                Display Resolution
              </div>
              <div className="space-y-1.5">
                {RESOLUTION_PRESETS.map((res) => {
                  const active = config.resolutionId === res.id;
                  return (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => onChange({ resolutionId: res.id })}
                      className={`flex w-full items-center justify-between rounded-md border px-2.5 py-2 text-xs transition-colors ${
                        active
                          ? 'border-[#5865f2] bg-[#5865f2]/15 text-[#f2f3f5] ring-1 ring-[#5865f2]'
                          : 'border-[#3f4147]/60 bg-[#2b2d31] text-[#b5bac1] hover:bg-[#383a40] hover:text-[#f2f3f5]'
                      }`}
                    >
                      <span className="font-semibold">{res.label}</span>
                      <span className="font-mono text-[11px] text-[#949ba4]">
                        {res.width}×{res.height} ({res.aspect})
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2">
              <button
                type="button"
                onClick={() => void onDownloadPng()}
                disabled={isExporting}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#5865f2] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#4752c4] disabled:opacity-60"
              >
                {isExporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImageIcon className="h-4 w-4" />
                )}
                {isExporting ? 'Rendering High-Res PNG...' : 'Download PNG Wallpaper'}
              </button>

              <button
                type="button"
                onClick={onDownloadSvg}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-[#3f4147] bg-[#383a40] py-2.5 text-xs font-semibold text-[#f2f3f5] transition-colors hover:bg-[#43464d]"
              >
                <Download className="h-4 w-4" />
                Download Vector SVG (Infinite Res)
              </button>

              <button
                type="button"
                onClick={onOpenWindowsHelper}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-[#5865f2]/40 bg-[#5865f2]/15 py-2.5 text-xs font-semibold text-[#f2f3f5] transition-colors hover:bg-[#5865f2]/25"
              >
                <Monitor className="h-4 w-4 text-[#949cf7]" />
                {isDesktop ? 'Desktop & System Tray Settings' : 'Download Windows App & Auto-Sync'}
              </button>
            </section>
          </>
        )}
      </div>

      {/* Persistent Footer (Discord Status Bar Style) */}
      <div className="border-t border-[#1f2023] bg-[#232428] p-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onRandomize}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#383a40] px-3 py-2 text-xs font-semibold text-[#f2f3f5] transition-colors hover:bg-[#43464d]"
            title="Randomize seed (Space)"
          >
            <Shuffle className="h-3.5 w-3.5" />
            New Seed
          </button>
          {isDesktop && onApplyDesktop ? (
            <button
              type="button"
              onClick={() => void onApplyDesktop()}
              disabled={isApplying}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#23a55a] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1e8e4c] disabled:opacity-60"
            >
              {isApplying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : justApplied ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <MonitorCheck className="h-3.5 w-3.5" />
              )}
              {isApplying ? 'Applying...' : justApplied ? 'Applied!' : 'Apply to Desktop'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onDownloadPng()}
              disabled={isExporting}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#5865f2] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4752c4] disabled:opacity-60"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Export PNG
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

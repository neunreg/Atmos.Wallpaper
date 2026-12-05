import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Eye,
  Link2,
  Loader2,
  Monitor,
  MonitorCheck,
  PanelRightClose,
  PanelRightOpen,
  Shuffle,
} from 'lucide-react';
import { AtmosLogo } from './components/AtmosLogo';
import { FavoritesDrawer } from './components/FavoritesDrawer';
import { StudioSidebar } from './components/StudioSidebar';
import { WallpaperCanvas } from './components/WallpaperCanvas';
import { WindowsHelperModal, type DesktopRefreshPatch } from './components/WindowsHelperModal';
import { generateWallpaperSvg } from './engine/generator';
import { formatTimeOfDay, getTimePhaseLabel } from './engine/palettes';
import { generateRandomSeed } from './engine/prng';
import {
  applyWallpaperDesktop,
  checkForAppUpdate,
  getMonitors,
  isDesktopApp,
  onTrayApplyNow,
  type AppUpdateInfo,
} from './services/desktop';
import { fetchWeatherByCity, fetchWeatherByCoords, getBrowserCoords } from './services/weather';
import type {
  LiveWeatherData,
  MonitorFitMode,
  MultiMonitorLayout,
  SavedScene,
  SceneConfig,
} from './types/scene';
import {
  decodeSceneFromQuery,
  downloadPng,
  downloadSvg,
  encodeSceneToQuery,
  mergeWithDefaultConfig,
} from './utils/export';

const FAVORITES_KEY = 'atmosWallpaper.favorites.v1';
const LEGACY_FAVORITES_KEY = 'ridgecraft.favorites.v1';
const CONFIG_KEY = 'atmosWallpaper.config.v1';
const LEGACY_CONFIG_KEY = 'ridgecraft.config.v1';
const DESKTOP_SETTINGS_KEY = 'atmosWallpaper.desktopSettings.v1';
const LEGACY_DESKTOP_SETTINGS_KEY = 'ridgecraft.desktopSettings.v1';

interface DesktopRefreshSettings {
  autoRefreshEnabled: boolean;
  autoRefreshMinutes: number;
  weatherCity: string;
  monitorFitMode: MonitorFitMode;
}

const DEFAULT_DESKTOP_SETTINGS: DesktopRefreshSettings = {
  autoRefreshEnabled: false,
  autoRefreshMinutes: 20,
  weatherCity: '',
  monitorFitMode: 'fill',
};

function getCurrentLocalHour(): number {
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

function loadFavorites(): SavedScene[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY) ?? localStorage.getItem(LEGACY_FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedScene[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSavedConfig(): Partial<SceneConfig> {
  try {
    const raw = localStorage.getItem(CONFIG_KEY) ?? localStorage.getItem(LEGACY_CONFIG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<SceneConfig>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadDesktopSettings(): DesktopRefreshSettings {
  try {
    const raw =
      localStorage.getItem(DESKTOP_SETTINGS_KEY) ??
      localStorage.getItem(LEGACY_DESKTOP_SETTINGS_KEY);
    if (!raw) return DEFAULT_DESKTOP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<DesktopRefreshSettings>;
    return {
      autoRefreshEnabled:
        typeof parsed.autoRefreshEnabled === 'boolean'
          ? parsed.autoRefreshEnabled
          : DEFAULT_DESKTOP_SETTINGS.autoRefreshEnabled,
      autoRefreshMinutes:
        typeof parsed.autoRefreshMinutes === 'number' &&
        Number.isFinite(parsed.autoRefreshMinutes) &&
        parsed.autoRefreshMinutes >= 1
          ? parsed.autoRefreshMinutes
          : DEFAULT_DESKTOP_SETTINGS.autoRefreshMinutes,
      weatherCity:
        typeof parsed.weatherCity === 'string'
          ? parsed.weatherCity
          : DEFAULT_DESKTOP_SETTINGS.weatherCity,
      monitorFitMode:
        parsed.monitorFitMode === 'span' || parsed.monitorFitMode === 'fill'
          ? parsed.monitorFitMode
          : DEFAULT_DESKTOP_SETTINGS.monitorFitMode,
    };
  } catch {
    return DEFAULT_DESKTOP_SETTINGS;
  }
}

export function App() {
  const isDesktop = useMemo(() => isDesktopApp(), []);

  const [config, setConfig] = useState<SceneConfig>(() => {
    const saved = loadSavedConfig();
    const fromQuery = decodeSceneFromQuery(window.location.search);
    return mergeWithDefaultConfig({ ...saved, ...fromQuery });
  });
  const [desktopSettings, setDesktopSettings] =
    useState<DesktopRefreshSettings>(loadDesktopSettings);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [zenMode, setZenMode] = useState(false);
  const [windowsModalOpen, setWindowsModalOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [favorites, setFavorites] = useState<SavedScene[]>(loadFavorites);

  const [isExporting, setIsExporting] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [justApplied, setJustApplied] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const [liveWeather, setLiveWeather] = useState<LiveWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [monitorLayout, setMonitorLayout] = useState<MultiMonitorLayout | null>(null);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);

  const configRef = useRef(config);
  configRef.current = config;

  const desktopSettingsRef = useRef(desktopSettings);
  desktopSettingsRef.current = desktopSettings;

  const monitorLayoutRef = useRef<MultiMonitorLayout | null>(null);
  monitorLayoutRef.current = monitorLayout;

  useEffect(() => {
    if (!isDesktop) return;
    let cancelled = false;
    void getMonitors()
      .then((layout) => {
        if (!cancelled && layout) {
          setMonitorLayout(layout);
        }
      })
      .catch(() => {
        // Ignore monitor detection errors
      });
    void checkForAppUpdate()
      .then((info) => {
        if (!cancelled && info) {
          setUpdateInfo(info);
        }
      })
      .catch(() => {
        // Ignore offline/rate-limit update check errors on startup
      });
    return () => {
      cancelled = true;
    };
  }, [isDesktop]);

  const appliedTimerRef = useRef<number | null>(null);

  const flashApplied = useCallback(() => {
    setJustApplied(true);
    if (appliedTimerRef.current !== null) {
      window.clearTimeout(appliedTimerRef.current);
    }
    appliedTimerRef.current = window.setTimeout(() => {
      setJustApplied(false);
      appliedTimerRef.current = null;
    }, 2500);
  }, []);

  useEffect(() => {
    return () => {
      if (appliedTimerRef.current !== null) {
        window.clearTimeout(appliedTimerRef.current);
      }
    };
  }, []);

  // Sync system clock when liveTimeSync is enabled
  useEffect(() => {
    if (!config.liveTimeSync) return;
    const updateClock = () => {
      setConfig((prev) =>
        prev.liveTimeSync ? { ...prev, timeOfDay: getCurrentLocalHour() } : prev,
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(timer);
  }, [config.liveTimeSync]);

  // Persist current scene config to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  // Persist desktop auto-refresh settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(DESKTOP_SETTINGS_KEY, JSON.stringify(desktopSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [desktopSettings]);

  // Persist favorites to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota errors
    }
  }, [favorites]);

  // Keep URL query synchronized cleanly (replaceState so back button isn't polluted)
  useEffect(() => {
    const query = encodeSceneToQuery(config);
    window.history.replaceState(null, '', `?${query}`);
  }, [config]);

  const deferredConfig = useDeferredValue(config);
  const wallpaper = useMemo(() => generateWallpaperSvg(deferredConfig), [deferredConfig]);

  const handlePatchConfig = useCallback((patch: Partial<SceneConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateDesktopSettings = useCallback(
    (patch: DesktopRefreshPatch & { monitorFitMode?: MonitorFitMode }) => {
      setDesktopSettings((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const handleRandomize = useCallback(() => {
    setConfig((prev) => ({ ...prev, seed: generateRandomSeed() }));
  }, []);

  const handleApplyDesktop = useCallback(async () => {
    if (!isDesktop) return;
    setIsApplying(true);
    setApplyError(null);
    try {
      const fitMode = desktopSettingsRef.current.monitorFitMode;
      if (
        fitMode === 'span' &&
        monitorLayoutRef.current &&
        monitorLayoutRef.current.monitors.length > 1
      ) {
        const rendered = generateWallpaperSvg(configRef.current, {
          width: monitorLayoutRef.current.totalWidth,
          height: monitorLayoutRef.current.totalHeight,
        });
        await applyWallpaperDesktop(rendered.svg, rendered.width, rendered.height, 'span');
      } else {
        await applyWallpaperDesktop(wallpaper.svg, wallpaper.width, wallpaper.height, 'fill');
      }
      flashApplied();
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : 'Unable to apply wallpaper.');
    } finally {
      setIsApplying(false);
    }
  }, [isDesktop, wallpaper.svg, wallpaper.width, wallpaper.height, flashApplied]);

  const refreshAndApplyDesktop = useCallback(async () => {
    if (!isDesktop) return;
    setIsApplying(true);
    setApplyError(null);
    try {
      const current = configRef.current;
      const city = desktopSettingsRef.current.weatherCity.trim();
      let nextWeather = current.weather;

      if (city) {
        try {
          const data = await fetchWeatherByCity(city);
          setLiveWeather(data);
          nextWeather = data.condition;
        } catch {
          // Keep existing weather condition on offline/network errors
        }
      }

      const nextConfig: SceneConfig = {
        ...current,
        timeOfDay: getCurrentLocalHour(),
        weather: nextWeather,
      };
      setConfig(nextConfig);

      const fitMode = desktopSettingsRef.current.monitorFitMode;
      if (
        fitMode === 'span' &&
        monitorLayoutRef.current &&
        monitorLayoutRef.current.monitors.length > 1
      ) {
        const rendered = generateWallpaperSvg(nextConfig, {
          width: monitorLayoutRef.current.totalWidth,
          height: monitorLayoutRef.current.totalHeight,
        });
        await applyWallpaperDesktop(rendered.svg, rendered.width, rendered.height, 'span');
      } else {
        const rendered = generateWallpaperSvg(nextConfig);
        await applyWallpaperDesktop(rendered.svg, rendered.width, rendered.height, 'fill');
      }
      flashApplied();
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : 'Unable to apply wallpaper.');
    } finally {
      setIsApplying(false);
    }
  }, [isDesktop, flashApplied]);

  // Listen for "Apply Wallpaper Now" from Windows system tray
  useEffect(() => {
    if (!isDesktop) return;
    let cancelled = false;
    let unlisten: (() => void) | null = null;

    void onTrayApplyNow(() => {
      void refreshAndApplyDesktop();
    }).then((fn) => {
      if (cancelled) {
        fn();
      } else {
        unlisten = fn;
      }
    });

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [isDesktop, refreshAndApplyDesktop]);

  // Lightweight background auto-refresh interval in Desktop App mode
  useEffect(() => {
    if (!isDesktop || !desktopSettings.autoRefreshEnabled) return;
    const intervalMs = Math.max(1, desktopSettings.autoRefreshMinutes) * 60_000;
    const timer = window.setInterval(() => {
      void refreshAndApplyDesktop();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    isDesktop,
    desktopSettings.autoRefreshEnabled,
    desktopSettings.autoRefreshMinutes,
    refreshAndApplyDesktop,
  ]);

  const handleDownloadPng = useCallback(async () => {
    setIsExporting(true);
    try {
      await downloadPng(
        wallpaper.svg,
        wallpaper.width,
        wallpaper.height,
        config.seed,
        config.resolutionId,
      );
    } finally {
      setIsExporting(false);
    }
  }, [wallpaper, config.seed, config.resolutionId]);

  const handleDownloadSvg = useCallback(() => {
    downloadSvg(wallpaper.svg, config.seed, config.resolutionId);
  }, [wallpaper.svg, config.seed, config.resolutionId]);

  const handleCloseFavorites = useCallback(() => setFavoritesOpen(false), []);
  const handleLoadFavorite = useCallback((loaded: SceneConfig) => setConfig(loaded), []);
  const handleDeleteFavorite = useCallback((id: string) => {
    setFavorites((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleSaveFavorite = useCallback(() => {
    const entry: SavedScene = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `${config.seed} (${getTimePhaseLabel(config.timeOfDay)})`,
      createdAt: Date.now(),
      config: { ...config },
    };
    setFavorites((prev) => [entry, ...prev].slice(0, 30));
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  }, [config]);

  const handleCopyShareLink = useCallback(async () => {
    const url = `${window.location.origin}${window.location.pathname}?${encodeSceneToQuery(config)}`;
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  }, [config]);

  const handleSyncGpsWeather = useCallback(async () => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const coords = await getBrowserCoords();
      const data = await fetchWeatherByCoords(coords.latitude, coords.longitude);
      setLiveWeather(data);
      setConfig((prev) => ({ ...prev, weather: data.condition }));
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : 'Unable to fetch local weather.');
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  const handleSearchCityWeather = useCallback(async (city: string) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const data = await fetchWeatherByCity(city);
      setLiveWeather(data);
      setConfig((prev) => ({ ...prev, weather: data.condition }));
      setDesktopSettings((prev) => ({ ...prev, weatherCity: data.locationName || city.trim() }));
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : 'Unable to fetch city weather.');
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  // Global keyboard shortcuts: Space = randomize, H = zen preview, Escape = exit zen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleRandomize();
      } else if (e.key === 'h' || e.key === 'H') {
        setZenMode((prev) => !prev);
      } else if (e.key === 'Escape' && zenMode) {
        setZenMode(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRandomize, zenMode]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100">
      {/* Full-Bleed Live Wallpaper Stage */}
      <WallpaperCanvas
        wallpaper={wallpaper}
        zenMode={zenMode}
        onExitZen={() => setZenMode(false)}
      />

      {/* Top-Left Floating Icon Pill + Desktop Apply Toast */}
      {!zenMode && (
        <header className="pointer-events-none fixed top-4 left-4 z-20 flex flex-wrap items-center gap-2">
          <div className="acrylic-pill pointer-events-auto flex items-center gap-3 rounded-full px-3.5 py-2">
            <span
              className="inline-flex items-center justify-center"
              title="Atmos Wallpaper"
              aria-label="Atmos Wallpaper"
            >
              <AtmosLogo className="h-5 w-5 shrink-0" />
            </span>
            <span className="h-4 w-px bg-white/12" />
            <span className="font-mono text-xs font-medium text-zinc-200">{config.seed}</span>
            <span
              className={`hidden items-center gap-1.5 text-xs sm:inline-flex ${
                config.liveTimeSync || liveWeather ? 'font-medium text-sky-400' : 'text-zinc-400'
              }`}
            >
              {(config.liveTimeSync || liveWeather) && (
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              )}
              {config.liveTimeSync || liveWeather ? 'Live · ' : ''}
              {formatTimeOfDay(config.timeOfDay)} · {config.weather}
              {liveWeather ? ` (${liveWeather.locationName})` : ''}
              {isDesktop && desktopSettings.autoRefreshEnabled
                ? ` · Auto ${desktopSettings.autoRefreshMinutes}m`
                : ''}
            </span>
          </div>

          {isDesktop && updateInfo?.hasUpdate && (
            <button
              type="button"
              onClick={() => setWindowsModalOpen(true)}
              className="acrylic-pill pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-sky-400/45 bg-sky-500/18 px-3 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/28"
              title={`Download and install Atmos Wallpaper v${updateInfo.latestVersion}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              Update v{updateInfo.latestVersion}
            </button>
          )}

          {isDesktop && justApplied && (
            <div className="acrylic-pill pointer-events-auto flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-300">
              <Check className="h-3.5 w-3.5 text-sky-400" strokeWidth={2} />
              Applied to Desktop
            </div>
          )}

          {isDesktop && applyError && (
            <div className="acrylic-pill pointer-events-auto flex items-center gap-2 rounded-full border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs font-medium text-rose-200">
              {applyError}
            </div>
          )}
        </header>
      )}

      {/* Bottom-Left Floating Action Dock */}
      {!zenMode && (
        <nav
          aria-label="Quick actions"
          className="acrylic-pill fixed bottom-4 left-4 z-20 flex flex-wrap items-center gap-1 rounded-2xl p-1.5"
        >
          <button
            onClick={handleRandomize}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white"
            title="Randomize landscape (Space)"
          >
            <Shuffle className="h-4 w-4" strokeWidth={1.75} />
            Roll
          </button>

          {isDesktop && (
            <button
              onClick={() => void handleApplyDesktop()}
              disabled={isApplying}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition disabled:opacity-60 ${
                justApplied
                  ? 'bg-sky-500 text-zinc-950 hover:bg-sky-400'
                  : 'bg-[#2c2c30] text-zinc-100 hover:bg-[#38383d]'
              }`}
              title="Apply current wallpaper to Windows desktop"
            >
              {isApplying ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              ) : justApplied ? (
                <Check className="h-4 w-4" strokeWidth={2} />
              ) : (
                <MonitorCheck className="h-4 w-4 text-sky-400" strokeWidth={1.75} />
              )}
              {isApplying ? 'Applying...' : justApplied ? 'Applied' : 'Apply'}
            </button>
          )}

          <button
            onClick={handleSaveFavorite}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
            title="Save to Favorites"
          >
            {justSaved ? (
              <Check className="h-4 w-4 text-sky-400" strokeWidth={2} />
            ) : (
              <Bookmark className="h-4 w-4" strokeWidth={1.75} />
            )}
            <span className="hidden sm:inline">{justSaved ? 'Saved' : 'Save'}</span>
          </button>

          <button
            onClick={() => setFavoritesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
            title="Open Saved Gallery"
          >
            Gallery
            {favorites.length > 0 && (
              <span className="rounded-full bg-white/12 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-200">
                {favorites.length}
              </span>
            )}
          </button>

          <button
            onClick={() => void handleCopyShareLink()}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
            title="Copy shareable scene URL"
          >
            {copiedLink ? (
              <Check className="h-4 w-4 text-sky-400" strokeWidth={2} />
            ) : (
              <Link2 className="h-4 w-4" strokeWidth={1.75} />
            )}
            <span className="hidden sm:inline">{copiedLink ? 'Copied' : 'Share'}</span>
          </button>

          <button
            onClick={() => setWindowsModalOpen(true)}
            className="inline-flex items-center justify-center rounded-xl p-2 text-zinc-300 transition hover:bg-white/10 hover:text-white"
            title={
              isDesktop
                ? 'Desktop & System Tray Settings'
                : 'Download Windows Desktop App & Live Auto-Sync'
            }
            aria-label={
              isDesktop
                ? 'Desktop & System Tray Settings'
                : 'Download Windows Desktop App & Live Auto-Sync'
            }
          >
            <Monitor className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <button
            onClick={() => setZenMode(true)}
            className="inline-flex items-center justify-center rounded-xl p-2 text-zinc-300 transition hover:bg-white/10 hover:text-white"
            title="Full Desktop Preview (H)"
            aria-label="Full Desktop Preview (H)"
          >
            <Eye className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <span className="mx-0.5 h-5 w-px bg-white/10" />

          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="inline-flex items-center justify-center rounded-xl p-2 text-zinc-300 transition hover:bg-white/10 hover:text-white"
            title={sidebarOpen ? 'Hide Studio Controls' : 'Show Studio Controls'}
            aria-label={sidebarOpen ? 'Hide Studio Controls' : 'Show Studio Controls'}
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <PanelRightOpen className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>
        </nav>
      )}

      {/* Floating Frosted Studio Sidebar */}
      {!zenMode && sidebarOpen && (
        <StudioSidebar
          config={config}
          onChange={handlePatchConfig}
          onRandomize={handleRandomize}
          onDownloadPng={handleDownloadPng}
          onDownloadSvg={handleDownloadSvg}
          onOpenWindowsHelper={() => setWindowsModalOpen(true)}
          isExporting={isExporting}
          liveWeather={liveWeather}
          weatherLoading={weatherLoading}
          weatherError={weatherError}
          onSyncGpsWeather={handleSyncGpsWeather}
          onSearchCityWeather={handleSearchCityWeather}
          isDesktop={isDesktop}
          isApplying={isApplying}
          justApplied={justApplied}
          onApplyDesktop={handleApplyDesktop}
          monitorLayout={monitorLayout}
          monitorFitMode={desktopSettings.monitorFitMode}
          onChangeMonitorFitMode={(mode) => handleUpdateDesktopSettings({ monitorFitMode: mode })}
        />
      )}

      {/* Windows Auto-Apply / Desktop & System Tray Modal */}
      <WindowsHelperModal
        isOpen={windowsModalOpen}
        onClose={() => setWindowsModalOpen(false)}
        onDownloadCurrentPng={handleDownloadPng}
        config={config}
        liveWeather={liveWeather}
        onApplyDesktop={handleApplyDesktop}
        isApplyingDesktop={isApplying}
        justAppliedDesktop={justApplied}
        applyDesktopError={applyError}
        autoRefreshEnabled={desktopSettings.autoRefreshEnabled}
        autoRefreshMinutes={desktopSettings.autoRefreshMinutes}
        weatherCity={desktopSettings.weatherCity}
        onUpdateDesktopSettings={handleUpdateDesktopSettings}
        monitorLayout={monitorLayout}
        monitorFitMode={desktopSettings.monitorFitMode}
        onChangeMonitorFitMode={(mode) => handleUpdateDesktopSettings({ monitorFitMode: mode })}
        updateInfo={updateInfo}
        onUpdateInfoChange={setUpdateInfo}
      />

      {/* Saved Favorites Drawer */}
      <FavoritesDrawer
        isOpen={favoritesOpen}
        onClose={handleCloseFavorites}
        favorites={favorites}
        onLoad={handleLoadFavorite}
        onDelete={handleDeleteFavorite}
      />
    </div>
  );
}

export default App;

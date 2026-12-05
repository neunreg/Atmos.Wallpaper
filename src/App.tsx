import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Download,
  Link2,
  Loader2,
  MonitorCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Redo2,
  Shuffle,
  Undo2,
} from 'lucide-react';
import { FavoritesDrawer } from './components/FavoritesDrawer';
import { StyleRail } from './components/StyleRail';
import { StudioSidebar } from './components/StudioSidebar';
import { WallpaperCanvas } from './components/WallpaperCanvas';
import { WindowsHelperModal, type DesktopRefreshPatch } from './components/WindowsHelperModal';
import { generateWallpaperSvg } from './engine/generator';
import { formatTimeOfDay, getTimePhaseLabel } from './engine/palettes';
import { generateRandomSeed } from './engine/prng';
import { applyWallpaperDesktop, isDesktopApp, onTrayApplyNow } from './services/desktop';
import { fetchWeatherByCity, fetchWeatherByCoords, getBrowserCoords } from './services/weather';
import {
  WALLPAPER_STYLES,
  type LiveWeatherData,
  type SavedScene,
  type SceneConfig,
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
const MAX_HISTORY = 40;

interface SceneHistoryState {
  past: SceneConfig[];
  present: SceneConfig;
  future: SceneConfig[];
}

interface DesktopRefreshSettings {
  autoRefreshEnabled: boolean;
  autoRefreshMinutes: number;
  weatherCity: string;
}

const DEFAULT_DESKTOP_SETTINGS: DesktopRefreshSettings = {
  autoRefreshEnabled: false,
  autoRefreshMinutes: 20,
  weatherCity: '',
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
    };
  } catch {
    return DEFAULT_DESKTOP_SETTINGS;
  }
}

export function App() {
  const isDesktop = useMemo(() => isDesktopApp(), []);

  const [sceneHistory, setSceneHistory] = useState<SceneHistoryState>(() => {
    const saved = loadSavedConfig();
    const fromQuery = decodeSceneFromQuery(window.location.search);
    return {
      past: [],
      present: mergeWithDefaultConfig({ ...saved, ...fromQuery }),
      future: [],
    };
  });

  const config = sceneHistory.present;
  const canUndo = sceneHistory.past.length > 0;
  const canRedo = sceneHistory.future.length > 0;

  const setConfigWithoutHistory = useCallback(
    (updater: SceneConfig | ((prev: SceneConfig) => SceneConfig)) => {
      setSceneHistory((prev) => {
        const nextPresent = typeof updater === 'function' ? updater(prev.present) : updater;
        if (nextPresent === prev.present) return prev;
        return { ...prev, present: nextPresent };
      });
    },
    [],
  );

  const updateConfigWithHistory = useCallback(
    (updater: SceneConfig | ((prev: SceneConfig) => SceneConfig)) => {
      setSceneHistory((prev) => {
        const nextPresent = typeof updater === 'function' ? updater(prev.present) : updater;
        if (nextPresent === prev.present) return prev;
        const nextPast = [...prev.past, prev.present];
        if (nextPast.length > MAX_HISTORY) {
          nextPast.splice(0, nextPast.length - MAX_HISTORY);
        }
        return {
          past: nextPast,
          present: nextPresent,
          future: [],
        };
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setSceneHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      const nextPast = prev.past.slice(0, -1);
      const nextFuture = [prev.present, ...prev.future].slice(0, MAX_HISTORY);
      return {
        past: nextPast,
        present: previous,
        future: nextFuture,
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setSceneHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      const nextFuture = prev.future.slice(1);
      const nextPast = [...prev.past, prev.present];
      if (nextPast.length > MAX_HISTORY) {
        nextPast.splice(0, nextPast.length - MAX_HISTORY);
      }
      return {
        past: nextPast,
        present: next,
        future: nextFuture,
      };
    });
  }, []);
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

  const configRef = useRef(config);
  configRef.current = config;

  const desktopSettingsRef = useRef(desktopSettings);
  desktopSettingsRef.current = desktopSettings;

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

  // Sync system clock when liveTimeSync is enabled (never pollutes undo history)
  useEffect(() => {
    if (!config.liveTimeSync) return;
    const updateClock = () => {
      setConfigWithoutHistory((prev) =>
        prev.liveTimeSync ? { ...prev, timeOfDay: getCurrentLocalHour() } : prev,
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(timer);
  }, [config.liveTimeSync, setConfigWithoutHistory]);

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

  const handlePatchConfig = useCallback(
    (patch: Partial<SceneConfig>) => {
      updateConfigWithHistory((prev) => ({ ...prev, ...patch }));
    },
    [updateConfigWithHistory],
  );

  const handleUpdateDesktopSettings = useCallback((patch: DesktopRefreshPatch) => {
    setDesktopSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleRandomize = useCallback(() => {
    updateConfigWithHistory((prev) => ({ ...prev, seed: generateRandomSeed() }));
  }, [updateConfigWithHistory]);

  const handleApplyDesktop = useCallback(async () => {
    if (!isDesktop) return;
    setIsApplying(true);
    setApplyError(null);
    try {
      await applyWallpaperDesktop(wallpaper.svg, wallpaper.width, wallpaper.height);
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
      setConfigWithoutHistory(nextConfig);

      const rendered = generateWallpaperSvg(nextConfig);
      await applyWallpaperDesktop(rendered.svg, rendered.width, rendered.height);
      flashApplied();
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : 'Unable to apply wallpaper.');
    } finally {
      setIsApplying(false);
    }
  }, [isDesktop, flashApplied, setConfigWithoutHistory]);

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
  const handleLoadFavorite = useCallback(
    (loaded: SceneConfig) => updateConfigWithHistory(loaded),
    [updateConfigWithHistory],
  );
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
      updateConfigWithHistory((prev) => ({ ...prev, weather: data.condition }));
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : 'Unable to fetch local weather.');
    } finally {
      setWeatherLoading(false);
    }
  }, [updateConfigWithHistory]);

  const handleSearchCityWeather = useCallback(
    async (city: string) => {
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const data = await fetchWeatherByCity(city);
        setLiveWeather(data);
        updateConfigWithHistory((prev) => ({ ...prev, weather: data.condition }));
        setDesktopSettings((prev) => ({ ...prev, weatherCity: data.locationName || city.trim() }));
      } catch (err) {
        setWeatherError(err instanceof Error ? err.message : 'Unable to fetch city weather.');
      } finally {
        setWeatherLoading(false);
      }
    },
    [updateConfigWithHistory],
  );

  // Global keyboard shortcuts: Ctrl+Z = undo, Ctrl+Y / Ctrl+Shift+Z = redo, Space = randomize, H = zen preview, Escape = exit zen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        handleRedo();
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleRandomize();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'h' || e.key === 'H')) {
        setZenMode((prev) => !prev);
      } else if (e.key === 'Escape' && zenMode) {
        setZenMode(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRandomize, handleUndo, handleRedo, zenMode]);

  const activeStyleName = WALLPAPER_STYLES.find((s) => s.id === config.style)?.name ?? config.style;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#1e1f22] text-[#f2f3f5]">
      {/* Far-Left Discord Style Rail */}
      {!zenMode && (
        <StyleRail
          activeStyle={config.style}
          currentConfig={config}
          favoritesCount={favorites.length}
          isDesktop={isDesktop}
          onSelectStyle={(style, recommendedPalette) =>
            handlePatchConfig({ style, paletteId: recommendedPalette })
          }
          onOpenFavorites={() => setFavoritesOpen(true)}
          onOpenWindowsHelper={() => setWindowsModalOpen(true)}
          onEnterZen={() => setZenMode(true)}
        />
      )}

      {/* Middle-Left Collapsible Studio Sidebar */}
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
        />
      )}

      {/* Right Workspace: Slim Discord Header + Unobstructed Wallpaper Stage */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#313338]">
        {!zenMode && (
          <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-[#1f2023] bg-[#2b2d31] px-3.5">
            {/* Left Group: Sidebar Toggle, Style Title, Seed Pill, Time/Weather, Status Toasts */}
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                className="inline-flex shrink-0 items-center justify-center rounded-md p-1.5 text-[#b5bac1] transition hover:bg-[#383a40] hover:text-[#f2f3f5]"
                title={sidebarOpen ? 'Hide Studio Controls' : 'Show Studio Controls'}
                aria-label={sidebarOpen ? 'Hide Studio Controls' : 'Show Studio Controls'}
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
              </button>

              <span className="truncate text-sm font-semibold text-[#f2f3f5]">
                {activeStyleName}
              </span>

              <span className="h-4 w-px shrink-0 bg-[#3f4147]" />

              <span className="shrink-0 rounded-md bg-[#1e1f22] px-2.5 py-1 font-mono text-xs text-[#b5bac1]">
                #{config.seed}
              </span>

              <span
                className={`hidden items-center gap-1.5 truncate rounded-md px-2.5 py-1 text-xs md:inline-flex ${
                  config.liveTimeSync || liveWeather
                    ? 'bg-[#23a55a]/12 font-medium text-[#23a55a]'
                    : 'bg-[#1e1f22] text-[#949ba4]'
                }`}
                title={
                  config.liveTimeSync || liveWeather
                    ? 'Live time/weather sync active'
                    : 'Manual time & weather'
                }
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    config.liveTimeSync || liveWeather ? 'bg-[#23a55a]' : 'bg-[#80848e]'
                  }`}
                />
                {config.liveTimeSync || liveWeather ? 'Live · ' : ''}
                {formatTimeOfDay(config.timeOfDay)} · {config.weather}
                {liveWeather ? ` (${liveWeather.locationName})` : ''}
                {isDesktop && desktopSettings.autoRefreshEnabled
                  ? ` · Auto ${desktopSettings.autoRefreshMinutes}m`
                  : ''}
              </span>

              {isDesktop && justApplied && (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#23a55a]/15 px-2.5 py-1 text-xs font-semibold text-[#23a55a]">
                  <Check className="h-3.5 w-3.5" />
                  Applied to Desktop!
                </span>
              )}

              {isDesktop && applyError && (
                <span className="inline-flex max-w-[220px] truncate rounded-md bg-[#da373c]/15 px-2.5 py-1 text-xs font-medium text-[#da373c]">
                  {applyError}
                </span>
              )}
            </div>

            {/* Right Action Group: Undo/Redo, Roll, Save, Share, Apply/Download */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                className="inline-flex items-center justify-center rounded-md p-1.5 text-[#b5bac1] transition hover:bg-[#383a40] hover:text-[#f2f3f5] disabled:pointer-events-none disabled:opacity-40"
                title="Undo (Ctrl+Z)"
                aria-label="Undo (Ctrl+Z)"
              >
                <Undo2 className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleRedo}
                disabled={!canRedo}
                className="inline-flex items-center justify-center rounded-md p-1.5 text-[#b5bac1] transition hover:bg-[#383a40] hover:text-[#f2f3f5] disabled:pointer-events-none disabled:opacity-40"
                title="Redo (Ctrl+Y)"
                aria-label="Redo (Ctrl+Y)"
              >
                <Redo2 className="h-4 w-4" />
              </button>

              <span className="mx-0.5 h-5 w-px bg-[#3f4147]" />

              <button
                type="button"
                onClick={handleRandomize}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#5865f2] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4752c4]"
                title="Roll new seed (Space)"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Roll
              </button>

              <button
                type="button"
                onClick={handleSaveFavorite}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#383a40] px-3 py-1.5 text-xs font-medium text-[#f2f3f5] transition hover:bg-[#4e5058]"
                title="Save to Favorites"
              >
                {justSaved ? (
                  <Check className="h-3.5 w-3.5 text-[#23a55a]" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" />
                )}
                {justSaved ? 'Saved' : 'Save'}
              </button>

              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#383a40] px-3 py-1.5 text-xs font-medium text-[#f2f3f5] transition hover:bg-[#4e5058]"
                title="Copy shareable scene URL"
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-[#23a55a]" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                {copiedLink ? 'Copied' : 'Share'}
              </button>

              {isDesktop ? (
                <button
                  type="button"
                  onClick={() => void handleApplyDesktop()}
                  disabled={isApplying}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#23a55a] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1e8e4c] disabled:opacity-60"
                  title="Apply current wallpaper to Windows desktop"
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
                  onClick={() => setWindowsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#23a55a] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1e8e4c]"
                  title="Download Windows Desktop App & Live Auto-Sync"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Download App</span>
                </button>
              )}
            </div>
          </header>
        )}

        {/* Main Unobstructed Stage */}
        <main className="relative min-h-0 flex-1 overflow-hidden bg-[#1a1b1e]">
          <WallpaperCanvas
            wallpaper={wallpaper}
            zenMode={zenMode}
            onExitZen={() => setZenMode(false)}
          />
        </main>
      </div>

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

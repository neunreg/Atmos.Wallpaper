import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Eye,
  Link2,
  Monitor,
  Mountain,
  PanelRightClose,
  PanelRightOpen,
  Shuffle,
} from 'lucide-react';
import { FavoritesDrawer } from './components/FavoritesDrawer';
import { StudioSidebar } from './components/StudioSidebar';
import { WallpaperCanvas } from './components/WallpaperCanvas';
import { WindowsHelperModal } from './components/WindowsHelperModal';
import { generateWallpaperSvg } from './engine/generator';
import { formatTimeOfDay, getTimePhaseLabel } from './engine/palettes';
import { generateRandomSeed } from './engine/prng';
import {
  fetchWeatherByCity,
  fetchWeatherByCoords,
  getBrowserCoords,
} from './services/weather';
import type { LiveWeatherData, SavedScene, SceneConfig } from './types/scene';
import {
  decodeSceneFromQuery,
  downloadPng,
  downloadSvg,
  encodeSceneToQuery,
  mergeWithDefaultConfig,
} from './utils/export';

const FAVORITES_KEY = 'ridgecraft.favorites.v1';

function getCurrentLocalHour(): number {
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

function loadFavorites(): SavedScene[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedScene[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function App() {
  const [config, setConfig] = useState<SceneConfig>(() =>
    mergeWithDefaultConfig(decodeSceneFromQuery(window.location.search)),
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [zenMode, setZenMode] = useState(false);
  const [windowsModalOpen, setWindowsModalOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [favorites, setFavorites] = useState<SavedScene[]>(loadFavorites);

  const [isExporting, setIsExporting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const [liveWeather, setLiveWeather] = useState<LiveWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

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

  const wallpaper = useMemo(() => generateWallpaperSvg(config), [config]);

  const handlePatchConfig = useCallback((patch: Partial<SceneConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleRandomize = useCallback(() => {
    setConfig((prev) => ({ ...prev, seed: generateRandomSeed() }));
  }, []);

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
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100 md:flex-row">
      {/* Main Wallpaper Preview Stage */}
      <main className="relative flex-1 overflow-hidden">
        <WallpaperCanvas
          wallpaper={wallpaper}
          zenMode={zenMode}
          onExitZen={() => setZenMode(false)}
        />

        {/* Top-Left Brand & Status HUD */}
        {!zenMode && (
          <header className="pointer-events-none fixed top-4 left-4 z-20 flex flex-wrap items-center gap-2">
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/12 bg-zinc-950/75 px-3.5 py-1.5 shadow-lg backdrop-blur-md">
              <Mountain className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-bold tracking-wide text-white">RidgeCraft</span>
              <span className="h-3.5 w-px bg-white/15" />
              <span className="font-mono text-[11px] text-zinc-300">{config.seed}</span>
              <span className="hidden text-[11px] text-zinc-500 sm:inline">
                {formatTimeOfDay(config.timeOfDay)} · {config.weather}
              </span>
            </div>
          </header>
        )}

        {/* Bottom-Left Quick Action Dock */}
        {!zenMode && (
          <div className="fixed bottom-4 left-4 z-20 flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/12 bg-zinc-950/80 p-1.5 shadow-xl backdrop-blur-md">
            <button
              onClick={handleRandomize}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
              title="Randomize landscape (Space)"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Roll
            </button>

            <button
              onClick={handleSaveFavorite}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
              title="Save to Favorites"
            >
              {justSaved ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Bookmark className="h-3.5 w-3.5" />
              )}
              {justSaved ? 'Saved' : 'Save'}
            </button>

            <button
              onClick={() => setFavoritesOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
              title="Open Saved Gallery"
            >
              Gallery
              {favorites.length > 0 && (
                <span className="rounded-full bg-white/12 px-1.5 text-[10px] text-amber-300">
                  {favorites.length}
                </span>
              )}
            </button>

            <button
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
              title="Copy shareable scene URL"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              {copiedLink ? 'Copied' : 'Share'}
            </button>

            <button
              onClick={() => setWindowsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-amber-300"
              title="Windows Auto-Apply & Daily Rotation"
            >
              <Monitor className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Windows</span>
            </button>

            <button
              onClick={() => setZenMode(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
              title="Full Desktop Preview (H)"
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Preview</span>
            </button>

            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className="inline-flex items-center rounded-xl px-2 py-1.5 text-zinc-300 transition hover:bg-white/10 hover:text-white"
              title={sidebarOpen ? 'Hide Studio Controls' : 'Show Studio Controls'}
            >
              {sidebarOpen ? (
                <PanelRightClose className="h-4 w-4" />
              ) : (
                <PanelRightOpen className="h-4 w-4" />
              )}
            </button>
          </div>
        )}
      </main>

      {/* Studio Control Sidebar */}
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
        />
      )}

      {/* Windows Auto-Apply Modal */}
      <WindowsHelperModal
        isOpen={windowsModalOpen}
        onClose={() => setWindowsModalOpen(false)}
        onDownloadCurrentPng={handleDownloadPng}
      />

      {/* Saved Favorites Drawer */}
      <FavoritesDrawer
        isOpen={favoritesOpen}
        onClose={() => setFavoritesOpen(false)}
        favorites={favorites}
        onLoad={(loaded) => setConfig(loaded)}
        onDelete={(id) => setFavorites((prev) => prev.filter((item) => item.id !== id))}
      />
    </div>
  );
}

export default App;

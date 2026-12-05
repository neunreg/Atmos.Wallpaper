import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  CloudSun,
  Copy,
  Cpu,
  Download,
  FileJson,
  HardDrive,
  Loader2,
  Monitor,
  MonitorCheck,
  Power,
  RefreshCw,
  Terminal,
  X,
} from 'lucide-react';
import {
  checkForAppUpdate,
  getAppVersion,
  getDesktopInfo,
  installAppUpdate,
  isDesktopApp,
  setDesktopAutostart,
  type AppUpdateInfo,
  type DesktopInfo,
} from '../services/desktop';
import type {
  LiveWeatherData,
  MonitorFitMode,
  MultiMonitorLayout,
  SceneConfig,
} from '../types/scene';
import { DEFAULT_SCENE_CONFIG } from '../types/scene';
import { downloadTextFile } from '../utils/export';

export interface DesktopRefreshPatch {
  autoRefreshEnabled?: boolean;
  autoRefreshMinutes?: number;
  weatherCity?: string;
  monitorFitMode?: MonitorFitMode;
}

interface WindowsHelperModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadCurrentPng: () => Promise<void>;
  config?: SceneConfig;
  liveWeather?: LiveWeatherData | null;
  onApplyDesktop?: () => Promise<void>;
  isApplyingDesktop?: boolean;
  justAppliedDesktop?: boolean;
  applyDesktopError?: string | null;
  autoRefreshEnabled?: boolean;
  autoRefreshMinutes?: number;
  weatherCity?: string;
  onUpdateDesktopSettings?: (patch: DesktopRefreshPatch) => void;
  monitorLayout?: MultiMonitorLayout | null;
  monitorFitMode?: MonitorFitMode;
  onChangeMonitorFitMode?: (mode: MonitorFitMode) => void;
  updateInfo?: AppUpdateInfo | null;
  onUpdateInfoChange?: (info: AppUpdateInfo | null) => void;
}

const REFRESH_INTERVAL_OPTIONS = [15, 20, 30, 60] as const;

export function WindowsHelperModal({
  isOpen,
  onClose,
  onDownloadCurrentPng,
  config,
  liveWeather,
  onApplyDesktop,
  isApplyingDesktop = false,
  justAppliedDesktop = false,
  applyDesktopError = null,
  autoRefreshEnabled = false,
  autoRefreshMinutes = 20,
  weatherCity = '',
  onUpdateDesktopSettings,
  monitorLayout = null,
  monitorFitMode = 'fill',
  onChangeMonitorFitMode,
  updateInfo: externalUpdateInfo = null,
  onUpdateInfoChange,
}: WindowsHelperModalProps) {
  const isDesktop = isDesktopApp();

  // Web mode state
  const [cityOverride, setCityOverride] = useState(liveWeather?.locationName ?? '');
  const [syncTime, setSyncTime] = useState(true);
  const [syncWeather, setSyncWeather] = useState(true);
  const [copiedId, setCopiedId] = useState<'test' | 'install' | 'path' | 'ps-install' | null>(null);
  const [downloadedConfig, setDownloadedConfig] = useState(false);

  // Desktop mode state
  const [desktopInfo, setDesktopInfo] = useState<DesktopInfo | null>(null);
  const [infoLoading, setInfoLoading] = useState(false);
  const [autostartBusy, setAutostartBusy] = useState(false);
  const [autostartError, setAutostartError] = useState<string | null>(null);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [localUpdateInfo, setLocalUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateInstalling, setUpdateInstalling] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const activeUpdateInfo = localUpdateInfo ?? externalUpdateInfo;

  useEffect(() => {
    if (liveWeather?.locationName) {
      setCityOverride(liveWeather.locationName);
    }
  }, [liveWeather?.locationName]);

  useEffect(() => {
    if (!isOpen || !isDesktop) return;
    let active = true;
    setInfoLoading(true);
    setAutostartError(null);
    void getDesktopInfo()
      .then((info) => {
        if (active) setDesktopInfo(info);
      })
      .catch(() => {
        if (active) setDesktopInfo(null);
      })
      .finally(() => {
        if (active) setInfoLoading(false);
      });
    void getAppVersion()
      .then((ver) => {
        if (active) setAppVersion(ver);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, isDesktop, justAppliedDesktop]);

  if (!isOpen) return null;

  const activeConfig = config ?? DEFAULT_SCENE_CONFIG;

  const handleSelectMonitorFitMode = (mode: MonitorFitMode) => {
    if (onChangeMonitorFitMode) {
      onChangeMonitorFitMode(mode);
    } else {
      onUpdateDesktopSettings?.({ monitorFitMode: mode });
    }
  };

  const handleCheckUpdates = async () => {
    if (updateChecking || updateInstalling) return;
    setUpdateChecking(true);
    setUpdateError(null);
    try {
      const info = await checkForAppUpdate();
      setLocalUpdateInfo(info);
      onUpdateInfoChange?.(info);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Unable to check for updates.');
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (!activeUpdateInfo?.downloadUrl || !activeUpdateInfo.fileName || updateInstalling) return;
    setUpdateInstalling(true);
    setUpdateError(null);
    try {
      await installAppUpdate(activeUpdateInfo.downloadUrl, activeUpdateInfo.fileName);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Unable to download or launch update.');
      setUpdateInstalling(false);
    }
  };

  const handleToggleAutostart = async () => {
    if (!desktopInfo || autostartBusy) return;
    const next = !desktopInfo.autostart;
    setAutostartBusy(true);
    setAutostartError(null);
    try {
      const confirmed = await setDesktopAutostart(next);
      setDesktopInfo((prev) => (prev ? { ...prev, autostart: confirmed } : prev));
    } catch (err) {
      setAutostartError(
        err instanceof Error ? err.message : 'Unable to update Windows startup setting.',
      );
    } finally {
      setAutostartBusy(false);
    }
  };

  if (isDesktop) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="acrylic-panel relative w-full max-w-2xl overflow-hidden rounded-3xl text-zinc-100"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/12 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500/18 text-amber-300 ring-1 ring-amber-400/30">
                <MonitorCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-white">
                    Desktop &amp; System Tray Settings
                  </h2>
                  <span className="rounded-full bg-emerald-500/18 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                    1 image on disk · old PNGs auto-deleted
                  </span>
                </div>
                <p className="text-sm text-zinc-300/80">
                  Native Windows wallpaper engine with live time &amp; weather background refresh
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-xl p-2 text-zinc-300 transition hover:bg-white/10 hover:text-white"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="max-h-[76vh] space-y-4 overflow-y-auto px-6 py-5">
            {/* 1-Click Apply Wallpaper Now */}
            <div className="acrylic-surface space-y-3 rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">Apply Current Wallpaper</div>
                  <p className="mt-0.5 text-xs text-zinc-300/80">
                    Renders seed{' '}
                    <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">
                      {activeConfig.seed}
                    </code>{' '}
                    ({activeConfig.paletteId}) and sets your Windows desktop immediately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onApplyDesktop?.()}
                  disabled={isApplyingDesktop || !onApplyDesktop}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                    justAppliedDesktop
                      ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                      : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                  }`}
                >
                  {isApplyingDesktop ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : justAppliedDesktop ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <MonitorCheck className="h-4 w-4" />
                  )}
                  {isApplyingDesktop
                    ? 'Applying...'
                    : justAppliedDesktop
                      ? 'Applied!'
                      : 'Apply Wallpaper Now'}
                </button>
              </div>

              {applyDesktopError && <p className="text-xs text-rose-300">{applyDesktopError}</p>}

              <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-xs text-zinc-300">
                <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-zinc-200">Active Wallpaper File</div>
                  <div className="mt-0.5 truncate font-mono text-zinc-400">
                    {infoLoading
                      ? 'Loading desktop info...'
                      : (desktopInfo?.activeWallpaper ??
                        'Not applied yet — click Apply Wallpaper Now')}
                  </div>
                </div>
              </div>
            </div>

            {/* Multi-Monitor Setup */}
            <div className="acrylic-surface space-y-3.5 rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Monitor className="h-4 w-4 shrink-0 text-amber-400" />
                  <div className="text-sm font-semibold text-white">Multi-Monitor Setup</div>
                </div>
                {monitorLayout && monitorLayout.monitors.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded-lg bg-white/10 px-2 py-0.5 font-medium text-zinc-200">
                      {monitorLayout.monitors.length}{' '}
                      {monitorLayout.monitors.length === 1 ? 'Monitor' : 'Monitors'}
                    </span>
                    <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-mono text-amber-200">
                      {monitorLayout.totalWidth}×{monitorLayout.totalHeight}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-zinc-400">Single display</span>
                )}
              </div>

              {monitorLayout && monitorLayout.monitors.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {monitorLayout.monitors.map((mon, idx) => (
                    <span
                      key={`${mon.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1 font-mono text-xs text-zinc-200"
                    >
                      <span className="font-sans font-medium text-zinc-300">Monitor {idx + 1}</span>
                      <span className="text-zinc-500">·</span>
                      <span>
                        {mon.width}×{mon.height}
                      </span>
                      {mon.isPrimary && (
                        <span className="font-sans text-[11px] font-semibold text-amber-300">
                          (Primary)
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}

              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleSelectMonitorFitMode('fill')}
                  className={`rounded-xl border p-3 text-left transition ${
                    monitorFitMode === 'fill'
                      ? 'border-amber-400/60 bg-amber-500/18 text-white'
                      : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span>Fill Each Monitor</span>
                    {monitorFitMode === 'fill' && <Check className="h-3.5 w-3.5 text-amber-300" />}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-300/80">
                    Crisp fit on every screen.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectMonitorFitMode('span')}
                  className={`rounded-xl border p-3 text-left transition ${
                    monitorFitMode === 'span'
                      ? 'border-amber-400/60 bg-amber-500/18 text-white'
                      : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span>Span Across All Monitors</span>
                    {monitorFitMode === 'span' && <Check className="h-3.5 w-3.5 text-amber-300" />}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-300/80">
                    Renders one continuous panoramic scene across all displays using Windows Span
                    mode.
                  </p>
                </button>
              </div>
            </div>

            {/* Background Live Auto-Refresh */}
            <div className="acrylic-surface space-y-4 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Background Live Auto-Refresh
                    </div>
                    <p className="text-xs text-zinc-300/80">
                      Automatically updates time of day &amp; weather on a schedule while keeping
                      your exact seed &amp; palette.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoRefreshEnabled}
                  onClick={() =>
                    onUpdateDesktopSettings?.({ autoRefreshEnabled: !autoRefreshEnabled })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                    autoRefreshEnabled
                      ? 'border-amber-400/60 bg-amber-500/85'
                      : 'border-white/15 bg-white/10'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                      autoRefreshEnabled ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <Clock className="h-3.5 w-3.5 text-amber-300" />
                    Refresh Interval
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {REFRESH_INTERVAL_OPTIONS.map((mins) => {
                      const selected = autoRefreshMinutes === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => onUpdateDesktopSettings?.({ autoRefreshMinutes: mins })}
                          className={`rounded-xl border py-2 text-xs font-semibold transition ${
                            selected
                              ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                              : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {mins} min
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <CloudSun className="h-3.5 w-3.5 text-amber-300" />
                    Saved Weather City (optional)
                  </span>
                  <input
                    type="text"
                    value={weatherCity}
                    onChange={(e) => onUpdateDesktopSettings?.({ weatherCity: e.target.value })}
                    placeholder="e.g. Seattle, Zurich, Tokyo"
                    className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Launch at Windows Startup */}
            <div className="acrylic-surface space-y-2 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Power className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Launch at Windows Startup
                    </div>
                    <p className="text-xs text-zinc-300/80">
                      Starts minimized quietly in the Windows System Tray when you sign in — no
                      popup window.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={desktopInfo?.autostart ?? false}
                  disabled={infoLoading || autostartBusy || !desktopInfo}
                  onClick={() => void handleToggleAutostart()}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 ${
                    desktopInfo?.autostart
                      ? 'border-amber-400/60 bg-amber-500/85'
                      : 'border-white/15 bg-white/10'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                      desktopInfo?.autostart ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              {autostartError && <p className="text-xs text-rose-300">{autostartError}</p>}
            </div>

            {/* Software Updates */}
            <div className="acrylic-surface space-y-3 rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Download className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">Software Updates</span>
                      {appVersion && (
                        <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                          v{appVersion}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-300/80">
                      {activeUpdateInfo
                        ? activeUpdateInfo.hasUpdate
                          ? `Atmos Wallpaper v${activeUpdateInfo.latestVersion} is ready to install.`
                          : `You're up to date (latest: v${activeUpdateInfo.latestVersion}).`
                        : 'Check GitHub Releases for new styles, fixes, and features.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {activeUpdateInfo?.hasUpdate && activeUpdateInfo.downloadUrl ? (
                    <button
                      type="button"
                      onClick={() => void handleInstallUpdate()}
                      disabled={updateInstalling}
                      className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 disabled:opacity-60"
                    >
                      {updateInstalling ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      {updateInstalling
                        ? 'Downloading...'
                        : `Install v${activeUpdateInfo.latestVersion}`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleCheckUpdates()}
                      disabled={updateChecking}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/8 px-3 py-2 text-xs font-semibold text-zinc-100 transition hover:bg-white/15 disabled:opacity-60"
                    >
                      {updateChecking ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      {updateChecking ? 'Checking...' : 'Check for Updates'}
                    </button>
                  )}
                </div>
              </div>
              {updateError && <p className="text-xs text-rose-300">{updateError}</p>}
            </div>

            {/* System Tray Info */}
            <div className="flex items-start gap-2.5 rounded-2xl border border-white/12 bg-white/5 px-4 py-3 text-xs text-zinc-300">
              <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>
                Closing this window minimizes Atmos Wallpaper quietly to the{' '}
                <strong className="text-white">Windows System Tray</strong> so auto-refresh keeps
                running in the background. Right-click the tray icon anytime to{' '}
                <strong className="text-zinc-100">Open</strong>,{' '}
                <strong className="text-zinc-100">Apply Wallpaper Now</strong>, or{' '}
                <strong className="text-zinc-100">Quit</strong>.
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Web / GitHub Pages mode: Direct Windows App download + Option A headless CLI
  const latestReleaseUrl = 'https://github.com/neunreg/Atmos.Wallpaper/releases/latest';
  const quickInstallCommand =
    '$r = Invoke-RestMethod "https://api.github.com/repos/neunreg/Atmos.Wallpaper/releases/latest"; $a = $r.assets | Where-Object { $_.name -like "*-setup.exe" } | Select-Object -First 1; $out = "$env:TEMP\\$($a.name)"; Invoke-WebRequest $a.browser_download_url -OutFile $out; Start-Process $out';
  const configTargetPath = '%LOCALAPPDATA%\\AtmosWallpaper\\config.json';
  const testCommand = 'npm run sync -- --force';
  const installCommand =
    'powershell -ExecutionPolicy Bypass -File scripts\\install-live-sync.ps1 -IntervalMinutes 20';

  const handleCopy = async (id: 'test' | 'install' | 'path' | 'ps-install', text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleDownloadConfig = () => {
    const trimmedCity = cityOverride.trim();
    const payload = {
      ...activeConfig,
      liveTimeSync: syncTime,
      liveSync: {
        ...(trimmedCity ? { city: trimmedCity } : {}),
        syncTime,
        syncWeather,
      },
    };
    downloadTextFile(
      'config.json',
      `${JSON.stringify(payload, null, 2)}\n`,
      'application/json;charset=utf-8',
    );
    setDownloadedConfig(true);
    setTimeout(() => setDownloadedConfig(false), 2200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="acrylic-panel relative w-full max-w-2xl overflow-hidden rounded-3xl text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/12 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500/18 text-amber-300 ring-1 ring-amber-400/30">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-white">
                  Live Time &amp; Weather Auto-Sync
                </h2>
                <span className="rounded-full bg-emerald-500/18 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                  0 MB Idle RAM
                </span>
              </div>
              <p className="text-sm text-zinc-300/80">
                Keep your exact scene synced to your local clock &amp; weather via Windows Task
                Scheduler
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-zinc-300 transition hover:bg-white/10 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[76vh] space-y-4 overflow-y-auto px-6 py-5">
          {/* Recommended: Standalone Windows Desktop App Download */}
          <div className="acrylic-surface space-y-3 rounded-2xl border-amber-400/35 bg-amber-500/8 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold tracking-wider text-amber-300 uppercase">
                    Recommended — Standalone Windows App
                  </span>
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200 ring-1 ring-amber-400/35">
                    ~3 MB · No Admin Required
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-200/90">
                  1-click desktop apply, quiet Windows System Tray, automatic live time &amp;
                  weather refresh, and launch at Windows startup.
                </p>
              </div>
              <a
                href={latestReleaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                <Download className="h-4 w-4" />
                Download for Windows (.exe)
              </a>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/45 p-3 font-mono text-xs text-zinc-200">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-sans text-zinc-400">
                  <Terminal className="h-3.5 w-3.5" />
                  Or install in 1 line via PowerShell
                </span>
                <button
                  onClick={() => void handleCopy('ps-install', quickInstallCommand)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/8 px-2.5 py-1 font-sans text-xs font-medium text-zinc-200 transition hover:bg-white/15 hover:text-white"
                >
                  {copiedId === 'ps-install' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'ps-install' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="line-clamp-2 break-all text-amber-200">{quickInstallCommand}</div>
            </div>
          </div>

          {/* Step 1: Download config.json */}
          <div className="acrylic-surface space-y-3.5 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold tracking-wider text-amber-300 uppercase">
                  Step 1 — Save your exact scene config
                </span>
                <p className="mt-1 text-xs text-zinc-300/85">
                  Preserves seed{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">
                    {activeConfig.seed}
                  </code>
                  , style{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-zinc-100">
                    {activeConfig.style}
                  </code>
                  , and palette{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-zinc-100">
                    {activeConfig.paletteId}
                  </code>
                  .
                </p>
              </div>
              <button
                onClick={handleDownloadConfig}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                {downloadedConfig ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <FileJson className="h-4 w-4" />
                )}
                {downloadedConfig ? 'Downloaded config.json' : 'Download config.json'}
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="flex items-center gap-1.5 text-xs text-zinc-300">
                  <CloudSun className="h-3.5 w-3.5 text-amber-300" />
                  Weather City (optional)
                </span>
                <input
                  type="text"
                  value={cityOverride}
                  onChange={(e) => setCityOverride(e.target.value)}
                  placeholder="e.g. Seattle, Zurich, Tokyo"
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
                />
              </label>

              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="flex items-center gap-2 text-xs text-zinc-200">
                  <input
                    type="checkbox"
                    checked={syncTime}
                    onChange={(e) => setSyncTime(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-500"
                  />
                  <Clock className="h-3.5 w-3.5 text-amber-300" />
                  Sync local time of day automatically
                </label>
                <label className="flex items-center gap-2 text-xs text-zinc-200">
                  <input
                    type="checkbox"
                    checked={syncWeather}
                    onChange={(e) => setSyncWeather(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-500"
                  />
                  <CloudSun className="h-3.5 w-3.5 text-amber-300" />
                  Sync live Open-Meteo weather (offline fallback)
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-300">
              <span>
                Drop the downloaded file at{' '}
                <code className="font-mono text-amber-200">{configTargetPath}</code>
              </span>
              <button
                onClick={() => void handleCopy('path', configTargetPath)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/8 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-white/14 hover:text-white"
              >
                {copiedId === 'path' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedId === 'path' ? 'Copied' : 'Copy Path'}
              </button>
            </div>
          </div>

          {/* Step 2: Test & Install Scheduled Task */}
          <div className="acrylic-surface space-y-3.5 rounded-2xl p-4">
            <span className="text-xs font-semibold tracking-wider text-amber-300 uppercase">
              Step 2 — Test once &amp; enable 20-minute background sync
            </span>

            {/* Command 1: Test immediately */}
            <div className="rounded-xl border border-white/10 bg-black/45 p-3 font-mono text-xs text-zinc-200">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-sans text-zinc-400">
                  <Terminal className="h-3.5 w-3.5" />
                  Test immediately (renders &amp; applies now)
                </span>
                <button
                  onClick={() => void handleCopy('test', testCommand)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/8 px-2.5 py-1 font-sans text-xs font-medium text-zinc-200 transition hover:bg-white/15 hover:text-white"
                >
                  {copiedId === 'test' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'test' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="break-all text-amber-200">{testCommand}</div>
            </div>

            {/* Command 2: Install Windows Scheduled Task */}
            <div className="rounded-xl border border-white/10 bg-black/45 p-3 font-mono text-xs text-zinc-200">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-sans text-zinc-400">
                  <Terminal className="h-3.5 w-3.5" />
                  Install hidden 20-minute Windows Scheduled Task
                </span>
                <button
                  onClick={() => void handleCopy('install', installCommand)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/8 px-2.5 py-1 font-sans text-xs font-medium text-zinc-200 transition hover:bg-white/15 hover:text-white"
                >
                  {copiedId === 'install' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'install' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="break-all text-amber-200">{installCommand}</div>
            </div>

            {/* Zero-bloat highlights */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-400/20 bg-emerald-500/8 px-3 py-2.5 text-xs text-emerald-100/90">
                <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>
                  <strong>0 MB idle RAM:</strong> Runs silently for ~0.5s every 20 min, skips if
                  unchanged, then exits completely.
                </span>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/20 bg-amber-500/8 px-3 py-2.5 text-xs text-amber-100/90">
                <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  <strong>Zero disk bloat:</strong> Auto-deletes the previous image via 2-slot
                  ping-pong overwrite (only 1 PNG ever kept).
                </span>
              </div>
            </div>
          </div>

          {/* Quick Static Export Fallback */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/5 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-white">Just want a static image?</p>
              <p className="text-xs text-zinc-400">
                Export your current frame as a crisp full-resolution PNG.
              </p>
            </div>
            <button
              onClick={() => void onDownloadCurrentPng()}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-white/18"
            >
              <Download className="h-4 w-4" />
              Download Current PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

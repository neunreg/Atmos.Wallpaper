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
  getDesktopInfo,
  isDesktopApp,
  setDesktopAutostart,
  type DesktopInfo,
} from '../services/desktop';
import type { LiveWeatherData, SceneConfig } from '../types/scene';
import { DEFAULT_SCENE_CONFIG } from '../types/scene';
import { downloadTextFile } from '../utils/export';

export interface DesktopRefreshPatch {
  autoRefreshEnabled?: boolean;
  autoRefreshMinutes?: number;
  weatherCity?: string;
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
    return () => {
      active = false;
    };
  }, [isOpen, isDesktop, justAppliedDesktop]);

  if (!isOpen) return null;

  const activeConfig = config ?? DEFAULT_SCENE_CONFIG;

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
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        onClick={onClose}
      >
        <div
          className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#1f2023] bg-[#313338] text-[#f2f3f5] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#1f2023] bg-[#2b2d31] px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5865f2] text-white shadow-sm">
                <MonitorCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-[#f2f3f5]">
                    Desktop &amp; System Tray Settings
                  </h2>
                  <span className="rounded-full bg-[#23a55a]/18 px-2.5 py-0.5 text-xs font-semibold text-[#46c97d] ring-1 ring-[#23a55a]/35">
                    1 image on disk · old PNGs auto-deleted
                  </span>
                </div>
                <p className="text-sm text-[#949ba4]">
                  Native Windows wallpaper engine with live time &amp; weather background refresh
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-[#949ba4] transition hover:bg-[#383a40] hover:text-[#f2f3f5]"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="max-h-[76vh] space-y-4 overflow-y-auto px-6 py-5">
            {/* 1-Click Apply Wallpaper Now */}
            <div className="space-y-3 rounded-xl border border-[#3f4147]/50 bg-[#2b2d31] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#f2f3f5]">
                    Apply Current Wallpaper
                  </div>
                  <p className="mt-0.5 text-xs text-[#949ba4]">
                    Renders seed{' '}
                    <code className="rounded bg-[#1e1f22] px-1.5 py-0.5 font-mono text-[#dee0fc]">
                      {activeConfig.seed}
                    </code>{' '}
                    ({activeConfig.paletteId}) and sets your Windows desktop immediately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onApplyDesktop?.()}
                  disabled={isApplyingDesktop || !onApplyDesktop}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-60 ${
                    justAppliedDesktop
                      ? 'bg-[#23a55a] hover:bg-[#1a8245]'
                      : 'bg-[#5865f2] hover:bg-[#4752c4]'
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

              {applyDesktopError && <p className="text-xs text-[#f2787b]">{applyDesktopError}</p>}

              <div className="flex items-start gap-2.5 rounded-lg border border-[#1f2023] bg-[#1e1f22] px-3 py-2.5 text-xs text-[#949ba4]">
                <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#5865f2]" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-[#f2f3f5]">Active Wallpaper File</div>
                  <div className="mt-0.5 truncate font-mono text-[#dee0fc]">
                    {infoLoading
                      ? 'Loading desktop info...'
                      : (desktopInfo?.activeWallpaper ??
                        'Not applied yet — click Apply Wallpaper Now')}
                  </div>
                </div>
              </div>
            </div>

            {/* Background Live Auto-Refresh */}
            <div className="space-y-4 rounded-xl border border-[#3f4147]/50 bg-[#2b2d31] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-[#5865f2]" />
                  <div>
                    <div className="text-sm font-semibold text-[#f2f3f5]">
                      Background Live Auto-Refresh
                    </div>
                    <p className="text-xs text-[#949ba4]">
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
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    autoRefreshEnabled ? 'bg-[#23a55a]' : 'bg-[#80848e]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                      autoRefreshEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="grid gap-3 border-t border-[#3f4147]/50 pt-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#b5bac1]">
                    <Clock className="h-3.5 w-3.5 text-[#5865f2]" />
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
                          className={`rounded-lg border py-2 text-xs font-semibold transition ${
                            selected
                              ? 'border-[#5865f2] bg-[#5865f2]/20 text-[#dee0fc]'
                              : 'border-[#3f4147]/60 bg-[#1e1f22] text-[#b5bac1] hover:border-[#4e5058] hover:text-[#f2f3f5]'
                          }`}
                        >
                          {mins} min
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#b5bac1]">
                    <CloudSun className="h-3.5 w-3.5 text-[#5865f2]" />
                    Saved Weather City (optional)
                  </span>
                  <input
                    type="text"
                    value={weatherCity}
                    onChange={(e) => onUpdateDesktopSettings?.({ weatherCity: e.target.value })}
                    placeholder="e.g. Seattle, Zurich, Tokyo"
                    className="w-full rounded-lg border border-[#1f2023] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] placeholder:text-[#80848e] focus:border-[#5865f2] focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Launch at Windows Startup */}
            <div className="space-y-2 rounded-xl border border-[#3f4147]/50 bg-[#2b2d31] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Power className="mt-0.5 h-4 w-4 shrink-0 text-[#5865f2]" />
                  <div>
                    <div className="text-sm font-semibold text-[#f2f3f5]">
                      Launch at Windows Startup
                    </div>
                    <p className="text-xs text-[#949ba4]">
                      Restores your saved seed, palette, style &amp; city automatically when you
                      sign in to Windows.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={desktopInfo?.autostart ?? false}
                  disabled={infoLoading || autostartBusy || !desktopInfo}
                  onClick={() => void handleToggleAutostart()}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                    desktopInfo?.autostart ? 'bg-[#23a55a]' : 'bg-[#80848e]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                      desktopInfo?.autostart ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              {autostartError && <p className="text-xs text-[#f2787b]">{autostartError}</p>}
            </div>

            {/* System Tray Info */}
            <div className="flex items-start gap-2.5 rounded-xl border border-[#3f4147]/50 bg-[#2b2d31] px-4 py-3 text-xs text-[#b5bac1]">
              <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-[#5865f2]" />
              <span>
                Closing this window minimizes Atmos Wallpaper quietly to the{' '}
                <strong className="text-[#f2f3f5]">Windows System Tray</strong> so auto-refresh
                keeps running in the background. Right-click the tray icon anytime to{' '}
                <strong className="text-[#f2f3f5]">Open</strong>,{' '}
                <strong className="text-[#f2f3f5]">Apply Wallpaper Now</strong>, or{' '}
                <strong className="text-[#f2f3f5]">Quit</strong>.
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Web / GitHub Pages mode: Direct Windows App download + Option A headless CLI
  const latestReleaseUrl = 'https://github.com/neunreg/atmos-procedual-wallpaper/releases/latest';
  const quickInstallCommand =
    '$r = Invoke-RestMethod "https://api.github.com/repos/neunreg/atmos-procedual-wallpaper/releases/latest"; $a = $r.assets | Where-Object { $_.name -like "*-setup.exe" } | Select-Object -First 1; $out = "$env:TEMP\\$($a.name)"; Invoke-WebRequest $a.browser_download_url -OutFile $out; Start-Process $out';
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#1f2023] bg-[#313338] text-[#f2f3f5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1f2023] bg-[#2b2d31] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5865f2] text-white shadow-sm">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[#f2f3f5]">
                  Live Time &amp; Weather Auto-Sync
                </h2>
                <span className="rounded-full bg-[#23a55a]/18 px-2.5 py-0.5 text-xs font-semibold text-[#46c97d] ring-1 ring-[#23a55a]/35">
                  0 MB Idle RAM
                </span>
              </div>
              <p className="text-sm text-[#949ba4]">
                Keep your exact scene synced to your local clock &amp; weather via Windows Task
                Scheduler
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-[#949ba4] transition hover:bg-[#383a40] hover:text-[#f2f3f5]"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[76vh] space-y-4 overflow-y-auto px-6 py-5">
          {/* Recommended: Standalone Windows Desktop App Download */}
          <div className="space-y-3 rounded-xl border border-[#5865f2]/45 bg-[#2b2d31] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold tracking-wider text-[#99a2ff] uppercase">
                    Recommended — Standalone Windows App
                  </span>
                  <span className="rounded-full bg-[#5865f2]/20 px-2 py-0.5 text-[11px] font-semibold text-[#dee0fc] ring-1 ring-[#5865f2]/40">
                    ~3 MB · No Admin Required
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#b5bac1]">
                  1-click desktop apply, quiet Windows System Tray, automatic live time &amp;
                  weather refresh, and launch at Windows startup.
                </p>
              </div>
              <a
                href={latestReleaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-[#23a55a] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1a8245]"
              >
                <Download className="h-4 w-4" />
                Download for Windows (.exe)
              </a>
            </div>

            <div className="rounded-lg border border-[#1f2023] bg-[#1e1f22] p-3 font-mono text-xs text-[#949ba4]">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-sans text-[#949ba4]">
                  <Terminal className="h-3.5 w-3.5" />
                  Or install in 1 line via PowerShell
                </span>
                <button
                  onClick={() => void handleCopy('ps-install', quickInstallCommand)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#383a40] px-2.5 py-1 font-sans text-xs font-medium text-[#f2f3f5] transition hover:bg-[#4e5058]"
                >
                  {copiedId === 'ps-install' ? (
                    <Check className="h-3.5 w-3.5 text-[#23a55a]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'ps-install' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="line-clamp-2 break-all text-[#dee0fc]">{quickInstallCommand}</div>
            </div>
          </div>

          {/* Step 1: Download config.json */}
          <div className="space-y-3.5 rounded-xl border border-[#3f4147]/50 bg-[#2b2d31] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold tracking-wider text-[#99a2ff] uppercase">
                  Step 1 — Save your exact scene config
                </span>
                <p className="mt-1 text-xs text-[#949ba4]">
                  Preserves seed{' '}
                  <code className="rounded bg-[#1e1f22] px-1.5 py-0.5 font-mono text-[#dee0fc]">
                    {activeConfig.seed}
                  </code>
                  , style{' '}
                  <code className="rounded bg-[#1e1f22] px-1.5 py-0.5 font-mono text-[#dee0fc]">
                    {activeConfig.style}
                  </code>
                  , and palette{' '}
                  <code className="rounded bg-[#1e1f22] px-1.5 py-0.5 font-mono text-[#dee0fc]">
                    {activeConfig.paletteId}
                  </code>
                  .
                </p>
              </div>
              <button
                onClick={handleDownloadConfig}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold text-white transition ${
                  downloadedConfig
                    ? 'bg-[#23a55a] hover:bg-[#1a8245]'
                    : 'bg-[#5865f2] hover:bg-[#4752c4]'
                }`}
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
                <span className="flex items-center gap-1.5 text-xs text-[#b5bac1]">
                  <CloudSun className="h-3.5 w-3.5 text-[#5865f2]" />
                  Weather City (optional)
                </span>
                <input
                  type="text"
                  value={cityOverride}
                  onChange={(e) => setCityOverride(e.target.value)}
                  placeholder="e.g. Seattle, Zurich, Tokyo"
                  className="w-full rounded-lg border border-[#1f2023] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] placeholder:text-[#80848e] focus:border-[#5865f2] focus:outline-none"
                />
              </label>

              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="flex items-center gap-2 text-xs text-[#dbdee1]">
                  <input
                    type="checkbox"
                    checked={syncTime}
                    onChange={(e) => setSyncTime(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#5865f2]"
                  />
                  <Clock className="h-3.5 w-3.5 text-[#5865f2]" />
                  Sync local time of day automatically
                </label>
                <label className="flex items-center gap-2 text-xs text-[#dbdee1]">
                  <input
                    type="checkbox"
                    checked={syncWeather}
                    onChange={(e) => setSyncWeather(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#5865f2]"
                  />
                  <CloudSun className="h-3.5 w-3.5 text-[#5865f2]" />
                  Sync live Open-Meteo weather (offline fallback)
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1f2023] bg-[#1e1f22] px-3 py-2 text-xs text-[#949ba4]">
              <span>
                Drop the downloaded file at{' '}
                <code className="font-mono text-[#dee0fc]">{configTargetPath}</code>
              </span>
              <button
                onClick={() => void handleCopy('path', configTargetPath)}
                className="inline-flex items-center gap-1 rounded-md bg-[#383a40] px-2.5 py-1 text-xs font-medium text-[#f2f3f5] transition hover:bg-[#4e5058]"
              >
                {copiedId === 'path' ? (
                  <Check className="h-3.5 w-3.5 text-[#23a55a]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedId === 'path' ? 'Copied' : 'Copy Path'}
              </button>
            </div>
          </div>

          {/* Step 2: Test & Install Scheduled Task */}
          <div className="space-y-3.5 rounded-xl border border-[#3f4147]/50 bg-[#2b2d31] p-4">
            <span className="text-xs font-semibold tracking-wider text-[#99a2ff] uppercase">
              Step 2 — Test once &amp; enable 20-minute background sync
            </span>

            {/* Command 1: Test immediately */}
            <div className="rounded-lg border border-[#1f2023] bg-[#1e1f22] p-3 font-mono text-xs text-[#949ba4]">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-sans text-[#949ba4]">
                  <Terminal className="h-3.5 w-3.5" />
                  Test immediately (renders &amp; applies now)
                </span>
                <button
                  onClick={() => void handleCopy('test', testCommand)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#383a40] px-2.5 py-1 font-sans text-xs font-medium text-[#f2f3f5] transition hover:bg-[#4e5058]"
                >
                  {copiedId === 'test' ? (
                    <Check className="h-3.5 w-3.5 text-[#23a55a]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'test' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="break-all text-[#dee0fc]">{testCommand}</div>
            </div>

            {/* Command 2: Install Windows Scheduled Task */}
            <div className="rounded-lg border border-[#1f2023] bg-[#1e1f22] p-3 font-mono text-xs text-[#949ba4]">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-sans text-[#949ba4]">
                  <Terminal className="h-3.5 w-3.5" />
                  Install hidden 20-minute Windows Scheduled Task
                </span>
                <button
                  onClick={() => void handleCopy('install', installCommand)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#383a40] px-2.5 py-1 font-sans text-xs font-medium text-[#f2f3f5] transition hover:bg-[#4e5058]"
                >
                  {copiedId === 'install' ? (
                    <Check className="h-3.5 w-3.5 text-[#23a55a]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'install' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="break-all text-[#dee0fc]">{installCommand}</div>
            </div>

            {/* Zero-bloat highlights */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-lg border border-[#23a55a]/30 bg-[#23a55a]/10 px-3 py-2.5 text-xs text-[#dbdee1]">
                <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#46c97d]" />
                <span>
                  <strong className="text-[#f2f3f5]">0 MB idle RAM:</strong> Runs silently for ~0.5s
                  every 20 min, skips if unchanged, then exits completely.
                </span>
              </div>
              <div className="flex items-start gap-2.5 rounded-lg border border-[#5865f2]/35 bg-[#5865f2]/10 px-3 py-2.5 text-xs text-[#dbdee1]">
                <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#99a2ff]" />
                <span>
                  <strong className="text-[#f2f3f5]">Zero disk bloat:</strong> Auto-deletes the
                  previous image via 2-slot ping-pong overwrite (only 1 PNG ever kept).
                </span>
              </div>
            </div>
          </div>

          {/* Quick Static Export Fallback */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3f4147]/50 bg-[#2b2d31] px-4 py-3">
            <div>
              <p className="text-sm font-medium text-[#f2f3f5]">Just want a static image?</p>
              <p className="text-xs text-[#949ba4]">
                Export your current frame as a crisp full-resolution PNG.
              </p>
            </div>
            <button
              onClick={() => void onDownloadCurrentPng()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#383a40] px-3.5 py-2 text-sm font-medium text-[#f2f3f5] transition hover:bg-[#4e5058]"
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

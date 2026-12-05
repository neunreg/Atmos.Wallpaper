import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { MonitorFitMode, MultiMonitorLayout } from '../types/scene';

export interface DesktopInfo {
  dataDir: string;
  activeWallpaper: string | null;
  autostart: boolean;
}

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  downloadUrl: string | null;
  fileName: string | null;
}

const LATEST_RELEASE_API = 'https://api.github.com/repos/neunreg/Atmos.Wallpaper/releases/latest';

/**
 * Compares two semver strings (with optional leading "v") and returns true if `latest` > `current`.
 */
export function isNewerVersion(current: string, latest: string): boolean {
  const parse = (v: string): [number, number, number] => {
    const clean = v.trim().replace(/^v/i, '').split('-')[0];
    const parts = clean.split('.').map((n) => Number.parseInt(n, 10) || 0);
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
  };
  const [cMaj, cMin, cPat] = parse(current);
  const [lMaj, lMin, lPat] = parse(latest);
  if (lMaj !== cMaj) return lMaj > cMaj;
  if (lMin !== cMin) return lMin > cMin;
  return lPat > cPat;
}

/**
 * Returns true when running inside the Tauri v2 desktop runtime,
 * and false in a standard web browser (e.g. GitHub Pages).
 */
export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Rasterizes the given SVG on the native Rust backend and applies it directly
 * to the Windows desktop wallpaper (ping-pong overwrite, auto-deleting old PNGs).
 */
export async function applyWallpaperDesktop(
  svg: string,
  width: number,
  height: number,
  fitMode: MonitorFitMode = 'fill',
): Promise<string> {
  if (!isDesktopApp()) {
    throw new Error(
      'Desktop wallpaper apply is only available in the Atmos Wallpaper desktop app.',
    );
  }
  return invoke<string>('apply_wallpaper_svg', { svg, width, height, fitMode });
}

/**
 * Retrieves connected monitor layout and virtual desktop dimensions.
 * Returns null in web browser mode.
 */
export async function getMonitors(): Promise<MultiMonitorLayout | null> {
  if (!isDesktopApp()) return null;
  return invoke<MultiMonitorLayout>('get_monitors');
}

/**
 * Retrieves desktop app storage paths, active wallpaper path, and Windows startup state.
 * Returns null in web browser mode.
 */
export async function getDesktopInfo(): Promise<DesktopInfo | null> {
  if (!isDesktopApp()) return null;
  return invoke<DesktopInfo>('get_desktop_info');
}

/**
 * Enables or disables launching Atmos Wallpaper automatically at Windows startup.
 */
export async function setDesktopAutostart(enabled: boolean): Promise<boolean> {
  if (!isDesktopApp()) return false;
  return invoke<boolean>('set_autostart', { enabled });
}

/**
 * Subscribes to the system tray "Apply Wallpaper Now" event.
 * Returns an unlisten function (no-op in web browser mode).
 */
export async function onTrayApplyNow(handler: () => void): Promise<() => void> {
  if (!isDesktopApp()) {
    return () => {};
  }
  const unlisten = await listen('tray-apply-now', () => {
    handler();
  });
  return unlisten;
}

/**
 * Returns the running Tauri desktop app version (e.g. "0.6.0"), or null in web mode.
 */
export async function getAppVersion(): Promise<string | null> {
  if (!isDesktopApp()) return null;
  return invoke<string>('get_app_version');
}

/**
 * Checks GitHub Releases for a newer version of Atmos Wallpaper.
 */
export async function checkForAppUpdate(): Promise<AppUpdateInfo | null> {
  if (!isDesktopApp()) return null;

  const currentVersion = await invoke<string>('get_app_version');
  const res = await fetch(LATEST_RELEASE_API, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) {
    throw new Error(`Update check failed (${res.status})`);
  }

  const data = (await res.json()) as {
    tag_name?: string;
    html_url?: string;
    assets?: Array<{ name: string; browser_download_url: string }>;
  };

  const latestVersion = (data.tag_name ?? currentVersion).replace(/^v/i, '');
  const hasUpdate = isNewerVersion(currentVersion, latestVersion);
  const exeAsset =
    data.assets?.find((a) => a.name.toLowerCase().endsWith('-setup.exe')) ??
    data.assets?.find((a) => a.name.toLowerCase().endsWith('.exe')) ??
    data.assets?.find((a) => a.name.toLowerCase().endsWith('.msi')) ??
    null;

  return {
    currentVersion,
    latestVersion,
    hasUpdate,
    releaseUrl: data.html_url ?? 'https://github.com/neunreg/Atmos.Wallpaper/releases/latest',
    downloadUrl: exeAsset?.browser_download_url ?? null,
    fileName: exeAsset?.name ?? null,
  };
}

/**
 * Downloads the official Windows installer to %TEMP%, launches it, and exits the running app cleanly.
 */
export async function installAppUpdate(downloadUrl: string, fileName: string): Promise<void> {
  if (!isDesktopApp()) {
    throw new Error('In-app updates are only available in the Atmos Wallpaper desktop app.');
  }
  await invoke('install_app_update', { downloadUrl, fileName });
}

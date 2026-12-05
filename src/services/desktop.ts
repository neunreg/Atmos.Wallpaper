import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { MonitorFitMode, MultiMonitorLayout } from '../types/scene';

export interface DesktopInfo {
  dataDir: string;
  activeWallpaper: string | null;
  autostart: boolean;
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

import { useState } from 'react';
import { Check, Copy, Download, Monitor, Terminal, X } from 'lucide-react';
import { downloadTextFile, generateWindowsApplyScript } from '../utils/export';

interface WindowsHelperModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadCurrentPng: () => Promise<void>;
}

export function WindowsHelperModal({
  isOpen,
  onClose,
  onDownloadCurrentPng,
}: WindowsHelperModalProps) {
  const [wallpaperFolder, setWallpaperFolder] = useState('$env:USERPROFILE\\Downloads');
  const [enableDailyRotation, setEnableDailyRotation] = useState(true);
  const [rotationHour, setRotationHour] = useState(8);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const script = generateWindowsApplyScript({
    wallpaperFolder,
    enableDailyRotation,
    rotationHour,
  });

  const oneLiner = `powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\\Downloads\\apply-ridgecraft-wallpaper.ps1"`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(oneLiner);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadScript = () => {
    downloadTextFile(
      'apply-ridgecraft-wallpaper.ps1',
      script,
      'text/plain;charset=utf-8',
    );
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
        <div className="flex items-center justify-between border-b border-white/12 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500/18 text-amber-300 ring-1 ring-amber-400/30">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Windows Auto-Apply & Daily Rotation
              </h2>
              <p className="text-sm text-zinc-300/80">
                Apply your RidgeCraft wallpaper directly to your Windows desktop via PowerShell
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

        <div className="max-h-[75vh] space-y-5 overflow-y-auto px-6 py-5">
          {/* Step 1 */}
          <div className="acrylic-surface rounded-2xl p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wider text-amber-300 uppercase">
                Step 1 — Export your wallpaper
              </span>
              <button
                onClick={() => void onDownloadCurrentPng()}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                <Download className="h-4 w-4" />
                Download Current PNG
              </button>
            </div>
            <p className="text-sm text-zinc-300">
              Save one or more <code className="text-amber-200">ridgecraft-*.png</code> wallpapers
              into your chosen folder.
            </p>
          </div>

          {/* Step 2 */}
          <div className="acrylic-surface space-y-4 rounded-2xl p-4">
            <span className="text-xs font-semibold tracking-wider text-amber-300 uppercase">
              Step 2 — Configure & download helper script
            </span>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-sm text-zinc-300">Wallpaper Folder</span>
                <input
                  type="text"
                  value={wallpaperFolder}
                  onChange={(e) => setWallpaperFolder(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3.5 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm text-zinc-300">Daily Rotation Hour</span>
                <div className="flex items-center gap-3 pt-1.5">
                  <input
                    type="checkbox"
                    checked={enableDailyRotation}
                    onChange={(e) => setEnableDailyRotation(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-500"
                  />
                  <span className="text-sm text-zinc-200">Task Scheduler snippet</span>
                  {enableDailyRotation && (
                    <select
                      value={rotationHour}
                      onChange={(e) => setRotationHour(Number(e.target.value))}
                      className="ml-auto rounded-xl border border-white/12 bg-zinc-900/90 px-2.5 py-1.5 text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}:00
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                onClick={handleDownloadScript}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/16"
              >
                <Download className="h-4 w-4" />
                Download apply-ridgecraft-wallpaper.ps1
              </button>
              <button
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-black/30 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-white/25 hover:text-white"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copied ? 'Command Copied!' : 'Copy Run Command'}
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/45 p-3.5 font-mono text-xs text-zinc-200">
              <div className="mb-1.5 flex items-center gap-1.5 text-zinc-400">
                <Terminal className="h-3.5 w-3.5" />
                PowerShell quick-run
              </div>
              <div className="break-all text-amber-200">{oneLiner}</div>
            </div>
          </div>

          {/* Phase 2 Roadmap Note */}
          <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-3.5 text-sm text-amber-100/90">
            <strong>Phase 2 Desktop App Ready:</strong> RidgeCraft&apos;s pure SVG engine is
            decoupled from the browser so it can be wrapped in <strong>Tauri</strong> for 1-click
            native system-tray wallpaper updates without PowerShell.
          </div>
        </div>
      </div>
    </div>
  );
}

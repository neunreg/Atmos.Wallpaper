import { useMemo } from 'react';
import type { GeneratedWallpaper } from '../engine/generator';

interface WallpaperCanvasProps {
  wallpaper: GeneratedWallpaper;
  zenMode: boolean;
  onExitZen: () => void;
}

export function WallpaperCanvas({ wallpaper, zenMode, onExitZen }: WallpaperCanvasProps) {
  const aspectRatio = wallpaper.width / wallpaper.height;
  const isPortrait = aspectRatio < 1;
  const isExtremeUltrawide = aspectRatio > 2.5;
  const isFullBleed = !isPortrait && !isExtremeUltrawide;

  const backdropUrl = useMemo(() => {
    if (isFullBleed) return null;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(wallpaper.svg)}`;
  }, [isFullBleed, wallpaper.svg]);

  return (
    <div
      className="fixed inset-0 flex h-screen w-screen items-center justify-center overflow-hidden bg-zinc-950"
      onClick={() => {
        if (zenMode) onExitZen();
      }}
    >
      {/* Rich atmospheric backdrop behind portrait or extreme-ultrawide ratios */}
      <div
        className="pointer-events-none absolute inset-0 transition-colors duration-700"
        style={{
          background: `linear-gradient(180deg, ${wallpaper.palette.skyTop} 0%, ${wallpaper.palette.skyMid} 42%, ${wallpaper.palette.skyHorizon} 72%, ${wallpaper.palette.ridges[5]} 100%)`,
        }}
      />

      {backdropUrl && (
        <img
          src={backdropUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-3xl"
        />
      )}

      {/* Primary Live Wallpaper Stage */}
      {isFullBleed ? (
        <div
          className="relative flex items-center justify-center"
          style={{
            aspectRatio: `${wallpaper.width} / ${wallpaper.height}`,
            minWidth: '100vw',
            minHeight: '100vh',
          }}
        >
          <div
            className="h-full w-full [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: wallpaper.svg }}
          />
        </div>
      ) : (
        <div
          className={`relative z-10 overflow-hidden transition-all duration-300 ${
            zenMode
              ? 'max-h-screen max-w-screen'
              : isPortrait
                ? 'h-[calc(100vh-3.5rem)] max-w-[92vw] rounded-3xl border border-white/15 shadow-[0_28px_80px_rgba(0,0,0,0.72)]'
                : 'w-[calc(100vw-3rem)] max-h-[calc(100vh-5rem)] rounded-3xl border border-white/15 shadow-[0_28px_80px_rgba(0,0,0,0.72)]'
          }`}
          style={{
            aspectRatio: `${wallpaper.width} / ${wallpaper.height}`,
          }}
        >
          <div
            className="h-full w-full [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: wallpaper.svg }}
          />
        </div>
      )}

      {zenMode && (
        <div className="acrylic-pill pointer-events-none fixed bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-full px-5 py-2.5 text-sm text-zinc-100">
          Desktop Preview — press{' '}
          <kbd className="rounded-md bg-white/15 px-2 py-0.5 font-mono text-xs text-amber-200">
            H
          </kbd>{' '}
          or click anywhere to return
        </div>
      )}
    </div>
  );
}

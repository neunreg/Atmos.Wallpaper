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
    if (zenMode && isFullBleed) return null;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(wallpaper.svg)}`;
  }, [zenMode, isFullBleed, wallpaper.svg]);

  return (
    <div
      className={
        zenMode
          ? 'fixed inset-0 z-50 flex h-screen w-screen items-center justify-center overflow-hidden bg-[#111214]'
          : 'relative flex h-full w-full items-center justify-center overflow-hidden bg-[#1a1b1e] p-4 sm:p-6'
      }
      onClick={() => {
        if (zenMode) onExitZen();
      }}
    >
      {/* Subtle atmospheric backdrop behind the framed wallpaper or non-full-bleed zen preview */}
      {backdropUrl && (
        <>
          <div
            className="pointer-events-none absolute inset-0 opacity-20 transition-colors duration-700"
            style={{
              background: `linear-gradient(180deg, ${wallpaper.palette.skyTop} 0%, ${wallpaper.palette.skyMid} 42%, ${wallpaper.palette.skyHorizon} 72%, ${wallpaper.palette.ridges[5]} 100%)`,
            }}
          />
          <img
            src={backdropUrl}
            alt=""
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover blur-3xl ${
              zenMode ? 'opacity-40' : 'opacity-20'
            }`}
          />
        </>
      )}

      {/* Primary Live Wallpaper Stage */}
      {zenMode ? (
        isFullBleed ? (
          <div
            className="relative z-10 flex items-center justify-center"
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
            className="relative z-10 flex h-full w-full items-center justify-center"
            style={{ containerType: 'size' }}
          >
            <div
              className="max-h-full max-w-full overflow-hidden"
              style={{
                aspectRatio: `${wallpaper.width} / ${wallpaper.height}`,
                width: `min(100cqw, calc(100cqh * ${aspectRatio}))`,
                height: `min(100cqh, calc(100cqw / ${aspectRatio}))`,
              }}
            >
              <div
                className="h-full w-full [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: wallpaper.svg }}
              />
            </div>
          </div>
        )
      ) : (
        <div
          className="relative z-10 flex h-full w-full items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="max-h-full max-w-full overflow-hidden rounded-xl border border-white/8 shadow-2xl"
            style={{
              aspectRatio: `${wallpaper.width} / ${wallpaper.height}`,
              width: `min(100cqw, calc(100cqh * ${aspectRatio}))`,
              height: `min(100cqh, calc(100cqw / ${aspectRatio}))`,
            }}
          >
            <div
              className="h-full w-full [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
              dangerouslySetInnerHTML={{ __html: wallpaper.svg }}
            />
          </div>
        </div>
      )}

      {zenMode && (
        <div className="pointer-events-none fixed bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-full border border-white/10 bg-[#111214]/90 px-5 py-2.5 text-sm text-[#f2f3f5] shadow-2xl backdrop-blur-md">
          Desktop Preview — press{' '}
          <kbd className="rounded-md bg-[#5865f2] px-2 py-0.5 font-mono text-xs font-semibold text-white">
            H
          </kbd>{' '}
          or click anywhere to return
        </div>
      )}
    </div>
  );
}

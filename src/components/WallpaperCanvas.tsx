import type { GeneratedWallpaper } from '../engine/generator';

interface WallpaperCanvasProps {
  wallpaper: GeneratedWallpaper;
  zenMode: boolean;
  onExitZen: () => void;
}

export function WallpaperCanvas({ wallpaper, zenMode, onExitZen }: WallpaperCanvasProps) {
  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-zinc-950"
      onClick={() => {
        if (zenMode) onExitZen();
      }}
    >
      {/* Subtle ambient glow behind the wallpaper frame */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35 blur-3xl transition-colors duration-700"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${wallpaper.palette.skyHorizon}55, ${wallpaper.palette.skyTop}22 60%, transparent 85%)`,
        }}
      />

      {/* Crisp SVG stage */}
      <div
        className={`relative transition-all duration-300 ${
          zenMode
            ? 'h-full w-full'
            : 'max-h-[calc(100vh-3.5rem)] max-w-[calc(100%-2rem)] overflow-hidden rounded-2xl border border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.75)]'
        }`}
        style={
          zenMode
            ? undefined
            : {
                aspectRatio: `${wallpaper.width} / ${wallpaper.height}`,
                width: wallpaper.width >= wallpaper.height ? '100%' : 'auto',
                height: wallpaper.width < wallpaper.height ? '100%' : 'auto',
              }
        }
      >
        <div
          className="h-full w-full [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: wallpaper.svg }}
        />
      </div>

      {zenMode && (
        <div className="pointer-events-none fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-zinc-950/75 px-4 py-1.5 text-xs text-zinc-200 backdrop-blur-md">
          Desktop Preview — press <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono">H</kbd>{' '}
          or click anywhere to return
        </div>
      )}
    </div>
  );
}

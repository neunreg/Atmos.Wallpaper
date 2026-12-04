import { Bookmark, Trash2, X } from 'lucide-react';
import { generateWallpaperSvg } from '../engine/generator';
import type { SavedScene, SceneConfig } from '../types/scene';

interface FavoritesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  favorites: SavedScene[];
  onLoad: (config: SceneConfig) => void;
  onDelete: (id: string) => void;
}

export function FavoritesDrawer({
  isOpen,
  onClose,
  favorites,
  onLoad,
  onDelete,
}: FavoritesDrawerProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold">Saved Wallpapers ({favorites.length})</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Close favorites"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {favorites.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 p-6 text-center">
              <Bookmark className="mb-2 h-6 w-6 text-zinc-600" />
              <p className="text-sm font-medium text-zinc-300">No saved scenes yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Click the Save button in the toolbar to bookmark your favorite seeds and palettes.
              </p>
            </div>
          ) : (
            favorites.map((item) => {
              const thumb = generateWallpaperSvg(item.config, { width: 480, height: 270 });
              return (
                <div
                  key={item.id}
                  className="group overflow-hidden rounded-xl border border-white/10 bg-zinc-900/80 transition hover:border-amber-500/40"
                >
                  <button
                    onClick={() => {
                      onLoad(item.config);
                      onClose();
                    }}
                    className="block w-full text-left"
                  >
                    <div
                      className="aspect-video w-full overflow-hidden [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
                      dangerouslySetInnerHTML={{ __html: thumb.svg }}
                    />
                  </button>
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <div>
                      <div className="text-xs font-medium text-zinc-100">{item.name}</div>
                      <div className="text-[11px] text-zinc-500">
                        {item.config.paletteId} · {item.config.weather} · {item.config.landmark}
                      </div>
                    </div>
                    <button
                      onClick={() => onDelete(item.id)}
                      className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-red-500/15 hover:text-red-400"
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

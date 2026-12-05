import { memo, useCallback, useMemo } from 'react';
import { Bookmark, Trash2, X } from 'lucide-react';
import { generateWallpaperSvg } from '../engine/generator';
import type { SavedScene, SceneConfig } from '../types/scene';
import { WALLPAPER_STYLES } from '../types/scene';

interface FavoritesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  favorites: SavedScene[];
  onLoad: (config: SceneConfig) => void;
  onDelete: (id: string) => void;
}

interface FavoriteCardProps {
  item: SavedScene;
  onSelect: (config: SceneConfig) => void;
  onDelete: (id: string) => void;
}

const FavoriteCard = memo(function FavoriteCard({ item, onSelect, onDelete }: FavoriteCardProps) {
  const thumb = useMemo(
    () => generateWallpaperSvg(item.config, { width: 480, height: 270 }),
    [item.config],
  );
  const thumbUrl = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(thumb.svg)}`,
    [thumb.svg],
  );
  const styleLabel =
    WALLPAPER_STYLES.find((s) => s.id === item.config.style)?.name ?? 'Firewatch Lookout';

  return (
    <div className="acrylic-surface group overflow-hidden rounded-2xl transition hover:border-amber-400/45">
      <button onClick={() => onSelect(item.config)} className="block w-full text-left">
        <div className="aspect-video w-full overflow-hidden">
          <img src={thumbUrl} alt={item.name} className="block h-full w-full object-cover" />
        </div>
      </button>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-zinc-100">{item.name}</div>
          <div className="mt-0.5 truncate text-xs text-zinc-400">
            {styleLabel} · {item.config.paletteId} · {item.config.weather}
          </div>
        </div>
        <button
          onClick={() => onDelete(item.id)}
          className="shrink-0 rounded-xl p-2 text-zinc-400 transition hover:bg-red-500/15 hover:text-red-300"
          aria-label={`Delete ${item.name}`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
});

export function FavoritesDrawer({
  isOpen,
  onClose,
  favorites,
  onLoad,
  onDelete,
}: FavoritesDrawerProps) {
  const handleSelect = useCallback(
    (config: SceneConfig) => {
      onLoad(config);
      onClose();
    },
    [onLoad, onClose],
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="acrylic-panel flex h-full w-full max-w-md flex-col overflow-hidden rounded-3xl text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/12 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Bookmark className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-semibold">Saved Wallpapers ({favorites.length})</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-zinc-300 transition hover:bg-white/10 hover:text-white"
            aria-label="Close favorites"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {favorites.length === 0 ? (
            <div className="acrylic-surface flex h-56 flex-col items-center justify-center rounded-2xl border-dashed p-6 text-center">
              <Bookmark className="mb-3 h-7 w-7 text-zinc-500" />
              <p className="text-base font-medium text-zinc-200">No saved scenes yet</p>
              <p className="mt-1.5 text-sm text-zinc-400">
                Click the Save button in the dock to bookmark your favorite seeds and palettes.
              </p>
            </div>
          ) : (
            favorites.map((item) => (
              <FavoriteCard key={item.id} item={item} onSelect={handleSelect} onDelete={onDelete} />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

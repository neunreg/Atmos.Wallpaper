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
    <div className="group overflow-hidden rounded-xl border border-[#3f4147]/60 bg-[#1e1f22] transition hover:border-[#5865f2]">
      <button onClick={() => onSelect(item.config)} className="block w-full text-left">
        <div className="aspect-video w-full overflow-hidden bg-[#111214]">
          <img src={thumbUrl} alt={item.name} className="block h-full w-full object-cover" />
        </div>
      </button>
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-[#f2f3f5]">{item.name}</div>
          <div className="mt-0.5 truncate text-xs text-[#949ba4]">
            {styleLabel} · {item.config.paletteId} · {item.config.weather}
          </div>
        </div>
        <button
          onClick={() => onDelete(item.id)}
          className="shrink-0 rounded-lg p-2 text-[#949ba4] transition hover:bg-[#da373c]/15 hover:text-[#f2787b]"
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
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65" onClick={onClose}>
      <div
        className="flex h-full w-full max-w-md flex-col overflow-hidden border-l border-[#1f2023] bg-[#2b2d31] text-[#f2f3f5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1f2023] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Bookmark className="h-5 w-5 text-[#5865f2]" />
            <h2 className="text-base font-semibold text-[#f2f3f5]">
              Saved Wallpapers ({favorites.length})
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-[#949ba4] transition hover:bg-[#383a40] hover:text-[#f2f3f5]"
            aria-label="Close favorites"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {favorites.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-[#3f4147]/70 bg-[#1e1f22] p-6 text-center">
              <Bookmark className="mb-3 h-7 w-7 text-[#5865f2]" />
              <p className="text-base font-medium text-[#f2f3f5]">No saved scenes yet</p>
              <p className="mt-1.5 text-sm text-[#949ba4]">
                Click the Save button to bookmark your favorite seeds and palettes.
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

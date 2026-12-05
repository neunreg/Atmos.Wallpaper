import { Bookmark, Eye, Monitor } from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import { generateWallpaperSvg } from '../engine/generator';
import {
  DEFAULT_SCENE_CONFIG,
  WALLPAPER_STYLES,
  type PaletteId,
  type SceneConfig,
  type StyleDefinition,
  type WallpaperStyle,
} from '../types/scene';
import { AtmosLogo } from './AtmosLogo';

export interface StyleRailProps {
  activeStyle: WallpaperStyle;
  currentConfig: SceneConfig;
  favoritesCount: number;
  isDesktop: boolean;
  onSelectStyle: (style: WallpaperStyle, recommendedPalette: PaletteId) => void;
  onOpenFavorites: () => void;
  onOpenWindowsHelper: () => void;
  onEnterZen: () => void;
}

interface TooltipState {
  label: string;
  top: number;
}

interface StyleRailIconProps {
  styleDef: StyleDefinition;
  isActive: boolean;
  onSelect: (style: WallpaperStyle, recommendedPalette: PaletteId) => void;
  onShowTooltip: (label: string, el: HTMLElement) => void;
  onHideTooltip: () => void;
}

const StyleRailIcon = memo(function StyleRailIcon({
  styleDef,
  isActive,
  onSelect,
  onShowTooltip,
  onHideTooltip,
}: StyleRailIconProps) {
  const previewUrl = useMemo(() => {
    const previewConfig: SceneConfig = {
      ...DEFAULT_SCENE_CONFIG,
      style: styleDef.id,
      paletteId: styleDef.recommendedPalette,
      seed: 'shoshone-74',
      resolutionId: '1080p',
      grainIntensity: 0,
    };
    const { svg } = generateWallpaperSvg(previewConfig, { width: 96, height: 96 });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [styleDef.id, styleDef.recommendedPalette]);

  return (
    <div className="group relative flex w-full shrink-0 items-center justify-center">
      {/* Discord Left-Edge White Pill Indicator */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-1/2 w-1 -translate-y-1/2 rounded-r-full bg-[#f2f3f5] transition-all duration-200 ${
          isActive ? 'h-10' : 'h-0 group-hover:h-5'
        }`}
      />

      <button
        type="button"
        onClick={() => onSelect(styleDef.id, styleDef.recommendedPalette)}
        onMouseEnter={(e) => onShowTooltip(styleDef.name, e.currentTarget)}
        onMouseLeave={onHideTooltip}
        onFocus={(e) => onShowTooltip(styleDef.name, e.currentTarget)}
        onBlur={onHideTooltip}
        aria-label={styleDef.name}
        aria-pressed={isActive}
        className={`relative h-12 w-12 cursor-pointer overflow-hidden bg-[#313338] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2] ${
          isActive ? 'rounded-[14px] ring-2 ring-[#5865f2]' : 'rounded-[24px] hover:rounded-[14px]'
        }`}
      >
        <img
          src={previewUrl}
          alt={styleDef.name}
          className="h-full w-full object-cover"
          draggable={false}
        />
      </button>
    </div>
  );
});

export function StyleRail({
  activeStyle,
  favoritesCount,
  isDesktop,
  onSelectStyle,
  onOpenFavorites,
  onOpenWindowsHelper,
  onEnterZen,
}: StyleRailProps) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const showTooltip = useCallback((label: string, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
    });
  }, []);

  const hideTooltip = useCallback(() => {
    setTooltip(null);
  }, []);

  return (
    <nav
      aria-label="Wallpaper styles"
      className="relative z-30 flex h-full w-[72px] shrink-0 select-none flex-col items-center border-r border-[#141517] bg-[#1e1f22] py-3"
    >
      {/* Top Brand Squircle */}
      <div className="group relative flex w-full shrink-0 items-center justify-center">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-1/2 h-0 w-1 -translate-y-1/2 rounded-r-full bg-[#f2f3f5] transition-all duration-200 group-hover:h-5"
        />
        <button
          type="button"
          onMouseEnter={(e) => showTooltip('Atmos Wallpaper', e.currentTarget)}
          onMouseLeave={hideTooltip}
          onFocus={(e) => showTooltip('Atmos Wallpaper', e.currentTarget)}
          onBlur={hideTooltip}
          aria-label="Atmos Wallpaper"
          className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-[24px] bg-[#313338] transition-all duration-200 hover:rounded-[14px] hover:bg-[#5865f2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2]"
        >
          <AtmosLogo className="h-7 w-7" />
        </button>
      </div>

      {/* Separator */}
      <div className="my-2 h-[2px] w-8 shrink-0 rounded-full bg-[#35363c]" />

      {/* 8 Style Live Mini-Preview Icons */}
      <div
        onScroll={hideTooltip}
        className="no-scrollbar flex w-full flex-1 flex-col items-center gap-2 overflow-y-auto py-1"
      >
        {WALLPAPER_STYLES.map((styleDef) => (
          <StyleRailIcon
            key={styleDef.id}
            styleDef={styleDef}
            isActive={activeStyle === styleDef.id}
            onSelect={onSelectStyle}
            onShowTooltip={showTooltip}
            onHideTooltip={hideTooltip}
          />
        ))}
      </div>

      {/* Separator */}
      <div className="my-2 h-[2px] w-8 shrink-0 rounded-full bg-[#35363c]" />

      {/* Bottom Utility Icons */}
      <div className="flex w-full shrink-0 flex-col items-center gap-2">
        {/* Saved Gallery */}
        <div className="group relative flex w-full items-center justify-center">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1/2 h-0 w-1 -translate-y-1/2 rounded-r-full bg-[#f2f3f5] transition-all duration-200 group-hover:h-5"
          />
          <button
            type="button"
            onClick={onOpenFavorites}
            onMouseEnter={(e) =>
              showTooltip(
                favoritesCount > 0 ? `Saved Gallery (${favoritesCount})` : 'Saved Gallery',
                e.currentTarget,
              )
            }
            onMouseLeave={hideTooltip}
            onFocus={(e) =>
              showTooltip(
                favoritesCount > 0 ? `Saved Gallery (${favoritesCount})` : 'Saved Gallery',
                e.currentTarget,
              )
            }
            onBlur={hideTooltip}
            aria-label="Saved Gallery"
            className="relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-[24px] bg-[#313338] text-[#b5bac1] transition-all duration-200 hover:rounded-[14px] hover:bg-[#5865f2] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2]"
          >
            <Bookmark className="h-5 w-5" />
            {favoritesCount > 0 && (
              <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#da373c] px-1 text-[10px] font-bold leading-none text-white ring-[3px] ring-[#1e1f22]">
                {favoritesCount > 99 ? '99+' : favoritesCount}
              </span>
            )}
          </button>
        </div>

        {/* Tray & Auto / Download App */}
        <div className="group relative flex w-full items-center justify-center">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1/2 h-0 w-1 -translate-y-1/2 rounded-r-full bg-[#f2f3f5] transition-all duration-200 group-hover:h-5"
          />
          <button
            type="button"
            onClick={onOpenWindowsHelper}
            onMouseEnter={(e) =>
              showTooltip(isDesktop ? 'Tray & Auto-Sync' : 'Download Desktop App', e.currentTarget)
            }
            onMouseLeave={hideTooltip}
            onFocus={(e) =>
              showTooltip(isDesktop ? 'Tray & Auto-Sync' : 'Download Desktop App', e.currentTarget)
            }
            onBlur={hideTooltip}
            aria-label={isDesktop ? 'Tray & Auto-Sync' : 'Download Desktop App'}
            className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-[24px] bg-[#313338] text-[#23a55a] transition-all duration-200 hover:rounded-[14px] hover:bg-[#23a55a] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#23a55a]"
          >
            <Monitor className="h-5 w-5" />
          </button>
        </div>

        {/* Zen Fullscreen Preview */}
        <div className="group relative flex w-full items-center justify-center">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1/2 h-0 w-1 -translate-y-1/2 rounded-r-full bg-[#f2f3f5] transition-all duration-200 group-hover:h-5"
          />
          <button
            type="button"
            onClick={onEnterZen}
            onMouseEnter={(e) => showTooltip('Zen Fullscreen Preview', e.currentTarget)}
            onMouseLeave={hideTooltip}
            onFocus={(e) => showTooltip('Zen Fullscreen Preview', e.currentTarget)}
            onBlur={hideTooltip}
            aria-label="Zen Fullscreen Preview"
            className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-[24px] bg-[#313338] text-[#b5bac1] transition-all duration-200 hover:rounded-[14px] hover:bg-[#5865f2] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2]"
          >
            <Eye className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Floating Discord-style Tooltip (fixed outside overflow-y-auto so it never clips) */}
      {tooltip && (
        <div
          role="tooltip"
          style={{ top: `${tooltip.top}px` }}
          className="pointer-events-none fixed left-[78px] z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/5 bg-[#111214] px-3 py-1.5 text-xs font-semibold text-[#f2f3f5] shadow-xl"
        >
          {/* Left arrow triangle */}
          <span
            aria-hidden="true"
            className="absolute -left-[5px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-b border-l border-white/5 bg-[#111214]"
          />
          <span className="relative">{tooltip.label}</span>
        </div>
      )}
    </nav>
  );
}

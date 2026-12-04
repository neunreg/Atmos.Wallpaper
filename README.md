# RidgeCraft

**Procedural Firewatch-inspired desktop wallpaper studio** built with React, TypeScript, Tailwind CSS, and a resolution-independent SVG terrain engine.

Craft clean, atmospheric layered landscapes that adapt to the **time of day**, **live local weather**, and your exact monitor aspect ratio — from 1080p to 4K, 21:9 ultrawide, and 32:9 dual-monitor setups.

## Features

- **Procedural Layered SVG Engine** — Deterministic seeded fractal mountain ridges, clustered pine forest silhouettes, atmospheric valley mist, stylized clouds, starfields, and subtle poster film grain. Razor-sharp at any resolution.
- **Live Time-of-Day Lighting** — Smooth 24-hour atmospheric palette interpolation (dawn → midday → golden hour → Firewatch dusk → starry night) with optional real-clock sync.
- **Live Local Weather Sync** — Connects to the free, keyless [Open-Meteo](https://open-meteo.com/) API via geolocation or city search to reflect clear skies, mist, overcast clouds, rain, snow, or storms.
- **Interactive Scene & Palette Studio** — Switch between dynamic lighting and 7 curated Firewatch-style palettes, adjust hue shift, ridge count, forest density, mist, grain, and toggle landmarks (**Fire Lookout Watchtower** with glowing night window, **Alpine Cabin**, soaring birds).
- **Multi-Monitor & High-Res Export** — 1-click export to **PNG** (1080p, 1440p, 4K, 21:9, 32:9, Dual 1080p, Mobile) or infinite-resolution **SVG**.
- **Windows Auto-Apply & Daily Rotation** — Built-in helper generates an auditable PowerShell script (`apply-ridgecraft-wallpaper.ps1`) to set your Windows desktop wallpaper directly and optionally schedule daily rotation.
- **Shareable URLs & Local Gallery** — Every scene encodes into URL query parameters for easy bookmarking/sharing, plus a local favorites gallery.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Roll a new random world seed |
| `H` | Toggle clean full-screen desktop preview (Zen Mode) |
| `Esc` | Exit desktop preview |

## Getting Started

```bash
# Install dependencies
npm install

# Start the development server
npm run dev

# Run typecheck, lint, tests, and production build
npm run typecheck
npm run lint
npm test
npm run build
```

## Architecture & Phase 2 Desktop App Roadmap

RidgeCraft's procedural engine (`src/engine/`) is pure, zero-DOM TypeScript so it runs identically in the browser, Node/Vitest, and a future **Tauri** desktop wrapper.

- [x] **Phase 1 (Current):** Web Studio, live time-of-day & Open-Meteo weather sync, 4K/ultrawide PNG & SVG export, Windows PowerShell auto-apply helper, GitHub Actions CI + Pages deploy.
- [ ] **Phase 2:** Native Windows system-tray app via Tauri (`tauri-plugin-autostart` + native `SystemParametersInfoW` wallpaper updates every hour).
- [ ] **Phase 3:** Custom palette editor, multi-monitor split export, and animated WebM/Wallpaper Engine export.

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

MIT — see [LICENSE](LICENSE) for details.

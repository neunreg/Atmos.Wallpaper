<div align="center">

# Atmos Wallpaper

**Procedural desktop wallpaper studio with live time-of-day lighting, real-time weather, and a lightweight system tray app.**

[![Latest Release](https://img.shields.io/github/v/release/neunreg/atmos-procedual-wallpaper?label=Download%20Windows%20App&color=f59e0b&style=for-the-badge)](https://github.com/neunreg/atmos-procedual-wallpaper/releases/latest)
[![Live Web Studio](https://img.shields.io/badge/Try%20in%20Browser-GitHub%20Pages-2563eb?style=for-the-badge)](https://neunreg.github.io/atmos-procedual-wallpaper/)
[![CI](https://img.shields.io/github/actions/workflow/status/neunreg/atmos-procedual-wallpaper/ci.yml?label=CI&style=for-the-badge)](https://github.com/neunreg/atmos-procedual-wallpaper/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge)](LICENSE)

</div>

---

## Install on Windows (Recommended)

### Option 1 — 1-Click Installer (~3 MB, No Admin Required)

1. Go to the **[Latest Release](https://github.com/neunreg/atmos-procedual-wallpaper/releases/latest)** page.
2. Under **Assets**, download **`Atmos.Wallpaper_*_x64-setup.exe`** _(or `.msi` if you prefer standard Windows Installer)_.
3. Double-click the installer to install Atmos Wallpaper.
   > **Note on Windows SmartScreen:** Because Atmos Wallpaper is a free, unsigned open-source app, Windows Defender may show _"Windows protected your PC"_. Click **More info → Run anyway** to proceed.
4. Open **Atmos Wallpaper**, pick your favorite **style, seed, and color palette**, and click **Apply to Desktop**.
5. Click **Windows** in the bottom bar to turn on **Live Auto-Refresh** (time & weather) and **Launch at Windows Startup**.

### Option 2 — 1-Line PowerShell Quick Install

Paste this into PowerShell to download and launch the latest Windows installer automatically:

```powershell
$r = Invoke-RestMethod "https://api.github.com/repos/neunreg/atmos-procedual-wallpaper/releases/latest"
$a = $r.assets | Where-Object { $_.name -like "*-setup.exe" } | Select-Object -First 1
$out = "$env:TEMP\$($a.name)"; Invoke-WebRequest $a.browser_download_url -OutFile $out; Start-Process $out
```

### Option 3 — Try in Your Browser (Zero Install)

Open the live web version at **[neunreg.github.io/atmos-procedual-wallpaper](https://neunreg.github.io/atmos-procedual-wallpaper/)** to design scenes and export 4K / ultrawide PNG or SVG wallpapers.

---

## Why Atmos Wallpaper?

- **8 Procedural Styles:**
  - **Firewatch Lookout** — Layered alpine ridges, organic evergreens, 4-bay lattice watchtower, utility poles & winding valley river.
  - **Horizon Lake** — Giant sunset, smooth emerald hills, shimmering water reflection & solitary rowboat.
  - **Torii & Valley Bridge** — Misty cedar valleys, shrine gates, pagoda & arched bridge.
  - **Moonrise Skyline** — Giant glowing moon behind layered city towers & lit windows.
  - **Moonlit Windmill** — Cozy hilltop windmill, glowing cottage, tree swing & shooting star.
  - **Pixel Lighthouse** — Crisp retro pixel-art coastal beacon, dithered clouds & sea.
  - **Silk & Fluted Glass** — 3D layered silk ribbons, fluted prism slats & eclipse aura.
  - **ASCII Terminal** — Procedural monospace ASCII landscapes, live weather & CRT glow.
- **Live Time & Weather — Keeps Your Seed & Colors:** Automatically shifts lighting, sun/moon arc, stars, watchtower glow, and live local weather (via keyless [Open-Meteo](https://open-meteo.com/)) while preserving your exact seed and color palette.
- **Lightweight System Tray App:** Closing the window hides Atmos Wallpaper quietly in the Windows system tray. Right-click the tray icon anytime to **Open Atmos Wallpaper**, **Apply Wallpaper Now**, or **Quit Atmos Wallpaper**.
- **Zero Disk Bloat:** Uses a 2-slot ping-pong (`wallpaper-a.png` ↔ `wallpaper-b.png`) in `%LOCALAPPDATA%\AtmosWallpaper\` and **immediately deletes the previous image** — always only 1 PNG on disk.
- **Any Monitor Ratio:** Export or apply natively in 1080p, 1440p, 4K UHD, 21:9 Ultrawide, 32:9 Super Ultrawide, Dual 1080p, or Mobile.

---

## Keyboard Shortcuts

| Key     | Action                                        |
| ------- | --------------------------------------------- |
| `Space` | Roll a new random world seed                  |
| `H`     | Toggle full-screen desktop preview (Zen Mode) |
| `Esc`   | Exit desktop preview                          |

---

<details>
<summary><strong>For Developers: Build from Source & Publish Releases</strong></summary>

### Prerequisites

- [Node.js](https://nodejs.org/) 20+
- [Rust & Cargo](https://rustup.rs/) (required only for building the native Tauri desktop app)

### Local Development

```bash
git clone https://github.com/neunreg/atmos-procedual-wallpaper.git
cd atmos-procedual-wallpaper
npm install

# Run web studio in browser (http://localhost:5173)
npm run dev

# Run native Windows desktop app with system tray
npm run desktop:dev
```

### Build Standalone Windows Installers (`.exe` & `.msi`)

```bash
npm run desktop:build
```

Outputs are created in `src-tauri/target/release/bundle/nsis/` and `src-tauri/target/release/bundle/msi/`.

### Verification Checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

### Publish a New GitHub Release

Push a version tag matching `v*` to build and publish Windows installers automatically via GitHub Actions:

```bash
git tag v0.4.0
git push origin v0.4.0
```

</details>

## Contributing & License

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under the [MIT License](LICENSE).

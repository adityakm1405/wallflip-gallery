<!-- WallFlip Gallery repository README -->

<div align="center">
  <img src="src-tauri/icons/icon.png" width="76" alt="WallFlip app icon" />
  <h1>WallFlip Gallery</h1>
  <p><strong>Your wallpaper collection, in motion.</strong></p>
  <p>A lightweight Windows 11 wallpaper switcher with a full-screen animated gallery, expressive layouts and seamless desktop transitions.</p>
  <p>
    <a href="https://github.com/adityakm1405/wallflip-gallery/releases/latest"><img src="https://img.shields.io/github/v/release/adityakm1405/wallflip-gallery?style=for-the-badge&label=LATEST%20RELEASE" alt="Latest release" /></a>
    <a href="https://github.com/adityakm1405/wallflip-gallery/actions/workflows/build-windows.yml"><img src="https://img.shields.io/github/actions/workflow/status/adityakm1405/wallflip-gallery/build-windows.yml?branch=main&style=for-the-badge&label=WINDOWS%20BUILD" alt="Windows build status" /></a>
    <a href="https://github.com/adityakm1405/wallflip-gallery/blob/main/LICENSE"><img src="https://img.shields.io/github/license/adityakm1405/wallflip-gallery?style=for-the-badge" alt="License" /></a>
  </p>
  <p>
    <a href="https://github.com/adityakm1405/wallflip-gallery/releases/latest">Download</a> ·
    <a href="#preview">Preview</a> ·
    <a href="#features">Features</a> ·
    <a href="#controls">Controls</a> ·
    <a href="#settings">Settings</a> ·
    <a href="#build-from-source">Build from source</a>
  </p>
</div>

---

## Preview

WallFlip's gallery layouts are best experienced in motion. The four 30 FPS GIFs below show how each layout presents and navigates your wallpaper collection. All previews are stored in the repository's root-level `media/` folder.

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Carousel</strong><br />
      <img src="media/Carousel.gif" width="100%" alt="Animated preview of the WallFlip Carousel layout" />
      <sub>One focused wallpaper with neighbouring cards arranged on either side.</sub>
    </td>
    <td align="center" width="50%">
      <strong>Depth</strong><br />
      <img src="media/Depth.gif" width="100%" alt="Animated preview of the WallFlip Depth layout" />
      <sub>Layered wallpaper cards recede into the background.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Fan</strong><br />
      <img src="media/Fan.gif" width="100%" alt="Animated preview of the WallFlip Fan layout" />
      <sub>Cards follow a curved arc around the focused wallpaper.</sub>
    </td>
    <td align="center" width="50%">
      <strong>Grid</strong><br />
      <img src="media/Grid.gif" width="100%" alt="Animated preview of the WallFlip Grid layout" />
      <sub>Browse the collection in a scrolling grid.</sub>
    </td>
  </tr>
</table>

Switch layouts from the gallery with **Tab**. Random chooses a different layout when the gallery opens.

## Features

| Feature | What it does |
|---|---|
| **Animated gallery** | A full-screen overlay for browsing your wallpaper folder without opening a separate image viewer. |
| **Five gallery styles** | Carousel, Depth, Fan, Grid and Random. Use **Tab** to cycle styles. |
| **Wallpaper transitions** | 13 animated transition effects, plus the native Windows fade. Transition duration is configurable from 0.2 to 3 seconds. |
| **Desktop integration** | Borderless animation windows run on the Windows desktop layer, behind desktop icons and normal application windows. |
| **Wallpaper rotation** | Choose No repeats, Shuffle or In order, and configure timed wallpaper changes. |
| **Keyboard-first workflow** | Browse, apply, change styles, reload the wallpaper folder and open Settings without reaching for the mouse. |
| **Multi-monitor awareness** | Transition windows and desktop-layer handling are managed per monitor. |
| **Built-in diagnostics** | The Developer Console captures useful frontend and backend events, errors and transition diagnostics. |
| **Customizable library** | Select a wallpaper folder and optionally scan its subfolders. |
| **Portable build** | Run the standalone executable without installing the app. |

## Download

<div align="center">
  <h3>WallFlip Gallery 2.5.0</h3>
  <p>For 64-bit Windows 11</p>
  <p>
    <a href="https://github.com/adityakm1405/wallflip-gallery/releases/download/v2.5.0/WallFlip_2.5.0_x64-setup.exe"><img src="https://img.shields.io/badge/Download-Windows%20Installer-6f83b7?style=for-the-badge&logo=windows" alt="Download Windows installer" /></a>
    <a href="https://github.com/adityakm1405/wallflip-gallery/releases/download/v2.5.0/WallFlip-portable.exe"><img src="https://img.shields.io/badge/Download-Portable%20EXE-8b75b8?style=for-the-badge" alt="Download portable executable" /></a>
  </p>
  <p><a href="https://github.com/adityakm1405/wallflip-gallery/releases">View all releases and release notes</a></p>
</div>

| Package | Details |
|---|---|
| **Windows installer** | Per-user installation; no system-wide installation is required. |
| **Portable executable** | Run `WallFlip-portable.exe` directly without installing the app. |

The installer and portable executable are built by GitHub Actions from the `main` branch. Check the [latest release](https://github.com/adityakm1405/wallflip-gallery/releases/latest) for the newest build and its release notes.

## Quick start

1. Download the Windows installer or portable executable above.
2. Launch WallFlip. Open **Settings → Wallpaper library** and choose the folder containing your wallpapers.
3. Press **Alt+W** to open the gallery.
4. Browse with the arrow keys or mouse wheel, then press **Enter** or click a card to apply the selected wallpaper.
5. Press **Tab** to try another gallery style.

## Controls

### Global shortcuts

| Shortcut | Action |
|---|---|
| `Alt+W` | Open or close the gallery. |
| `Alt+Shift+W` | Apply the next wallpaper immediately, using the selected rotation mode. |

### Inside the gallery

| Key / input | Action |
|---|---|
| `←` / `→` or `H` / `L` | Browse wallpapers. |
| Mouse wheel | Browse wallpapers. |
| `PageUp` / `PageDown` | Move through the collection by page. |
| `Home` / `End` | Jump to the first or last wallpaper. |
| `Enter` or click | Apply the selected wallpaper. |
| `Tab` | Cycle gallery styles. |
| `R` | Reload the wallpaper folder. |
| `S` | Open Settings. |
| `Esc` | Close the gallery. |

The system-tray icon can also toggle the gallery. Its menu includes **Next**, **Settings** and **Quit**.

## Settings

<p align="center">
  <img src="docs/media/Settings.png" width="92%" alt="WallFlip Settings window showing wallpaper library, gallery layouts and preferences" />
</p>

Settings uses a dark, custom-framed window with grouped panels and a responsive navigation sidebar. Its main sections cover:

- **Wallpaper library:** choose the wallpaper folder and enable or disable subfolder scanning.
- **Gallery layout:** select Carousel, Depth, Fan, Grid or Random.
- **Performance:** optional gallery memory and visual-quality controls. All five optional controls are off by default.
- **Transitions:** choose from 13 animated effects or the Windows fade, and adjust the duration.
- **Shortcuts:** customize the gallery and next-wallpaper hotkeys.
- **Wallpaper rotation:** choose No repeats, Shuffle or In order, set the wallpaper fit mode and configure the timed interval.
- **Startup:** optionally launch WallFlip when Windows starts.

## Developer Console

WallFlip 2.5.0 adds a live diagnostics console under **Settings → Developer Console**.

- Inspect application, gallery, wallpaper, transition, desktop-layer and Settings events.
- Filter by severity and category, or search messages and diagnostic details.
- Select an entry to inspect its details. The virtualized list keeps larger histories responsive.
- Capture uncaught frontend errors and unhandled promise rejections, including source locations and available stack traces.
- Copy the current session's retained history or export it as JSONL.
- Clear the current history and diagnostic log files.
- Enable **Deep Tracing** temporarily when more detailed troubleshooting information is needed. It is off by default and resets when WallFlip restarts.

### Logging safeguards

The in-memory console retains up to 5,000 entries. File writes run on a dedicated background thread with a bounded queue; log files rotate at 5 MB and retain three archived files. High-frequency trace points are opt-in, so ordinary gallery movement and animation frames are not written as routine log events.

Diagnostic files are stored in `%LOCALAPPDATA%\com.wallflip.app\logs`. Copy and Export use the current session's retained in-memory history.

## How wallpaper transitions work

WallFlip combines native Windows wallpaper control with a dedicated animation layer:

1. A borderless animation window is prepared for each monitor and attached to the Windows desktop layer, behind desktop icons and regular application windows.
2. The selected transition is rendered in that layer while Windows applies the new wallpaper underneath it.
3. The animation layer remains in place until the new wallpaper has been applied, avoiding a flash back to the previous image at the end of the change.
4. WallFlip protects a newly attached window before revealing it. If a safe desktop-layer attachment cannot be established, it falls back to a normal Windows wallpaper change rather than exposing an unprotected animation window.

The actual wallpaper is applied through Windows `IDesktopWallpaper`, including Fill, Fit, Stretch, Tile, Center and Span. `SystemParametersInfo` is used only if the COM interface cannot be created. Timed automatic changes use the native Windows fade.

## Performance and reliability

WallFlip uses cached **960 px JPEG thumbnails** in the gallery rather than decoding every source wallpaper at full resolution. The Grid layout virtualizes off-screen rows, keeping only visible content and a small amount of overscan mounted. Gallery images are released shortly after the overlay closes and loaded again when it opens.

The five optional controls under **Settings → Performance** are all disabled by default:

- **Reduce memory while hidden** — asks the gallery WebView to target lower memory use while the gallery is closed.
- **Reduce card shadows** — uses simpler shadows around gallery cards.
- **Limit visible cards** — limits neighbouring cards in Carousel, Depth and Fan layouts.
- **Flat gallery cards** — removes rotation and depth transforms from those layouts.
- **Request memory cleanup on close** — sends an experimental Chromium memory-pressure hint after the gallery closes.

The memory target and Chromium hint are best-effort requests; neither guarantees GPU-memory reclamation. Hardware acceleration, wallpaper transitions and the permanent desktop layer remain enabled.

## Build from source

### Requirements

- Windows 11, 64-bit.
- [Node.js 20 or later](https://nodejs.org/).
- [Rust stable with the MSVC toolchain](https://rustup.rs/).
- Visual Studio Build Tools with **Desktop development with C++**.
- WebView2 Runtime (included with Windows 11).

### Build

```powershell
npm ci
npm run tauri dev
```

Create a production build:

```powershell
npm run tauri build
```

Build outputs:

- NSIS installer: `src-tauri/target/release/bundle/nsis/`
- Portable executable: `src-tauri/target/release/wallflip.exe`

### Project structure

```text
src/
  lib/                 Typed Tauri API and frontend diagnostics
  overlay/             Gallery UI, cards, grid and gallery layouts
  settings/            Settings window and Developer Console
  transition/          Animated transition page and effects
src-tauri/src/
  main.rs               App state, tray, shortcuts, windows and commands
  diagnostics.rs        Bounded asynchronous diagnostic logging
  desktop.rs            Windows desktop-layer attachment
  wallpaper.rs          Native Windows wallpaper API and fallback
  playlist.rs            Sequential, shuffle and no-repeat rotation
  scan.rs                Wallpaper library scanning
  thumbs.rs              Thumbnail generation and disk cache
  transition.rs          Animation windows and transition orchestration
docs/media/
  Carousel.png          Carousel layout screenshot
  Depth.png             Depth layout screenshot
  Fan.png               Fan layout screenshot
  Grid.png              Grid layout screenshot
  Settings.png          Settings screenshot
media/
  Carousel.gif          Animated Carousel layout preview (30 FPS)
  Depth.gif             Animated Depth layout preview (30 FPS)
  Fan.gif               Animated Fan layout preview (30 FPS)
  Grid.gif              Animated Grid layout preview (30 FPS)
```

## Data locations

| Data | Location |
|---|---|
| Settings and configuration | `%APPDATA%\com.wallflip.app\config.json` |
| Thumbnail cache | `%LOCALAPPDATA%\com.wallflip.app\thumbs` |
| Diagnostic logs | `%LOCALAPPDATA%\com.wallflip.app\logs` |

The thumbnail cache is pruned after 60 days.

## Release history

<details>
  <summary><strong>WallFlip Gallery 2.5.0</strong> — Developer Console</summary>

  - Added a live, searchable and filterable diagnostics console to Settings.
  - Added frontend exception and unhandled promise rejection capture.
  - Added JSONL export, copy, refresh, clear and session-only Deep Tracing.
  - Added bounded asynchronous logging with a 5,000-entry memory history and rotating log files.
</details>

<details>
  <summary><strong>Earlier releases</strong></summary>

  - **2.4.3:** improved protection and cleanup when attaching new desktop animation windows, with safer fallbacks.
  - **2.4.2:** fixed first-change desktop flicker by cloaking newly attached animation windows until the desktop layer is ready.
  - **2.4.1:** clarified Settings names and descriptions without changing behavior.
  - **2.4.0:** virtualized the Grid gallery, reduced thumbnail-generation memory peaks and prioritized the selected wallpaper.
  - **2.3.0:** redesigned Settings with a custom title bar, responsive navigation and a fixed scrolling/footer layout.
  - **2.2.0:** reduced duplicate transition image loads and temporary compositor surfaces while preserving the transition experience.
</details>

## License

See [LICENSE](LICENSE) for license details.

<!--
  WallFlip Gallery — project documentation
  Animated previews are compact GIFs captured from the project's own gallery demos.
-->

<div align="center">

# WallFlip Gallery

### Your wallpapers. One beautiful, animated space.

A lightweight Windows 11 wallpaper switcher with a full-screen gallery, fluid browsing layouts and native desktop wallpaper transitions.

<p>
  <a href="https://github.com/adityakm1405/wallflip-gallery/releases/latest"><img src="https://img.shields.io/github/v/release/adityakm1405/wallflip-gallery?style=for-the-badge&color=8b78c8&label=LATEST%20RELEASE" alt="Latest release"></a>
  <a href="https://github.com/adityakm1405/wallflip-gallery/releases"><img src="https://img.shields.io/github/downloads/adityakm1405/wallflip-gallery/total?style=for-the-badge&color=596f9e" alt="GitHub downloads"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%2011-3776ab?style=for-the-badge" alt="Windows 11">
  <img src="https://img.shields.io/badge/Built%20with-Tauri%20%2B%20React-9b83d5?style=for-the-badge" alt="Tauri and React">
</p>

<a href="https://github.com/adityakm1405/wallflip-gallery/releases/latest"><strong>Download the latest release</strong></a>
&nbsp;·&nbsp;
<a href="#screenshots--motion">See WallFlip in motion</a>
&nbsp;·&nbsp;
<a href="#getting-started">Get started</a>

</div>

---

## Screenshots & motion

WallFlip opens as a focused gallery over your desktop. Browse your collection with animated card layouts, preview a wallpaper, and apply it without leaving what you are doing.

<div align="center">
  <img src="docs/media/gallery-layouts.webp" alt="WallFlip gallery showing multiple wallpaper layout styles" width="92%">
  <p><em>A quick look at the gallery and its different visual arrangements.</em></p>
</div>

### The gallery, in motion

<div align="center">
  <table>
    <tr>
      <td width="50%" align="center">
        <strong>Gallery preview 01</strong><br>
        <img src="docs/media/gallery-carousel.gif" alt="WallFlip animated gallery preview 1" width="100%">
      </td>
      <td width="50%" align="center">
        <strong>Gallery preview 02</strong><br>
        <img src="docs/media/gallery-depth.gif" alt="WallFlip animated gallery preview 2" width="100%">
      </td>
    </tr>
    <tr>
      <td width="50%" align="center">
        <strong>Gallery preview 03</strong><br>
        <img src="docs/media/gallery-fan.gif" alt="WallFlip animated gallery preview 3" width="100%">
      </td>
      <td width="50%" align="center">
        <strong>Gallery preview 04</strong><br>
        <img src="docs/media/gallery-grid.gif" alt="WallFlip animated gallery preview 4" width="100%">
      </td>
    </tr>
  </table>
  <sub>Animated previews are short, optimized loops derived from the supplied gallery recordings.</sub>
</div>

## What is WallFlip?

WallFlip is a native-feeling wallpaper switcher for Windows 11. It combines a React gallery interface with a Rust/Tauri backend and native Windows wallpaper APIs. The gallery stays out of your way until you call it, while wallpaper changes can play through a dedicated desktop-layer animation.

### Highlights

| | Feature | What it does |
|:--:|---|---|
| ✦ | **Full-screen gallery** | Open your wallpaper library in a focused overlay and browse with the keyboard or mouse. |
| ◫ | **Five gallery layouts** | Choose Carousel, Depth, Fan, Grid or Random. Press **Tab** while browsing to switch styles. |
| ↗ | **Animated transitions** | Apply wallpapers with 13 animated effects, plus the native Windows fade. |
| ⌘ | **Global shortcuts** | Open the gallery or switch wallpaper without interrupting your workflow. |
| ◷ | **Automatic rotation** | Let WallFlip change wallpapers on a schedule, with repeat and ordering controls. |
| ⚙ | **Modern Settings** | Configure your library, layout, transitions, shortcuts, rotation and startup behavior. |
| ⌁ | **Developer Console** | Inspect live diagnostics, search logs and export troubleshooting data. |
| ⌑ | **Portable option** | Use the standalone executable without running the installer. |

## Gallery layouts

WallFlip includes five ways to explore a wallpaper collection:

- **Carousel** — one focused card with neighbouring wallpapers on either side.
- **Depth** — cards recede into the background to create a layered perspective.
- **Fan** — cards are arranged in a curved arc around the selection.
- **Grid** — browse the library in a scrolling grid.
- **Random** — choose a different layout each time the gallery opens.

Browse with **← / →**, **H / L**, the mouse wheel, **Page Up / Page Down**, or **Home / End**. Press **Tab** to cycle layouts and **Enter** or click to apply the selected wallpaper.

## Settings

WallFlip uses a dark, compact Settings window with a custom title bar and a navigation sidebar. The sections are grouped around everyday tasks rather than internal implementation details.

<div align="center">
  <img src="docs/media/gallery-layouts.webp" alt="WallFlip interface and layout preview" width="92%">
</div>

| Section | Options |
|---|---|
| **Wallpaper library** | Choose the wallpaper folder and scan subfolders. |
| **Gallery layout** | Set the default gallery presentation. |
| **Performance** | Optional gallery rendering and memory-related controls. |
| **Transitions** | Select an animated effect and duration. |
| **Shortcuts** | Customize the gallery and next-wallpaper hotkeys. |
| **Wallpaper rotation** | Choose ordering, wallpaper fit and timed changes. |
| **Startup** | Optionally launch WallFlip with Windows. |
| **Developer Console** | Inspect diagnostics and export logs. |

### Developer Console — new in 2.5.0

The built-in console brings troubleshooting tools directly into Settings:

- Live diagnostics from the Rust backend and React WebViews.
- Severity and category filters, full-text search and a virtualized log list.
- A detail inspector for individual log entries.
- Automatic capture of uncaught frontend errors and unhandled promise rejections.
- Copy the current session's retained history or export it as JSONL.
- Clear the current history and log files.
- Optional **Deep Tracing** for more detailed diagnostics. It is off by default and resets when WallFlip restarts.

Logging is bounded to keep normal use responsive: the in-memory history retains up to 5,000 entries, file writes run on a background thread, and diagnostic files rotate at 5 MB with three archived files retained. Logs are stored in `%LOCALAPPDATA%\com.wallflip.app\logs`.

## Wallpaper transitions

WallFlip applies wallpapers through the native Windows `IDesktopWallpaper` API, with `SystemParametersInfo` as a fallback if the COM interface cannot be created.

The transition renderer runs in a borderless animation window on the Windows desktop layer, between the wallpaper and desktop icons. Your taskbar, desktop icons and normal application windows remain above it and interactive. Windows' actual wallpaper is updated underneath the animation, and the transition layer stays in place until the new wallpaper is ready.

Other safeguards include per-window desktop-layer protection, a normal Windows fade fallback when safe attachment is unavailable, and cleanup of temporary animation surfaces after a transition. The renderer and permanent desktop layer remain enabled; these behaviors are managed automatically.

WallFlip's gallery uses cached 960 px JPEG thumbnails rather than decoding every full-resolution wallpaper into the gallery at once. Optional performance controls are disabled by default. Their WebView2 and Chromium memory hints are best-effort requests and do not guarantee GPU-memory reclamation.

## Keyboard shortcuts

### Global shortcuts

| Default shortcut | Action |
|---|---|
| **Alt + W** | Open or close the gallery |
| **Alt + Shift + W** | Instantly apply the next wallpaper, using the selected rotation mode |

### While the gallery is open

| Key | Action |
|---|---|
| **← / →** or **H / L** | Browse wallpapers |
| **Mouse wheel** | Browse wallpapers |
| **Page Up / Page Down** | Move through the library |
| **Home / End** | Jump to the first or last wallpaper |
| **Enter** or **Click** | Apply the selected wallpaper |
| **Tab** | Cycle gallery layout |
| **R** | Reload the wallpaper folder |
| **S** | Open Settings |
| **Esc** | Close the gallery |

The tray icon can also open or close the gallery. Its context menu includes Next, Settings and Quit.

## Getting started

### Download

Choose the package that suits how you use Windows:

<div align="center">

| Package | Use it when | Download |
|---|---|---|
| **Windows installer** | You want WallFlip installed in your user profile. | [WallFlip 2.5.0 Setup](https://github.com/adityakm1405/wallflip-gallery/releases/download/v2.5.0/WallFlip_2.5.0_x64-setup.exe) |
| **Portable executable** | You prefer a standalone app without installation. | [WallFlip Portable](https://github.com/adityakm1405/wallflip-gallery/releases/download/v2.5.0/WallFlip-portable.exe) |

</div>

<a href="https://github.com/adityakm1405/wallflip-gallery/releases/latest"><strong>View all releases →</strong></a>

The installer is built for 64-bit Windows 11 and uses a per-user installation, so a system-wide install is not required.

### First launch

1. Start WallFlip from the installed app or portable executable.
2. Open **Settings → Wallpaper library** and choose the folder that contains your wallpapers.
3. Open the gallery with **Alt + W**.
4. Browse, choose a layout with **Tab**, and apply a wallpaper with **Enter**.

## Requirements

- 64-bit Windows 11.
- Microsoft Edge WebView2 Runtime (included with Windows 11).
- For building from source: Node.js 20+, stable Rust with the MSVC toolchain, and Visual Studio Build Tools with **Desktop development with C++**.

## Build from source

Clone the repository, then run:

```bash
npm ci
npm run tauri dev
```

Create a production build:

```bash
npm run tauri build
```

Build outputs are created under `src-tauri/target/release/bundle/nsis/` for the installer and `src-tauri/target/release/wallflip.exe` for the portable executable.

### Tech stack

| Layer | Technology |
|---|---|
| Desktop shell / native integration | Tauri v2, Rust |
| UI | React, TypeScript, Vite |
| Wallpaper application | Windows `IDesktopWallpaper` API |
| Gallery thumbnails | Rust image processing and local disk cache |
| Diagnostics | Bounded in-memory history and asynchronous JSONL logging |

## Project structure

```text
src/
  lib/             Typed Tauri API and frontend diagnostics
  overlay/         Gallery UI, cards, layouts and styling
  settings/        Settings window and Developer Console
  transition/      Animated transition renderer

src-tauri/
  src/
    config.rs      Settings and persisted configuration
    desktop.rs     Windows desktop-layer integration
    diagnostics.rs Bounded asynchronous diagnostics and log writer
    main.rs        App state, tray, shortcuts, windows and commands
    memory.rs      Gallery memory controls
    playlist.rs    Sequential, shuffle and no-repeat logic
    scan.rs        Wallpaper library scanning
    thumbs.rs      Thumbnail generation and cache
    transition.rs  Transition windows and job flow
    wallpaper.rs   Native Windows wallpaper APIs
```

## Data locations

| Data | Location |
|---|---|
| Configuration | `%APPDATA%\com.wallflip.app\config.json` |
| Thumbnail cache | `%LOCALAPPDATA%\com.wallflip.app\thumbs` |
| Diagnostic logs | `%LOCALAPPDATA%\com.wallflip.app\logs` |

The thumbnail cache is pruned after 60 days.

## Release notes

### 2.5.0

- Added the built-in Developer Console with live backend and frontend diagnostics.
- Added search, severity/category filters, virtualized log display, entry details, Copy, JSONL export, Refresh and Clear.
- Added session-only Deep Tracing, disabled by default.
- Added bounded asynchronous log writing and rotating log files.

### 2.4.3

- Kept newly attached desktop animation windows hidden until DWM cloaking or the layered alpha-zero fallback was established.
- Improved cleanup and ordinary Windows wallpaper-change fallback after failed attachment.

### 2.4.2

- Fixed first-change desktop flicker by protecting newly attached animation windows until the desktop layer and page were ready.
- Preserved per-window cloak handling and multi-monitor behavior.

### 2.4.1

- Clarified Settings labels and descriptions without changing preferences, defaults or wallpaper behavior.

### 2.4.0

- Virtualized the scrolling Grid gallery and reduced avoidable thumbnail-generation memory peaks.
- Prioritized the selected gallery card while retaining existing thumbnail dimensions and quality.
- Kept optional memory-related controls disabled by default.

### 2.3.0

- Modernized the Settings layout, navigation, custom title bar and scrolling behavior.

### 2.2.0

- Reduced duplicate image loads and temporary compositor surfaces in the transition renderer.
- Improved cleanup after transitions and gallery close.

## Contributing & feedback

Bug reports, feature requests and practical feedback are welcome. When reporting a problem, include your Windows version, WallFlip version, steps to reproduce and relevant exported diagnostics from **Settings → Developer Console**.

- **Issues:** [Report a bug or request a feature](https://github.com/adityakm1405/wallflip-gallery/issues)
- **Releases:** [Get the latest build](https://github.com/adityakm1405/wallflip-gallery/releases/latest)
- **Source:** [Browse the repository](https://github.com/adityakm1405/wallflip-gallery)

---

<div align="center">

**WallFlip Gallery** · A calmer way to change your desktop.

<sub>Built for Windows 11 · Tauri + Rust · React + TypeScript</sub>

</div>

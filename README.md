# WallFlip Gallery

Lightweight Windows 11 wallpaper switcher with a full-screen animated gallery.
Tauri v2 (Rust backend) + React/TypeScript overlay.

**Latest public release: [v2.3.0](https://github.com/adityakm1405/wallflip-gallery/releases/tag/v2.3.0)**

## 2.4.0 optimization branch (development)

The `optimization/2.4.0` branch contains performance and reliability work that is still being tested and is **not** a public release:

- **Virtualized Wall gallery:** only the visible rows plus two rows of overscan are mounted. The full wallpaper list and keyboard navigation remain available, while very large libraries no longer create a DOM node and image element for every item at once.
- **Lower thumbnail-generation memory peaks:** the full-resolution decoded source is released before JPEG encoding. Concurrent requests for the same uncached image share one generation job, and cache writes use unique temporary files so workers cannot overwrite one another's temporary output.
- **Prioritized current wallpaper:** the selected carousel/depth/fan card receives high image-fetch priority without changing thumbnail dimensions, JPEG quality, or the visual treatment.
- **Cache compatibility:** the existing 960 px thumbnail size and quality 82 are unchanged; existing cached thumbnails remain valid.

The native Direct3D/DirectComposition renderer investigation is intentionally not being forced into this branch. The current Task Manager snapshots show WebView2 GPU memory use, but do not isolate whether the bottleneck is texture lifetime, Chromium composition, image decoding, or the Windows graphics driver. Replacing the renderer without that evidence risks breaking the 13 transitions, multi-monitor behavior, or desktop-layer integration. The existing WebView2 renderer is retained until a controlled profile demonstrates that a native renderer is warranted.

## What's new in 2.3.0

- **Modernized Settings experience:** a cleaner, dark Material-inspired design with clearer grouping, improved hierarchy, more consistent controls and more comfortable spacing.
- **Custom Settings title bar:** the native Windows title bar is replaced with a matching frameless title bar, including minimize, maximize/restore and close controls. The window remains draggable and resizable.
- **Cleaner responsive navigation:** the Settings navigation adapts to narrower windows, while scrollbars stay visually hidden without disabling scrolling.
- **Fixed Settings layout and footer:** the content area scrolls independently from the Save/Quit action row. The footer no longer covers the settings panels, and the layout avoids the clipped bottom edge and artificial blank gap.
- **Existing wallpaper functionality preserved:** gallery styles, wallpaper transitions, cycling, automation, startup and the desktop-layer performance safeguards remain part of the application.

## What's new in 2.2.0

- **Lower transition memory overhead:** the permanent desktop layer reuses its already-visible wallpaper as the next animation's starting frame. When that layer can be reused, WallFlip skips creating and preloading a duplicate full-screen copy of the old wallpaper.
- **Fewer temporary GPU surfaces:** the Tiles effect uses fewer independently composited pieces in memory-saver mode. Completed Web Animations are committed to element styles and then cancelled, and their temporary `will-change` promotion is cleared.
- **One settled wallpaper layer:** after a low-memory transition, Blinds and Tiles pieces are collapsed into a single static wallpaper layer. Old image references and temporary surfaces are released.
- **Gallery image cleanup:** gallery pictures are unloaded shortly after the gallery closes and reloaded when it opens again.
- **Redesigned settings:** the settings window now uses clearer grouped panels and a more compact layout. The Draw animation selector, internal performance toggles, preview button and flicker-diagnostic buttons are no longer exposed.
- **Fixed desktop placement:** wallpaper animations always run behind desktop icons and open windows. The desktop layer, seamless ending and memory savers are managed automatically.

The optimizations reduce avoidable duplicate image loads and temporary compositor surfaces. Actual memory use still varies with wallpaper resolution, transition effect, Windows and the WebView2 graphics driver; no fixed percentage reduction is claimed.

## Download and install

Download the latest Windows installer from the [GitHub Releases page](https://github.com/adityakm1405/wallflip-gallery/releases/latest). Each release includes the installer and a standalone `WallFlip-portable.exe`.

The installer is built for 64-bit Windows 11 and uses a per-user installation, so it does not require a system-wide installation. Run the setup file and follow the installer prompts.

## Controls

| Hotkey (default) | Action |
|---|---|
| **Alt+W** | Open/close the gallery overlay |
| **Alt+Shift+W** | Instantly apply the next wallpaper (Sequential / Shuffle / No-repeat) |

Gallery keys: ←/→ (or H/L), mouse wheel, PageUp/PageDown, Home/End to browse · **Enter** or click to apply ·
**Tab** cycle style · **R** reload folder · **S** settings · **Esc** close.

Styles: Carousel, Depth, Fan, Wall (or Random). Tray: left-click toggles gallery; menu has Next, Settings, Quit.

## Settings

The Settings window uses a custom frameless title bar with minimize, maximize/restore and close controls. Drag the title bar to move the window, or use its edges to resize it. The content remains scrollable without visible scrollbars, and navigation adapts to narrower windows. Save and Quit controls sit outside the scrolling content so they do not cover the final settings panel.


The settings window groups the main options into:

- **Wallpaper library:** wallpaper folder and subfolder scanning.
- **Gallery appearance:** Carousel, Depth, Fan, Wall and Random.
- **Wallpaper transitions:** 13 animated effects plus Windows fade, with a 0.2–3 s duration setting.
- **Keyboard shortcuts:** configurable gallery and next-wallpaper shortcuts.
- **Quick cycle & automation:** No-repeat, Shuffle or Sequential; picture position; timed auto-change.
- **Startup:** optional launch with Windows.

The desktop drawing mode and performance safeguards are intentionally automatic. There are no manual controls for switching the animation above desktop icons, disabling the permanent layer, disabling seamless ending, or disabling either memory saver. The diagnostic flicker tests and one-off transition preview were also removed from the settings UI.

## How wallpaper transitions work

- One borderless animation page per monitor draws the selected effect using GPU-composited transforms, opacity and clipping.
- The animation window stays on the Windows desktop layer, between the wallpaper and desktop icons. Desktop icons, normal windows and the taskbar remain visible and interactive above it.
- Windows' actual wallpaper is changed underneath the animation. The transition layer remains in place until the new wallpaper has finished applying, preventing the previous image from briefly returning.
- The seamless ending keeps the desktop wallpaper layer available rather than handing it back during the transition, avoiding a black frame at the end.
- The animation window is made visible only after the images have painted and the WebView covers the full screen. It is attached while transparent so its initial black page is not exposed.
- The permanent animation layer stays attached while WallFlip runs. A wallpaper change plays inside that layer while Windows' own wallpaper is updated silently underneath. Changes made elsewhere are detected within a few seconds.
- In low-memory mode, a single existing wallpaper layer is reused where possible, duplicate preload references are skipped, and temporary animation pieces are collapsed after the transition. Static wallpaper layers do not keep an unnecessary compositor promotion.
- Gallery pictures are released about 0.4 seconds after the gallery closes. They are loaded again when the gallery next opens.
- Timed auto-change uses the native Windows fade. If an image cannot be read, or Windows reports no single current wallpaper for the monitors, WallFlip falls back to the plain Windows fade.

## Applying wallpapers

Wallpapers are applied through `IDesktopWallpaper` (native Windows cross-fade, Fill/Fit/Stretch/Tile/Center/Span).
`SystemParametersInfo` is used only if the COM object cannot be created.

The gallery displays cached 960 px JPEG thumbnails rather than full-size source images.

## Project structure

```
package.json, vite.config.ts, index.html (overlay), settings.html
src/lib/api.ts              typed Tauri command wrappers
src/overlay/                gallery UI (Overlay, Card, Wall, layouts, css)
src/settings/               settings window and styles
src/transition/             animation page (13 effects, Web Animations API)
src-tauri/Cargo.toml         Rust package and dependencies
src-tauri/src/main.rs       app state, tray, hotkeys, overlay window and commands
src-tauri/src/wallpaper.rs  IDesktopWallpaper + SPI fallback
src-tauri/src/playlist.rs   sequential / shuffle / no-repeat engine
src-tauri/src/thumbs.rs     thumbnail generation + disk cache
src-tauri/src/transition.rs animation windows and transition job flow
src-tauri/src/desktop.rs    attach a window to the desktop layer (Windows)
src-tauri/src/scan.rs, config.rs
```

## Requirements (Windows 11)

1. Rust (stable, MSVC): https://rustup.rs
2. Visual Studio Build Tools with **Desktop development with C++**
3. Node.js 20+ (WebView2 runtime is already part of Windows 11)

## Build locally

```sh
npm ci
npm run tauri dev
npm run tauri build
```

The installer is created in `src-tauri/target/release/bundle/nsis/`.
The portable executable is `src-tauri/target/release/wallflip.exe`.

## Versioning and releases

Keep the following version fields identical for every release:

- `package.json` and the root package entry in `package-lock.json`
- `src-tauri/Cargo.toml` and the `wallflip` package entry in `src-tauri/Cargo.lock`
- `src-tauri/tauri.conf.json`

Use a patch increase for fixes (for example, 2.3.0 → 2.3.1), a minor increase for new features (2.2.0 → 2.3.0), and a major increase for breaking changes. Do not increase the version just to rebuild or retest the same unreleased code.

The Windows workflow checks that all six version fields match and rejects a push build unless the project version is newer than the latest version tag. Normal pushes build the installer and portable executable and upload them as a GitHub Actions artifact; they do not publish a release. A GitHub Release is published after a successful build only when the pushed commit message starts with `release:`, or when a manual Actions run has `publish_release` explicitly enabled. Use a commit such as `release: WallFlip Gallery 2.3.0` for an intentional release.


Keep the following version fields identical for every application change:

- `package.json` and the root package entry in `package-lock.json`
- `src-tauri/Cargo.toml` and the `wallflip` package entry in `src-tauri/Cargo.lock`
- `src-tauri/tauri.conf.json`

Use a patch increase for fixes (for example, 2.2.0 → 2.2.1), a minor increase for new features (2.2.0 → 2.3.0), and a major increase for breaking changes. The Windows build workflow checks that all version fields match and rejects a source push unless the project version is newer than the latest published release tag. On a successful push to `main`, it builds the installer and portable executable, creates or updates the matching `vX.Y.Z` GitHub Release, and attaches both files. A manual Actions run can also be used to rebuild the current version.

## Data locations

- Config: `%APPDATA%\com.wallflip.app\config.json`
- Thumbnail cache: `%LOCALAPPDATA%\com.wallflip.app\thumbs` (pruned after 60 days)

## Verification notes

- The Windows installer and portable executable are built on a GitHub Actions Windows runner. The release workflow validates the synchronized version metadata before compiling.
- Rust unit tests, frontend type-check/build and the available overlay smoke tests have been used during development.
- Desktop-layer attachment, Explorer behavior, multiple-monitor placement and taskbar/DPI edge cases remain Windows-runtime behaviors; verify them on the target Windows setup after installing a new build.


## Advanced settings (development branch)

The `optimization/memory-trim` branch adds independent, optional controls in Settings → Advanced settings: WebView2 low-memory target while the gallery is hidden, low-memory targeting for animation WebViews only while they are idle and confirmed hidden, lighter card shadows, three-neighbour card limits, flat card transforms, and an experimental moderate Chromium memory-pressure hint. These options are disabled by default and leave hardware acceleration and wallpaper transition rendering enabled. Runtime status for gallery and animation WebView2 memory-target requests is shown in Settings; “accepted” means the API accepted the request, not that GPU memory was reclaimed. Animation WebViews are restored to Normal before each transition, and active or visible permanent desktop layers are never targeted for low-memory mode. GPU-memory savings depend on the hardware and WebView2 runtime; neither WebView2 target nor the Chromium pressure hint guarantees GPU-memory reclamation.

The canvas-thumbnail experiment was removed after testing did not show a worthwhile benefit.

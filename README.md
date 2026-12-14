# WallFlip Gallery

Lightweight Windows 11 wallpaper switcher with a full-screen animated gallery.
Tauri v2 (Rust backend) + React/TypeScript overlay.

**Latest public release: [v2.5.0](https://github.com/adityakm1405/wallflip-gallery/releases/tag/v2.5.0)**

## What's new in 2.5.0

- **New Developer Console:** Settings now includes a live diagnostics console for application, gallery, wallpaper, transition, desktop-layer and Settings events.
- **Searchable, filterable logs:** inspect entries by severity (TRACE, DEBUG, INFO, WARN and ERROR), category, message or detail text. The log list is virtualized to keep large histories responsive.
- **Useful error details:** uncaught JavaScript errors and rejected promises are captured with their source location and available stack trace. Important backend failures include the relevant operation and error details.
- **Export and management:** copy the current session's log history, export it as JSONL, refresh the live view, or clear the current history and log files.
- **Bounded asynchronous logging:** the in-memory history retains up to 5,000 entries. File writes happen on a background thread, with a bounded queue and rotating 5 MB log files (three archived files are retained).
- **Optional deep tracing:** function-level and high-frequency diagnostics can be enabled from the console for the current session. It is off by default and resets when WallFlip restarts.

Diagnostic log files are stored in `%LOCALAPPDATA%\\com.wallflip.app\\logs`. The console's Copy and Export actions operate on the current session's retained in-memory history. Deep tracing is intended for troubleshooting and can generate substantially more entries than normal logging.

## What's new in 2.4.3

- **Keep new desktop windows hidden until protected:** a newly attached animation window no longer receives the visible style before DWM cloaking or the layered alpha-zero fallback is established. WallFlip shows it explicitly only after the protection step is ready, preventing an unpainted first frame from being exposed during attachment.
- **Clean up failed attachments:** if a desktop-layer attachment step fails after the window has been modified, WallFlip attempts to hide it, clear its cloak, detach it and restore its normal top-level style before using the ordinary Windows wallpaper-change fallback.
- **Preserve per-monitor protection:** each animation window retains its own DWM cloak result. The raised-desktop layout can use layered transparency when DWM refuses cloaking; the classic WorkerW layout skips the animation and changes the wallpaper normally when it cannot be safely cloaked.

## What's new in 2.4.2

- **Fixed first-change desktop flicker:** newly attached animation windows are cloaked from DWM while Windows performs their initial desktop-layer composition. WallFlip reveals each window only after its page has painted and the desktop layer has settled, then starts the animation after a short additional settling period.
- **Per-window cloak handling:** each monitor window is revealed and detached independently, avoiding shared cloak state across multi-monitor setups. Explorer's desktop-layer creation state remains tracked separately. If DWM cloaking is unavailable, the raised-desktop layered path uses transparent attachment; the classic WorkerW path skips the animation and uses the normal wallpaper-change fallback.
- **No startup layer added:** the fix runs only when a desktop-layer animation window is attached; it does not create a permanent animation layer at application startup.

## What's new in 2.4.1

- **Clearer Settings labels:** renamed sections and options so they describe what they do without exposing internal implementation terms.
- **Shorter descriptions:** removed repeated caveats and redundant helper text, especially in the Performance section.
- **Clearer gallery layouts:** the scrolling "Wall" layout is now presented as **Grid**, with more useful descriptions for each layout.
- **Clearer wallpaper rotation:** the modes are now labelled **No repeats**, **Shuffle** and **In order**, with hover explanations to distinguish their behavior.
- **No behavior changes:** this is a Settings wording and presentation update. Existing preferences, defaults, shortcuts, transitions and wallpaper behavior are unchanged.

## What's new in 2.4.0

- **Virtualized Wall gallery:** only the visible rows plus two rows of overscan are mounted. The full wallpaper list and keyboard navigation remain available without creating a DOM node and image element for every wallpaper at once.
- **Lower thumbnail-generation memory peaks:** the full-resolution decoded source is released before JPEG encoding. Concurrent requests for the same uncached image share one generation job, and cache writes use unique temporary files to avoid workers overwriting one another's temporary output.
- **Prioritized current wallpaper:** the selected Carousel, Depth or Fan card receives higher image-fetch priority without changing thumbnail dimensions, JPEG quality or visual treatment.
- **Existing thumbnail cache retained:** the 960 px thumbnail size and quality 82 remain unchanged, so existing cached thumbnails stay compatible.
- **Optional gallery memory controls:** Advanced settings includes a best-effort WebView2 low-memory target while the gallery is hidden, lighter card shadows, a three-neighbour card limit, flat card transforms and an experimental moderate Chromium memory-pressure hint. These options are disabled by default.
- **Wallpaper transitions preserved:** the animation renderer and permanent desktop layer remain unchanged. There is no idle animation-window low-memory mode or runtime memory-status panel.

These changes reduce avoidable gallery work and thumbnail-generation memory peaks. Actual memory use varies with wallpaper libraries, hardware and the WebView2 runtime; the optional memory hints do not guarantee GPU-memory reclamation.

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

Layouts: Carousel, Depth, Fan, Grid and Random. Tray: left-click toggles the gallery; the menu includes Next, Settings and Quit.

## Settings

The Settings window uses a custom frameless title bar with minimize, maximize/restore and close controls. Drag the title bar to move the window, or use its edges to resize it. The content remains scrollable without visible scrollbars, and navigation adapts to narrower windows. Save and Quit controls sit outside the scrolling content so they do not cover the final settings panel.


The settings window groups the main options into:

- **Wallpaper library:** wallpaper folder and subfolder scanning.
- **Gallery layout:** Carousel, Depth, Fan, Grid and Random.
- **Wallpaper transitions:** 13 animated effects plus Windows fade, with a 0.2–3 s duration setting.
- **Keyboard shortcuts:** configurable gallery and next-wallpaper shortcuts.
- **Wallpaper rotation:** No repeats, Shuffle or In order; wallpaper fit; timed change interval.
- **Startup:** optional launch with Windows.

The desktop drawing mode and performance safeguards are intentionally automatic. There are no manual controls for switching the animation above desktop icons, disabling the permanent layer, disabling seamless ending, or disabling either memory saver. The diagnostic flicker tests and one-off transition preview were also removed from the settings UI.

## How wallpaper transitions work

- One borderless animation page per monitor draws the selected effect using GPU-composited transforms, opacity and clipping.
- The animation window stays on the Windows desktop layer, between the wallpaper and desktop icons. Desktop icons, normal windows and the taskbar remain visible and interactive above it.
- Windows' actual wallpaper is changed underneath the animation. The transition layer remains in place until the new wallpaper has finished applying, preventing the previous image from briefly returning.
- The seamless ending keeps the desktop wallpaper layer available rather than handing it back during the transition, avoiding a black frame at the end.
- A newly attached desktop-layer animation window stays hidden while WallFlip establishes DWM cloaking or the raised-desktop layered transparency fallback. It is shown only after the protection step is ready, then revealed after its page has painted and the desktop layer has settled. If attachment fails partway through, WallFlip attempts to hide and detach the modified window before falling back to the normal wallpaper change. If DWM cloaking is unavailable, the raised-desktop layered path stays transparent until reveal; the classic WorkerW path skips the animation and uses the normal wallpaper-change fallback rather than showing an unprotected window.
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
src/lib/diagnostics.ts      frontend diagnostics and WebView error capture
src/overlay/                gallery UI (Overlay, Card, Wall, layouts, css)
src/settings/               settings window, Developer Console and styles
src/transition/             animation page (13 effects, Web Animations API)
src-tauri/Cargo.toml         Rust package and dependencies
src-tauri/src/main.rs       app state, tray, hotkeys, overlay window and commands
src-tauri/src/diagnostics.rs bounded asynchronous diagnostics and rotating log writer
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

Keep all six version fields identical for every release:

- package.json and the root package entry in package-lock.json
- src-tauri/Cargo.toml and the wallflip package entry in src-tauri/Cargo.lock
- src-tauri/tauri.conf.json

Use a patch increase for fixes (for example, 2.4.2 → 2.4.3), a minor increase for new features (for example, 2.4.3 → 2.5.0), and a major increase for breaking changes. Do not increase the version just to rebuild or retest the same code.

The Windows workflow checks that all six version fields match. Normal pushes to main, optimization/** and feature/** build the installer and portable executable and upload them as a GitHub Actions artifact; they do not publish a release. A GitHub Release is published after a successful build only when a commit pushed to main starts with release:, or when a manual Actions run has publish_release explicitly enabled. For an intentional release, synchronize the version fields and use a commit such as release: WallFlip Gallery 2.4.3.

## Data locations

- Config: `%APPDATA%\com.wallflip.app\config.json`
- Thumbnail cache: `%LOCALAPPDATA%\com.wallflip.app\thumbs` (pruned after 60 days)

## Verification notes

- The Windows installer and portable executable are built on a GitHub Actions Windows runner. The release workflow validates the synchronized version metadata before compiling.
- Rust unit tests, frontend type-check/build and the available overlay smoke tests have been used during development.
- Desktop-layer attachment, Explorer behavior, multiple-monitor placement and taskbar/DPI edge cases remain Windows-runtime behaviors; verify them on the target Windows setup after installing a new build.


## Performance settings

WallFlip includes five optional gallery performance controls under Settings → Performance:

- **Reduce memory while hidden:** asks the gallery's WebView to target lower memory use while the gallery is closed.
- **Reduce card shadows:** uses simpler shadows around gallery cards.
- **Limit visible cards:** shows up to three neighbouring cards on either side in Carousel, Depth and Fan layouts.
- **Flat gallery cards:** removes rotation and depth effects from those layouts.
- **Request memory cleanup on close:** sends an experimental Chromium memory-pressure hint after the gallery closes.

All five options are off by default. The WebView memory target and Chromium hint are best-effort requests; neither guarantees GPU-memory reclamation. Hardware acceleration, wallpaper transitions and the permanent desktop layer remain enabled.

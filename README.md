<!-- WallFlip Gallery repository README -->

<div align="center">
  <img src="src-tauri/icons/icon.png" width="76" alt="WallFlip app icon" />
  <h1>WallFlip Gallery</h1>
  <p>A lightweight Windows 11 wallpaper switcher with a full-screen animated gallery, expressive layouts and seamless desktop transitions.</p>
  <p>
    <a href="https://github.com/adityakm1405/wallflip-gallery/releases/latest"><img src="https://img.shields.io/github/v/release/adityakm1405/wallflip-gallery?style=for-the-badge&label=LATEST%20RELEASE" alt="Latest release" /></a>
    <a href="https://github.com/adityakm1405/wallflip-gallery/actions/workflows/build-windows.yml"><img src="https://img.shields.io/github/actions/workflow/status/adityakm1405/wallflip-gallery/build-windows.yml?branch=main&style=for-the-badge&label=WINDOWS%20BUILD" alt="Windows build status" /></a>
    <a href="https://github.com/adityakm1405/wallflip-gallery/blob/main/LICENSE"><img src="https://img.shields.io/github/license/adityakm1405/wallflip-gallery?style=for-the-badge" alt="License" /></a>
  </p>
</div>

---

## Preview

WallFlip's gallery layouts are best experienced in motion. The four 30 FPS GIFs below show how each layout presents and navigates your wallpaper collection. Preview assets are hosted in the separate [WallFlip media repository](https://github.com/adityakm1405/wallflip-gallary-media), keeping large GIFs and screenshots out of this source repository so clones and ZIP downloads stay lightweight.

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Carousel</strong><br />
      <img src="https://raw.githubusercontent.com/adityakm1405/wallflip-gallary-media/main/Carousel.gif" width="100%" alt="Animated preview of the WallFlip Carousel layout" />
      <sub>One focused wallpaper with neighbouring cards arranged on either side.</sub>
    </td>
    <td align="center" width="50%">
      <strong>Depth</strong><br />
      <img src="https://raw.githubusercontent.com/adityakm1405/wallflip-gallary-media/main/Depth.gif" width="100%" alt="Animated preview of the WallFlip Depth layout" />
      <sub>Layered wallpaper cards recede into the background.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Fan</strong><br />
      <img src="https://raw.githubusercontent.com/adityakm1405/wallflip-gallary-media/main/Fan.gif" width="100%" alt="Animated preview of the WallFlip Fan layout" />
      <sub>Cards follow a curved arc around the focused wallpaper.</sub>
    </td>
    <td align="center" width="50%">
      <strong>Grid</strong><br />
      <img src="https://raw.githubusercontent.com/adityakm1405/wallflip-gallary-media/main/Grid.gif" width="100%" alt="Animated preview of the WallFlip Grid layout" />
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
| **Keyboard-first workflow** | Browse, apply, change styles, reload the wallpaper folder and open Settings without reaching for the mouse. Optionally suppress global shortcuts while another app is maximized or fullscreen. |
| **Multi-monitor awareness** | Transition windows and desktop-layer handling are managed per monitor. |
| **Built-in diagnostics** | Severity-specific counters for FATAL, ERROR, WARN, INFO, DEBUG and TRACE, plus searchable structured events, outcomes and metadata. |
| **Custom Settings experience** | A responsive Preferences sidebar, contextual custom tooltips, 12 accent palettes that also color the selected wallpaper card border in the gallery, signed self-updates, and in-app release notes. |
| **Customizable library** | Select a wallpaper folder and optionally scan its subfolders. |
| **Portable build** | Run the standalone executable without installing the app. |

## Download

<div align="center">
  <h3>WallFlip Gallery 2.10.2</h3>
  <p>Current main-branch version · 64-bit Windows 11</p>
  <p>
    <a href="https://github.com/adityakm1405/wallflip-gallery/releases/latest"><img src="https://img.shields.io/badge/Download-Windows%20Installer-6f83b7?style=for-the-badge&logo=windows" alt="Download Windows installer" /></a>
    <a href="https://github.com/adityakm1405/wallflip-gallery/releases/latest"><img src="https://img.shields.io/badge/Download-Portable%20EXE-8b75b8?style=for-the-badge" alt="Download portable executable" /></a>
  </p>
  <p><a href="https://github.com/adityakm1405/wallflip-gallery/releases">View all releases and release notes</a></p>
</div>

| Package | Details |
|---|---|
| **Windows installer** | Per-user installation; no system-wide installation is required. |
| **Portable executable** | Run `WallFlip-portable.exe` directly without installing the app. |

The installer and portable executable are built by GitHub Actions from the `main` branch. The source now targets **2.10.2**; the download links open the latest published release. Check the [latest release](https://github.com/adityakm1405/wallflip-gallery/releases/latest) for the newest published build and its release notes.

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
  <img src="https://raw.githubusercontent.com/adityakm1405/wallflip-gallary-media/main/Settings.png" width="92%" alt="WallFlip Settings window showing wallpaper library, gallery layouts and preferences" />
</p><br>
<p align="center">
  <img src="https://raw.githubusercontent.com/adityakm1405/wallflip-gallary-media/main/Settings2.png" width="44.5%" alt="WallFlip Settings responsive view showing theme options" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="https://raw.githubusercontent.com/adityakm1405/wallflip-gallary-media/main/Settings3.png" width="44.5%" alt="WallFlip Settings responsive view showing gallery layout options" />
</p>

Settings uses a dark, custom-framed window with grouped panels and a responsive Preferences sidebar. The sidebar stays expanded in a maximized window and collapses to an icon rail in a restored window, expanding on hover. Contextual tooltips use WallFlip's custom floating style rather than native Windows/browser popups.

The **Theme** section lets you choose a color palette for both Settings and the wallpaper gallery:

- **Color palette:** **Indigo** is the default accent. Choose from 12 palettes: Light Blue, Purple, Orange, Red, Green, Pink, Teal, Amber, Indigo, Cyan, Rose and Emerald. Light Blue preserves WallFlip's original Settings appearance; the selected accent flows through primary buttons, selection states, controls and highlights.
- Palette changes preview immediately and are stored with the rest of Settings when **Save changes** is selected.

Its main sections cover:

- **Wallpaper library:** choose the wallpaper folder and enable or disable subfolder scanning.
- **Gallery layout:** select Carousel, Depth, Fan, Grid or Random.
- **Advanced:** tune memory use, card appearance and Random-layout behavior. Grid-only and Random-only controls are disabled when they do not apply.
- **Transitions:** choose a transition effect and adjust its duration.
- **Shortcuts:** customize the gallery and next-wallpaper hotkeys.
- **Wallpaper rotation:** choose No repeats, Shuffle or In order, set the wallpaper fit mode and configure the timed interval.
- **Startup:** optionally launch WallFlip when Windows starts.
- **About WallFlip:** see the installed version, check for updates and open the latest release notes inside WallFlip or view them on GitHub.

Fresh configurations use **Carousel**, **Circle reveal** and a **0.9-second** transition by default. All Advanced settings are enabled by default except **Flat gallery cards**, which remains disabled.

## Developer Console

WallFlip 2.5.0 adds a live diagnostics console under **Settings → Developer Console**.

- Inspect application, gallery, wallpaper, transition, desktop-layer and Settings events.
- Filter by severity and category, or search messages and diagnostic details.
- Select an entry to inspect its details. The virtualized list keeps larger histories responsive.
- Capture uncaught frontend errors and unhandled promise rejections, including source locations and available stack traces.
- Copy the current session's retained history or export it as JSONL.
- **Clear** removes entries from the visible in-memory console only; stored diagnostic files are kept.
- **Open folder** opens the diagnostic log directory. **Delete logs** has a custom confirmation and permanently removes the active log and rotated archives.
- Enable **Deep Tracing** temporarily when more detailed troubleshooting information is needed. It is off by default and resets when WallFlip restarts.
- Compact utility actions have contextual WallFlip-styled tooltips, including when Copy or Export is disabled because the console is empty.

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

## Advanced settings and performance

WallFlip uses cached **960 px JPEG thumbnails** in the gallery rather than decoding every source wallpaper at full resolution. The Grid layout virtualizes off-screen rows, keeping only visible content and a small amount of overscan mounted. Gallery images are released shortly after the overlay closes and loaded again when it opens.

The **Settings → Advanced** section includes:

- **Reduce memory while hidden** — asks the gallery WebView to target lower memory use while the gallery is closed.
- **Reduce card shadows** — uses simpler shadows around gallery cards.
- **Limit visible cards** — limits neighbouring cards in Carousel, Depth and Fan layouts; it is unavailable while Grid is selected.
- **Exclude Fan from card limit** — keeps the full Fan layout visible when the card limit is enabled; it is unavailable in Grid.
- **Exclude Grid from Random** — prevents Grid from being selected by Random.
- **Don't repeat layouts** — cycles through every eligible Random layout once before repeating one.
- **Flat gallery cards** — removes rotation and depth transforms from Carousel, Depth and Fan layouts. This is the only Advanced option disabled by default.
- **Request memory cleanup on close** — sends a best-effort Chromium memory-pressure hint after the gallery closes.

All Advanced settings except **Flat gallery cards** are enabled by default on a fresh configuration. Some controls are only applicable to particular layouts and are disabled when those layouts are not selected. The memory target and Chromium hint are best-effort requests; neither guarantees GPU-memory reclamation. Hardware acceleration, wallpaper transitions and the permanent desktop layer remain enabled.

## Application updates

When automatic checks are enabled, WallFlip checks for a newer signed stable release at application startup. If an update is available, a custom notification appears in the top-right corner of the desktop with **Update** and **Close** actions. The installed edition downloads and installs the signed update through the Tauri updater; the portable edition uses a separate signed helper to replace the running executable and relaunch WallFlip. After a successful update, WallFlip opens Settings automatically and displays the release description for the newly installed version. The About section provides a manual **Check for updates** action and a **Release notes** button that reopens the release description for the version currently installed on this PC, rather than the newest available update. The original formatted release-description content is shown inside the themed WallFlip dialog, with an option to view that release on GitHub; the repository README is not used as the popup content. Updates are never installed silently. Version 2.6.0 does not contain the self-updater, so users upgrading from 2.6.0 must install 2.7.0 once manually; subsequent releases can update automatically.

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

## Data locations

| Data | Location |
|---|---|
| Settings and configuration | `%APPDATA%\com.wallflip.app\config.json` |
| Thumbnail cache | `%LOCALAPPDATA%\com.wallflip.app\thumbs` |
| Diagnostic logs | `%LOCALAPPDATA%\com.wallflip.app\logs` |

The thumbnail cache is pruned after 60 days.

## Release history

<details>
  <summary><strong>WallFlip Gallery 2.10.2</strong> — Dynamic GitHub profile link</summary>

  - The **GitHub profile** button now looks up the account's current public profile URL using its stable numeric GitHub user ID, so the link continues to work if the username changes.
  - Added loading feedback while the profile is being resolved and a clear error status if the lookup fails or GitHub returns an invalid profile URL.
  - Retains the game-friendly **Alt+W** and **Alt+Shift+W** passthrough behavior introduced in 2.10.1.
</details>

<details>
  <summary><strong>WallFlip Gallery 2.10.1</strong> — Game-friendly global hotkeys</summary>

  - Fixed global shortcut interception so **Alt+W** and **Alt+Shift+W** are temporarily unregistered while another application is maximized or fullscreen when the Advanced suppression option is enabled.
  - Restores WallFlip's global shortcuts when focus returns to the desktop or a restored, non-maximized window.
</details>

<details>
  <summary><strong>WallFlip Gallery 2.10.0</strong> — Fullscreen-aware global hotkeys</summary>

  - Added an Advanced setting to ignore **Alt+W** and **Alt+Shift+W** while another application is maximized or fullscreen.
  - Both shortcuts remain available when an application is in a restored, non-maximized window or when the desktop is in the foreground.
</details>

<details>
  <summary><strong>WallFlip Gallery 2.9.0</strong> — Developer Console and structured diagnostics</summary>

  - Added a dedicated **FATAL** severity and separate counters for FATAL, ERROR, WARN, INFO, DEBUG and TRACE.
  - Added structured event names, outcome states and JSON metadata to diagnostic entries and JSONL exports.
  - Added searchable event/outcome/metadata fields and structured details in the Developer Console.
  - Instrumented wallpaper selection and application, transitions, library scans, update checks and WebView2 memory-target changes.
  - Added library-scan and transition timing diagnostics.
  - Set Indigo as the default accent theme; refined Settings context-menu handling and removed the bottom close-arrow tooltip, Live Preview and Live Text controls.
</details>

<details>
  <summary><strong>WallFlip Gallery 2.8.1</strong> — Installed-version release notes fix</summary>

  - The **Release notes** button now shows the GitHub release description for the version currently installed, not the newest available update.
  - Restored the original formatted release-description content in the in-app popup; the repository README is not displayed there.
  - After updating, the automatic popup shows the release description for the newly installed version.
  - Fixed the **Done** button hover styling so its purple background and white text remain readable.
</details>

<details>
  <summary><strong>WallFlip Gallery 2.8.0</strong> — Post-update Settings and release notes</summary>

  - After a successful signed update, WallFlip now opens Settings automatically and displays the new release's notes once.
  - Added a permanent **Release notes** button beside **Check for updates** in About → Application updates.
  - Added a themed in-app release notes dialog with formatted headings and lists, plus a link to the GitHub release.
  - The update flow preserves the release notes across restart and checks the installed version before showing them.
  - Both NSIS and portable update paths use the same post-update experience.
</details>

<details>
  <summary><strong>WallFlip Gallery 2.7.0</strong> — Signed self-updates</summary>

  - Added signed update checks at application startup and a custom top-right desktop notification with **Update** and **Close** actions.
  - Added in-app installation for the NSIS edition using the Tauri updater and signature verification.
  - Added a signed portable updater helper that downloads, verifies, replaces and relaunches the portable executable.
  - Added signature decoding and trusted-version checks for downloaded update payloads.
  - Version 2.6.0 requires a one-time manual installation of 2.7.0 before automatic updates are available.
</details>

<details>
  <summary><strong>WallFlip Gallery 2.6.0</strong> — Settings, tooltips and update checks</summary>

  - Refined Settings with a responsive Preferences sidebar, custom SVG navigation icons and an About section.
  - Added contextual, portal-rendered tooltips with opaque backgrounds, pointer alignment and fade transitions.
  - Separated clearing the visible Developer Console from deleting stored diagnostic log files; added Open folder and a themed delete confirmation.
  - Added automatic stable-release checks at startup and whenever Settings opens, plus a manual update check.
  - Set fresh-configuration defaults to Carousel, Circle reveal and 0.9 seconds; enabled Advanced settings by default except Flat gallery cards.
</details>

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

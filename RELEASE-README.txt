WALLFLIP GALLERY 2.4.3
======================

Windows 11 wallpaper switcher with a full-screen animated gallery.

RELEASE CONTENTS
----------------
- WallFlip_2.4.3_x64-setup.exe  - Per-user Windows installer.
- WallFlip-portable.exe        - Standalone executable; no installer required.
- README.txt                   - This file.

INSTALLER
---------
1. Download and run WallFlip_2.4.3_x64-setup.exe.
2. Follow the setup prompts. WallFlip installs for the current Windows user.
3. Launch WallFlip from the Start menu or its installed shortcut.
4. Select your wallpaper folder in Settings.

PORTABLE VERSION
----------------
Run WallFlip-portable.exe directly. Keep it in a stable folder rather than a temporary
download location. The portable build uses the same per-user application data locations
as the installed version.

DEFAULT CONTROLS
----------------
Alt+W          Open or close the wallpaper gallery.
Alt+Shift+W    Apply the next wallpaper.

IMPROVED IN 2.4.3
-----------------
- Newly attached desktop-layer animation windows remain hidden while WallFlip establishes
  DWM cloaking or the raised-desktop layered alpha-zero fallback. The window is shown only
  after the protection step is ready, reducing the chance of exposing an unpainted frame.
- If desktop-layer attachment fails partway through, WallFlip attempts to hide and detach
  the modified window and restore its normal top-level style before using the ordinary
  Windows wallpaper-change fallback.
- DWM cloak results remain tracked independently for each monitor. When DWM cloaking is
  unavailable, the raised-desktop layout can use layered transparency; the classic
  WorkerW layout skips the animation and changes the wallpaper normally.

RETAINED FROM 2.4.2
------------------
- DWM cloaking protects the first composition of newly attached animation windows.
- Each monitor window is revealed and detached independently.
- No permanent animation window is created at application startup.

REQUIREMENTS
------------
- 64-bit Windows 11.
- Microsoft Edge WebView2 Runtime (included with supported Windows 11 installations).

DATA
----
Settings:
%APPDATA%\com.wallflip.app\config.json

Thumbnail cache:
%LOCALAPPDATA%\com.wallflip.app\thumbs

PROJECT AND SUPPORT
-------------------
Source code, full project documentation, license and issue reporting:
https://github.com/adityakm1405/wallflip-gallery

License: MIT. See the repository LICENSE file for the complete license text.

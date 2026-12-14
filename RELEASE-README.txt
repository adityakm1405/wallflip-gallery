WALLFLIP GALLERY 2.4.2
======================

Windows 11 wallpaper switcher with a full-screen animated gallery.

RELEASE CONTENTS
----------------
- WallFlip_2.4.2_x64-setup.exe  - Per-user Windows installer.
- WallFlip-portable.exe        - Standalone executable; no installer required.
- README.txt                   - This file.

INSTALLER
---------
1. Download and run WallFlip_2.4.2_x64-setup.exe.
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

FIXED IN 2.4.2
--------------
- Fixes the brief black desktop flicker when a new desktop-layer animation window is
  attached, including the first animated wallpaper change after startup.
- Uses DWM cloaking while Windows performs the new window's initial desktop composition.
  The window is revealed after its page has painted and the desktop layer has settled;
  the animation begins after a further settling interval.
- Handles cloak state independently for each monitor window. If DWM refuses to cloak
  a window, WallFlip falls back to transparent attachment.
- Does not create a permanent animation window at application startup.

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

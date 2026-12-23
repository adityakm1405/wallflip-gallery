import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import {
  chooseFolder,
  getAutostart,
  getConfig,
  openExternalUrl,
  quitApp,
  saveConfig,
  setAutostart,
} from "../lib/api";
import type { Config, CycleMode, Fit, SettingsTheme, StyleSetting, TransitionName } from "../lib/api";
import { logFrontend } from "../lib/diagnostics";
import wallflipLandscapePng from "../assets/wallflip-landscape.png";

import { DeveloperConsole } from "./DeveloperConsole";
import { Tooltip } from "./Tooltip";
import { recordHotkey } from "./hotkey";

type ReleaseNotes = { version: string; notes: string; releaseUrl: string };

function formatReleaseNoteText(value: string) {
  return value.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**")
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : part
  );
}

function renderReleaseNotes(markdown: string) {
  if (!markdown.trim()) {
    return <p className="release-note-empty">No release notes were provided for this version.</p>;
  }

  return markdown.split(/\r?\n/).map((line, index) => {
    const value = line.trim();
    if (!value) return <div className="release-note-spacer" key={index} />;

    const heading = /^(#{1,3})\s+(.+)$/.exec(value);
    if (heading) {
      return <h3 className="release-note-heading" key={index}>{formatReleaseNoteText(heading[2])}</h3>;
    }

    const bullet = /^[-*]\s+(.+)$/.exec(value);
    if (bullet) {
      return <div className="release-note-bullet" key={index}><span aria-hidden="true">•</span><span>{formatReleaseNoteText(bullet[1])}</span></div>;
    }

    const numbered = /^\d+\.\s+(.+)$/.exec(value);
    if (numbered) {
      return <div className="release-note-bullet numbered" key={index}><span aria-hidden="true">{value.match(/^\d+/)?.[0]}.</span><span>{formatReleaseNoteText(numbered[1])}</span></div>;
    }

    return <p key={index}>{formatReleaseNoteText(value)}</p>;
  });
}

const STYLES: { id: StyleSetting; label: string; hint: string }[] = [
  { id: "carousel", label: "Carousel", hint: "One focused card with neighbours on either side" },
  { id: "depth", label: "Depth", hint: "Cards recede into the background" },
  { id: "fan", label: "Fan", hint: "Cards arranged in a curved arc" },
  { id: "wall", label: "Grid", hint: "Browse all wallpapers in a scrolling grid" },
  { id: "random", label: "Random", hint: "Choose a different layout each time" },
];

const TRANSITIONS: { id: TransitionName; label: string }[] = [
  { id: "circle", label: "Circle reveal" },
  { id: "wipe", label: "Wipe" },
  { id: "diagonal", label: "Diagonal" },
  { id: "diamond", label: "Diamond" },
  { id: "fade", label: "Fade" },
  { id: "slide", label: "Slide" },
  { id: "push", label: "Push" },
  { id: "zoom", label: "Zoom in" },
  { id: "zoomout", label: "Burst" },
  { id: "blur", label: "Blur" },
  { id: "blinds", label: "Blinds" },
  { id: "tiles", label: "Tiles" },
  { id: "flip", label: "Flip" },
  { id: "random", label: "Random" },
  { id: "native", label: "Windows fade" },
];

const MODES: { id: CycleMode; label: string; hint: string }[] = [
  { id: "norepeat", label: "No repeats", hint: "Show every wallpaper once before starting a new cycle." },
  { id: "shuffle", label: "Shuffle", hint: "Choose a random wallpaper each time; images can repeat before all have appeared." },
  { id: "sequential", label: "In order", hint: "Follow the folder’s sorted order." },
];

const FITS: { id: Fit; label: string }[] = [
  { id: "fill", label: "Fill" },
  { id: "fit", label: "Fit" },
  { id: "stretch", label: "Stretch" },
  { id: "tile", label: "Tile" },
  { id: "center", label: "Center" },
  { id: "span", label: "Span (all monitors)" },
];

const SETTINGS_THEMES: {
  id: SettingsTheme;
  label: string;
  accent: string;
  hover: string;
  hint: string;
}[] = [
  { id: "indigo", label: "Indigo", accent: "#9fa8f8", hover: "#bcc3ff", hint: "Default WallFlip palette" },
  { id: "light-blue", label: "Light Blue", accent: "#a8c7fa", hover: "#c3d8ff", hint: "Cool sky-blue accents" },
  { id: "purple", label: "Purple", accent: "#c6a0f6", hover: "#d9bcff", hint: "Soft violet highlights" },
  { id: "orange", label: "Orange", accent: "#f0ad70", hover: "#ffc58f", hint: "Warm, energetic accents" },
  { id: "red", label: "Red", accent: "#f28b82", hover: "#ffaaa3", hint: "Bold red highlights" },
  { id: "green", label: "Green", accent: "#81c995", hover: "#a4dfb0", hint: "Calm green accents" },
  { id: "pink", label: "Pink", accent: "#f2a7c6", hover: "#ffc1d9", hint: "Soft rose-pink accents" },
  { id: "teal", label: "Teal", accent: "#80cbc4", hover: "#a4e5dd", hint: "Cool teal highlights" },
  { id: "amber", label: "Amber", accent: "#e9c46a", hover: "#ffdf8a", hint: "Golden warm accents" },
  { id: "cyan", label: "Cyan", accent: "#80deea", hover: "#a8f0f7", hint: "Bright cyan highlights" },
  { id: "rose", label: "Rose", accent: "#e9a0a8", hover: "#ffc1c7", hint: "Muted rose accents" },
  { id: "emerald", label: "Emerald", accent: "#69c6a5", hover: "#93e0c1", hint: "Rich emerald accents" },
];

const INTERVALS = [0, 1, 5, 15, 30, 60, 180, 720];
const intervalLabel = (m: number) =>
  m === 0 ? "Off" : m < 60 ? `Every ${m} min` : `Every ${m / 60} h`;

const settingsWindow = getCurrentWindow();
const RESIZE_DIRECTIONS = [
  "North", "South", "East", "West",
  "NorthEast", "NorthWest", "SouthEast", "SouthWest",
] as const;

function WindowChrome() {
  return (
    <>
      <header
        className="window-titlebar"
        data-tauri-drag-region
        onDoubleClick={() => void settingsWindow.toggleMaximize().catch(console.error)}
      >
        <div className="window-titlebar-brand" data-tauri-drag-region>
          <img className="window-titlebar-mark" src={wallflipLandscapePng} alt="" aria-hidden="true" data-tauri-drag-region />
          <span className="window-title" data-tauri-drag-region>WallFlip</span>
          <span className="window-title-separator" data-tauri-drag-region>·</span>
          <span className="window-title-context" data-tauri-drag-region>Settings</span>
        </div>

        <div className="window-controls" onDoubleClick={(event) => event.stopPropagation()}>
          <button
            className="window-control"
            type="button"
            aria-label="Minimize"
            onClick={() => void settingsWindow.minimize().catch(console.error)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5h10" /></svg>
          </button>
          <button
            className="window-control"
            type="button"
            aria-label="Maximize or restore"
            onClick={() => void settingsWindow.toggleMaximize().catch(console.error)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.25" y="3.25" width="9.5" height="9.5" rx="1" /></svg>
          </button>
          <button
            className="window-control close"
            type="button"
            aria-label="Close settings"
            onClick={() => void settingsWindow.close().catch(console.error)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>
          </button>
        </div>
      </header>

      <div className="window-resize-handles" aria-hidden="true">
        {RESIZE_DIRECTIONS.map((direction) => (
          <div
            key={direction}
            className={"resize-hitbox resize-" + direction.toLowerCase()}
            onMouseDown={() => void settingsWindow.startResizeDragging(direction)}
          />
        ))}
      </div>
    </>
  );
}

function HotkeyField({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  const [recording, setRecording] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecording(false);
        setNote(null);
        return;
      }
      const r = recordHotkey(e);
      if (r.kind === "ok") {
        onChange(r.combo);
        setRecording(false);
        setNote(null);
      } else if (r.kind === "invalid") {
        setNote(r.reason);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recording, onChange]);

  return (
    <div className="hotkey">
      <Tooltip content={recording ? "Press a key combination to assign this shortcut." : `Click to record a new ${label.toLowerCase()}.`}>
        <button
          ref={ref}
          type="button"
          className={"keybox" + (recording ? " recording" : "")}
          aria-label={label}
          onClick={() => {
            setRecording(true);
            setNote(null);
          }}
          onBlur={() => setRecording(false)}
        >
          {recording ? "Press a key combination…" : value.split("+").map((k, i) => <kbd key={i}>{k}</kbd>)}
        </button>
      </Tooltip>
      {note && <span className="note warn">{note}</span>}
    </div>
  );
}

export function Settings() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [saved, setSaved] = useState<Config | null>(null);
  const [autostart, setAuto] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [githubProfileLoading, setGithubProfileLoading] = useState(false);

  const openGitHubProfile = async () => {
    if (githubProfileLoading) return;

    setGithubProfileLoading(true);
    setStatus(null);
    try {
      const response = await fetch("https://api.github.com/user/185129661", {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(`GitHub profile lookup failed (HTTP ${response.status}).`);
      }

      const profile = await response.json() as { html_url?: unknown };
      if (typeof profile.html_url !== "string") {
        throw new Error("GitHub did not return a profile URL.");
      }

      const profileUrl = new URL(profile.html_url);
      const pathSegments = profileUrl.pathname.split("/").filter(Boolean);
      if (
        profileUrl.protocol !== "https:" ||
        profileUrl.hostname !== "github.com" ||
        pathSegments.length !== 1 ||
        profileUrl.search ||
        profileUrl.hash
      ) {
        throw new Error("GitHub returned an invalid profile URL.");
      }

      await openExternalUrl(profileUrl.toString());
      logFrontend("INFO", "Settings", "Opened GitHub profile", profileUrl.toString());
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      logFrontend("ERROR", "Settings", "Could not open GitHub profile", details);
      setStatus({ ok: false, text: "Couldn't open GitHub profile. Check your internet connection and try again." });
    } finally {
      setGithubProfileLoading(false);
    }
  };
  useEffect(() => {
    const suppressNativeContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    };

    // Capture before React's delegated handlers so the WebView never opens
    // Chromium's native right-click menu anywhere in the Settings window.
    window.addEventListener("contextmenu", suppressNativeContextMenu, true);
    return () => {
      window.removeEventListener("contextmenu", suppressNativeContextMenu, true);
    };
  }, []);

  const [isMaximized, setIsMaximized] = useState(false);
  const [footerExpanded, setFooterExpanded] = useState(false);
  const footerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isMaximized) setFooterExpanded(false);
  }, [isMaximized]);

  useEffect(() => {
    if (!footerExpanded || isMaximized) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && footerRef.current && !footerRef.current.contains(target)) {
        setFooterExpanded(false);
      }
    };
    const handleOutsideKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFooterExpanded(false);
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown, true);
    document.addEventListener("keydown", handleOutsideKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown, true);
      document.removeEventListener("keydown", handleOutsideKeyDown);
    };
  }, [footerExpanded, isMaximized]);

  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<"idle" | "checking" | "current" | "available" | "error">("idle");
  const [updateMessage, setUpdateMessage] = useState("");
  const [latestRelease, setLatestRelease] = useState<{ latestVersion: string; releaseUrl: string } | null>(null);
  const [releaseNotes, setReleaseNotes] = useState<ReleaseNotes | null>(null);
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const [releaseNotesLoading, setReleaseNotesLoading] = useState(false);
  const [releaseNotesError, setReleaseNotesError] = useState("");

  const showInstalledVersionReleaseNotes = async () => {
    setReleaseNotesOpen(true);
    setReleaseNotesLoading(true);
    setReleaseNotesError("");
    try {
      const result = await invoke<ReleaseNotes>("get_installed_version_release_notes");
      setReleaseNotes(result);
      logFrontend("INFO", "Updates", "Loaded release notes for the installed version", result.version);
    } catch (error) {
      setReleaseNotesError(error instanceof Error ? error.message : String(error));
    } finally {
      setReleaseNotesLoading(false);
    }
  };

  const checkForUpdates = async (_knownVersion?: string) => {
    setUpdateState("checking");
    setUpdateMessage("Checking for a signed update…");
    setLatestRelease(null);
    try {
      const result = await invoke<{ version: string; notes?: string | null } | null>("check_for_update");
      if (!result) {
        setUpdateState("current");
        setUpdateMessage("You're up to date.");
        return;
      }
      setLatestRelease({
        latestVersion: result.version,
        releaseUrl: "https://github.com/adityakm1405/wallflip-gallery/releases/latest",
      });
      setUpdateState("available");
      setUpdateMessage("WallFlip v" + result.version + " is available. Select Update to install it.");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setUpdateState("error");
      setUpdateMessage(message);
      logFrontend("WARN", "Updates", "Signed update check failed", message);
    }
  };

  useEffect(() => {
    logFrontend("INFO", "Settings", "Settings view initialized");
    void getConfig().then((c) => {
      logFrontend("DEBUG", "Settings", "Configuration loaded into Settings");
      setCfg(c);
      setSaved(c);
      void getVersion().then((version) => {
        setAppVersion(version);
        if (c.auto_check_updates) void checkForUpdates(version);
      }).catch((error) => {
        logFrontend("WARN", "Updates", "Could not read the installed application version", String(error));
      });
    });
    void getAutostart().then(setAuto).catch(() => undefined);

  }, []);


  useEffect(() => {
    let active = true;
    void invoke<ReleaseNotes | null>("take_post_update_release_notes")
      .then((result) => {
        if (!active || !result) return;
        setReleaseNotes(result);
        setReleaseNotesOpen(true);
        logFrontend("INFO", "Updates", "Showing release notes after a successful update", result.version);
      })
      .catch((error) => {
        if (active) logFrontend("WARN", "Updates", "Could not load post-update release notes", String(error));
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!releaseNotesOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setReleaseNotesOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [releaseNotesOpen]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;

    const syncMaximizedState = () => {
      void settingsWindow.isMaximized()
        .then((maximized) => {
          if (!disposed) setIsMaximized(maximized);
        })
        .catch((error) => {
          console.error("Failed to read settings window state:", error);
        });
    };

    syncMaximizedState();

    void settingsWindow.onResized(syncMaximizedState).then((stopListening) => {
      if (disposed) stopListening();
      else unlisten = stopListening;
    }).catch((error) => {
      console.error("Failed to subscribe to settings window resizing:", error);
    });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  if (!cfg) return <div className="loading">Loading…</div>;

  const set = <K extends keyof Config>(key: K, value: Config[K]) => {
    logFrontend("DEBUG", "Settings", `Setting changed: ${String(key)}`);
    setCfg({ ...cfg, [key]: value });
  };
  const dirty = JSON.stringify(cfg) !== JSON.stringify(saved);

  const browse = async () => {
    logFrontend("INFO", "Settings", "Wallpaper folder picker opened");
    const f = await chooseFolder();
    if (f) {
      logFrontend("INFO", "Settings", "Wallpaper folder selected", f.split(/[\\/]/).pop());
      set("folder", f);
    }
  };

  const save = async () => {
    logFrontend("INFO", "Settings", "Save changes requested", undefined, "SettingsSave", "STARTED");
    setBusy(true);
    setStatus(null);
    try {
      const nextConfig: Config = { ...cfg };
      await saveConfig(nextConfig);
      setCfg(nextConfig);
      setSaved(nextConfig);
      setStatus({ ok: true, text: "All changes saved" });
      logFrontend("INFO", "Settings", "Settings saved successfully", undefined, "SettingsSave", "SUCCESS");
    } catch (e) {
      logFrontend("ERROR", "Settings", "Settings save failed", String(e), "SettingsSave", "FAILED");
      setStatus({ ok: false, text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const toggleAutostart = async (on: boolean) => {
    logFrontend("INFO", "Settings", on ? "Start with Windows enabled" : "Start with Windows disabled");
    setAuto(on);
    try {
      await setAutostart(on);
    } catch (e) {
      setAuto(!on);
      setStatus({ ok: false, text: String(e) });
    }
  };

  return (
    <div className="settings-shell" data-theme={cfg.settings_theme}>
      <WindowChrome />
      <main className="settings-page">


      <div className={"settings-main" + (isMaximized ? " is-maximized" : "")}>
        <aside className="settings-sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-icon sidebar-brand-gallery-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <rect x="3.5" y="4" width="17" height="16" rx="2.2" />
              <path d="M6.5 16.5 10 12.8a1.2 1.2 0 0 1 1.75 0l2 2.1 1.4-1.5a1.1 1.1 0 0 1 1.65 0l1.2 1.3" />
              <circle cx="15.9" cy="8.8" r="1.35" />
            </svg>
          </div>
          <div className="sidebar-brand-copy"><strong>WallFlip</strong></div>
        </div>
        <div className="sidebar-label">PREFERENCES</div>
        <nav className="sidebar-nav" aria-label="Settings sections">
          <a className="sidebar-link" href="#theme"><span className="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18h1.1a2.2 2.2 0 0 0 1.4-3.9 1.7 1.7 0 0 1 1.1-3h1.1A4.3 4.3 0 0 0 21 9.8C21 6 17 3 12 3Z" /><circle cx="7.8" cy="10" r="1" /><circle cx="11" cy="7.2" r="1" /><circle cx="15.4" cy="7.8" r="1" /><circle cx="17.2" cy="11.5" r="1" /></svg></span><span>Theme</span></a>
          <a className="sidebar-link" href="#library"><span className="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="14" height="14" rx="2" /><path d="M8 9h6M8 12h6M8 15h4" /><path d="M18 8h2a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9" /></svg></span><span>Wallpaper library</span></a>
          <a className="sidebar-link" href="#appearance"><span className="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></svg></span><span>Gallery layout</span></a>
          <a className="sidebar-link" href="#advanced-settings"><span className="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" /><circle cx="15" cy="12" r="2" /><circle cx="8" cy="18" r="2" /></svg></span><span>Advanced</span></a>
          <a className="sidebar-link" href="#transitions"><span className="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></svg></span><span>Transitions</span></a>
          <a className="sidebar-link" href="#shortcuts"><span className="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M6.5 9h1M10 9h1M13.5 9h1M17 9h1M6.5 12.5h1M10 12.5h1M13.5 12.5h1M17 12.5h1M8 16h8" /></svg></span><span>Shortcuts</span></a>
          <a className="sidebar-link" href="#automation"><span className="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9A7 7 0 0 1 18 6.5L20 12M4 12l2 5.5A7 7 0 0 0 18.4 15" /></svg></span><span>Wallpaper rotation</span></a>
          <a className="sidebar-link" href="#startup"><span className="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /><path d="M12 2v1.5M22 12h-1.5" /></svg></span><span>Startup</span></a>
          <a className="sidebar-link" href="#developer-console"><span className="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="15" rx="2" /><path d="m7 9 3 3-3 3M13 15h4" /></svg></span><span>Developer Console</span></a>
          <a className="sidebar-link" href="#about"><span className="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 7.5h.01" /></svg></span><span>About WallFlip</span></a>
        </nav>
      </aside>
        <div className="settings-scroll">
      
          <div className="settings-content">
        <div className="settings-stack">
          <section className="panel panel-wide theme-panel" id="theme">
            <div className="panel-heading">
              <div>
                <h2>Theme</h2>
                <p>Choose an accent palette for the Settings window and wallpaper gallery.</p>
              </div>
            </div>

            <div className="theme-option-grid">
              {SETTINGS_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={"theme-option" + (cfg.settings_theme === theme.id ? " on" : "")}
                  data-theme-option={theme.id}
                  aria-pressed={cfg.settings_theme === theme.id}
                  onClick={() => set("settings_theme", theme.id)}
                >
                  <span className="theme-option-colors" aria-hidden="true">
                    <i style={{ backgroundColor: theme.accent }} />
                    <i style={{ backgroundColor: theme.hover }} />
                    <i style={{ backgroundColor: theme.accent, opacity: .48 }} />
                  </span>
                  <span className="theme-option-copy">
                    <strong>{theme.label}</strong>
                    <small>{theme.hint}</small>
                  </span>
                  {cfg.settings_theme === theme.id && <span className="theme-option-check" aria-hidden="true">✓</span>}
                </button>
              ))}
            </div>

          </section>

          <section className="panel" id="library">
            <div className="panel-heading">
              <div><h2>Wallpaper library</h2><p>Choose the folder that contains your wallpapers.</p></div>
              
            </div>
            <div className="folder-row">
              <div className="path" aria-label={cfg.folder ?? "No folder selected"}>{cfg.folder ?? "No folder selected"}</div>
              <button className="btn" type="button" onClick={() => void browse()}>Browse…</button>
            </div>
            <label className="check">
              <input type="checkbox" checked={cfg.recursive} onChange={(e) => set("recursive", e.target.checked)} />
              <span>Scan subfolders</span>
            </label>
          </section>

          <section className="panel" id="appearance">
            <div className="panel-heading">
              <div><h2>Gallery layout</h2><p>Choose how wallpapers are displayed in the gallery.</p></div>
              
            </div>
            <div className="style-grid">
              {STYLES.map((s) => (
                <button key={s.id} type="button" className={"style-card" + (cfg.style === s.id ? " on" : "")}
                  aria-pressed={cfg.style === s.id} onClick={() => set("style", s.id)}>
                  <span className={"style-preview preview-" + s.id} aria-hidden="true"><i /><i /><i /></span>
                  <span className="style-card-copy"><strong>{s.label}</strong><small>{s.hint}</small></span>
                  {cfg.style === s.id && <span className="style-selected" aria-hidden="true">✓</span>}
                </button>
              ))}
            </div>
            <p className="hint">Press Tab in the gallery to switch layouts.</p>
          </section>

          <section className="panel panel-wide" id="advanced-settings">
            <div className="panel-heading">
              <div>
                <h2>Advanced</h2>
                <p>Fine-tune how the gallery renders and manages resources. These optional settings let you balance visual effects with resource use.</p>
              </div>
            </div>
            <div className="advanced-settings-grid">
              <label className="advanced-setting-option">
                <input type="checkbox" checked={cfg.gallery_low_memory_when_hidden} onChange={(e) => set("gallery_low_memory_when_hidden", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Reduce memory while hidden</strong><small>Ask the gallery’s WebView to use less memory while it is closed. Normal mode returns when the gallery opens.</small></span>
              </label>
              <label className="advanced-setting-option">
                <input type="checkbox" checked={cfg.memory_lighter_cards} onChange={(e) => set("memory_lighter_cards", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Reduce card shadows</strong><small>Use simpler, lighter shadows around gallery cards.</small></span>
              </label>
              <label className={"advanced-setting-option" + (cfg.style === "wall" ? " disabled" : "")}>
                <input type="checkbox" checked={cfg.memory_fewer_cards} disabled={cfg.style === "wall"} onChange={(e) => set("memory_fewer_cards", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Limit visible cards</strong><small>Show up to three neighbouring cards on each side in Carousel, Depth and Fan layouts. This option is unavailable in Grid.</small></span>
              </label>
              <label className={"advanced-setting-option" + (!cfg.memory_fewer_cards || cfg.style === "wall" ? " disabled" : "")}>
                <input type="checkbox" checked={cfg.memory_fewer_cards_exclude_fan} disabled={!cfg.memory_fewer_cards || cfg.style === "wall"} onChange={(e) => set("memory_fewer_cards_exclude_fan", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Exclude Fan from card limit</strong><small>Keep the full Fan layout visible when Limit visible cards is enabled. This option is available only while the card limit is on.</small></span>
              </label>
              <label className={"advanced-setting-option" + (cfg.style !== "random" ? " disabled" : "")}>
                <input type="checkbox" checked={cfg.random_exclude_grid} disabled={cfg.style !== "random"} onChange={(e) => set("random_exclude_grid", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Exclude Grid from Random</strong><small>When Random is selected, choose only Carousel, Depth and Fan layouts.</small></span>
              </label>
              <label className={"advanced-setting-option" + (cfg.style !== "random" ? " disabled" : "")}>
                <input type="checkbox" checked={cfg.random_no_repeat} disabled={cfg.style !== "random"} onChange={(e) => set("random_no_repeat", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Don't repeat layouts</strong><small>Cycle through every eligible layout once before allowing a layout to appear again.</small></span>
              </label>
              <label className={"advanced-setting-option" + (cfg.style === "wall" ? " disabled" : "")}>
                <input type="checkbox" checked={cfg.memory_flat_cards} disabled={cfg.style === "wall"} onChange={(e) => set("memory_flat_cards", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Flat gallery cards</strong><small>Remove rotation and depth effects from Carousel, Depth and Fan layouts.</small></span>
              </label>
              <label className="advanced-setting-option">
                <input type="checkbox" checked={cfg.memory_pressure_hint} onChange={(e) => set("memory_pressure_hint", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Request memory cleanup on close</strong><small>Send a memory-pressure hint after the gallery closes. It may be ignored and does not guarantee GPU-memory release.</small></span>
              </label>
              <label className="advanced-setting-option">
                <input type="checkbox" checked={cfg.hotkeys_ignore_maximized_fullscreen} onChange={(e) => set("hotkeys_ignore_maximized_fullscreen", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Ignore shortcuts in maximized or fullscreen apps</strong><small>Don't trigger Alt+W or Alt+Shift+W while the foreground app is maximized or fills the monitor. Shortcuts still work over restored, non-maximized windows.</small></span>
              </label>
            </div>
          </section>

          <section className="panel panel-wide" id="transitions">
            <div className="panel-heading">
              <div><h2>Wallpaper transitions</h2><p>Choose a transition effect and its duration.</p></div>
              
            </div>
            <div className="chips transition-chips">
              {TRANSITIONS.map((t) => (
                <button key={t.id} type="button" className={"chip" + (cfg.transition === t.id ? " on" : "")}
                  aria-pressed={cfg.transition === t.id} onClick={() => set("transition", t.id)}>{t.label}</button>
              ))}
            </div>
            <div className="duration-control">
              <div className="duration-label"><span>Duration</span><strong>{(cfg.transition_ms / 1000).toFixed(1)} s</strong></div>
              <input type="range" min={200} max={3000} step={100} value={cfg.transition_ms}
                disabled={cfg.transition === "native"}
                onChange={(e) => set("transition_ms", Number(e.target.value))} aria-label="Animation duration" />
            </div>
          </section>

          <div className="settings-columns">
            <section className="panel" id="shortcuts">
              <div className="panel-heading">
                <div><h2>Keyboard shortcuts</h2><p>Set shortcuts for opening the gallery and changing wallpapers.</p></div>
                
              </div>
              <div className="shortcut-list">
                <div className="shortcut-row"><span>Open gallery</span>
                  <HotkeyField label="Gallery shortcut" value={cfg.gallery_hotkey} onChange={(v) => set("gallery_hotkey", v)} />
                </div>
                <div className="shortcut-row"><span>Next wallpaper</span>
                  <HotkeyField label="Quick-cycle shortcut" value={cfg.cycle_hotkey} onChange={(v) => set("cycle_hotkey", v)} />
                </div>
              </div>
            </section>

            <section className="panel" id="automation">
              <div className="panel-heading">
                <div><h2>Wallpaper rotation</h2><p>Choose the order, screen fit and timing for wallpaper changes.</p></div>
                
              </div>
              <div className="mode-chips">
                {MODES.map((m) => (
                  <button key={m.id} type="button" className={"chip" + (cfg.mode === m.id ? " on" : "")}
                    aria-pressed={cfg.mode === m.id} onClick={() => set("mode", m.id)}>{m.label}</button>
                ))}
              </div>
              <div className="select-list">
                <label className="select-row"><span>Wallpaper fit</span>
                  <select value={cfg.fit} onChange={(e) => set("fit", e.target.value as Fit)}>
                    {FITS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                  </select>
                </label>
                <label className="select-row"><span>Change interval</span>
                  <select value={cfg.interval_min} onChange={(e) => set("interval_min", Number(e.target.value))}>
                    {(INTERVALS.includes(cfg.interval_min) ? INTERVALS : [...INTERVALS, cfg.interval_min]).map((m) => (
                      <option key={m} value={m}>{intervalLabel(m)}</option>
                    ))}
                  </select>
                </label>
              </div>
            </section>
          </div>

          <section className="panel startup-panel" id="startup">
            <label className="startup-toggle">
              <span className="startup-copy">
                <strong>Start with Windows</strong>
                <small>Launch WallFlip automatically when you sign in.</small>
              </span>
              <input type="checkbox" checked={autostart} onChange={(e) => void toggleAutostart(e.target.checked)} />
            </label>
          </section>
          <DeveloperConsole />

          <section className="panel panel-wide about-panel" id="about">
            <div className="panel-heading">
              <div>
                <h2>About WallFlip</h2>
                <p>A lightweight Windows wallpaper gallery with animated wallpaper changes and practical desktop controls.</p>
              </div>
            </div>

            <div className="about-overview">
              <div className="about-identity">
                <img className="about-brand-icon" src={wallflipLandscapePng} alt="" aria-hidden="true" />
                <div>
                  <strong>WallFlip</strong>
                  <small>Desktop wallpaper gallery</small>
                </div>
              </div>
              <div className="about-version">
                <span>Installed version</span>
                <strong>{appVersion ? `v${appVersion}` : "Loading…"}</strong>
              </div>
            </div>

            <div className="about-links">
              <button className="btn ghost" type="button" onClick={() => void openGitHubProfile()} disabled={githubProfileLoading}>{githubProfileLoading ? "Opening…" : "GitHub profile"}</button>
              <button className="btn ghost" type="button" onClick={() => void openExternalUrl("https://github.com/adityakm1405/wallflip-gallery")}>Source repository</button>
              <button className="btn ghost" type="button" onClick={() => void openExternalUrl("https://github.com/adityakm1405/wallflip-gallery/releases")}>All releases</button>
              <button className="btn ghost" type="button" onClick={() => void openExternalUrl("https://github.com/adityakm1405/wallflip-gallery/blob/main/LICENSE")}>MIT license</button>
            </div>

            <div className="about-updates">
              <div className="about-update-heading">
                <div>
                  <h3>Application updates</h3>
                  <p>When enabled, WallFlip checks GitHub for the latest stable Windows release whenever Settings opens. Updates are downloaded and signature-verified only after you choose Update.</p>
                </div>
                <label className="about-auto-update">
                  <input
                    type="checkbox"
                    checked={cfg.auto_check_updates}
                    onChange={(e) => {
                      set("auto_check_updates", e.target.checked);
                      if (e.target.checked) void checkForUpdates(appVersion ?? undefined);
                    }}
                  />
                  <span>Check automatically when Settings opens</span>
                </label>
              </div>

              <div className="about-update-actions">
                <button className="btn ghost" type="button" disabled={updateState === "checking"} onClick={() => void checkForUpdates()}>
                  {updateState === "checking" ? "Checking…" : "Check for updates"}
                </button>
                <button className="btn ghost" type="button" disabled={releaseNotesLoading} onClick={() => void showInstalledVersionReleaseNotes()}>
                  {releaseNotesLoading ? "Loading notes…" : "Release notes"}
                </button>
                {updateState === "available" && latestRelease && (
                  <button className="btn primary" type="button" onClick={() => { setUpdateState("checking"); setUpdateMessage("Downloading and installing the signed update…"); void invoke("install_update").catch((error) => { setUpdateState("error"); setUpdateMessage(error instanceof Error ? error.message : String(error)); }); }}>
                    {"Install v" + latestRelease.latestVersion}
                  </button>
                )}
              </div>
              {updateMessage && <p className={"about-update-status " + updateState} role="status">{updateMessage}</p>}
            </div>
          </section>
        </div>
          </div>
        </div>

        <footer ref={footerRef} className={"settings-footer" + (footerExpanded ? " is-expanded" : "")}>
          <div className="settings-footer-capsule" aria-hidden={!footerExpanded && !isMaximized}>
            <button className="btn ghost action-danger" type="button" tabIndex={footerExpanded || isMaximized ? 0 : -1} onClick={() => void quitApp()}>
              Quit WallFlip
            </button>
            <span className={"status" + (status ? (status.ok ? " ok" : " err") : "")} role="status">
              {status?.text}
            </span>
            <button className="btn primary" type="button" tabIndex={footerExpanded || isMaximized ? 0 : -1} disabled={!dirty || busy} onClick={() => void save()}>
              {busy ? "Saving…" : "Save changes"}
            </button>
          </div>
          {!isMaximized && (
            <button
              className="settings-footer-toggle"
              type="button"
              aria-label={footerExpanded ? "Collapse action capsule" : "Expand action capsule"}
              aria-expanded={footerExpanded}
              title=""
              onClick={() => setFooterExpanded((expanded) => !expanded)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={footerExpanded ? "m6 9 6 6 6-6" : "m6 15 6-6 6 6"} />
              </svg>
            </button>
          )}
        </footer>
      </div>
      </main>

      {releaseNotesOpen && (
        <div
          className="release-notes-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setReleaseNotesOpen(false);
          }}
        >
          <section className="release-notes-dialog" role="dialog" aria-modal="true" aria-labelledby="release-notes-title">
            <header className="release-notes-header">
              <div>
                <span className="release-notes-eyebrow">WALLFLIP · RELEASE NOTES</span>
                <h2 id="release-notes-title">
                  {releaseNotes ? `What’s new in v${releaseNotes.version}` : "What’s new"}
                </h2>
                <p>Changes and improvements in this version.</p>
              </div>
              <button className="release-notes-close" type="button" aria-label="Close release notes" onClick={() => setReleaseNotesOpen(false)}>×</button>
            </header>

            <div className="release-notes-content">
              {releaseNotesLoading && <p className="release-note-loading">Loading release notes for your installed version…</p>}
              {!releaseNotesLoading && releaseNotesError && <p className="release-note-error">{releaseNotesError}</p>}
              {!releaseNotesLoading && !releaseNotesError && releaseNotes && renderReleaseNotes(releaseNotes.notes)}
            </div>

            <footer className="release-notes-footer">
              {releaseNotes?.releaseUrl && (
                <button className="btn ghost" type="button" onClick={() => void openExternalUrl(releaseNotes.releaseUrl)}>View on GitHub</button>
              )}
              <button className="btn primary release-notes-done" type="button" onClick={() => setReleaseNotesOpen(false)}>Done</button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}

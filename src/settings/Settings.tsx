import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  chooseFolder,
  getAutostart,
  getConfig,
  getMemoryStatus,
  quitApp,
  saveConfig,
  setAutostart,
} from "../lib/api";
import type { Config, CycleMode, Fit, RuntimeMemoryStatus, StyleSetting, TransitionName } from "../lib/api";
import { recordHotkey } from "./hotkey";

const STYLES: { id: StyleSetting; label: string; hint: string }[] = [
  { id: "carousel", label: "Carousel", hint: "Flat strip, centre card in focus" },
  { id: "depth", label: "Depth", hint: "Cards recede behind the active one" },
  { id: "fan", label: "Fan", hint: "A hand of cards fanned in an arc" },
  { id: "wall", label: "Wall", hint: "Scrolling grid of every image" },
  { id: "random", label: "Random", hint: "A different style each time" },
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

const MODES: { id: CycleMode; label: string }[] = [
  { id: "norepeat", label: "No-repeat" },
  { id: "shuffle", label: "Shuffle" },
  { id: "sequential", label: "Sequential" },
];

const FITS: { id: Fit; label: string }[] = [
  { id: "fill", label: "Fill" },
  { id: "fit", label: "Fit" },
  { id: "stretch", label: "Stretch" },
  { id: "tile", label: "Tile" },
  { id: "center", label: "Center" },
  { id: "span", label: "Span (all monitors)" },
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
          <span className="window-titlebar-mark" data-tauri-drag-region aria-hidden="true">
            <i data-tauri-drag-region />
            <i data-tauri-drag-region />
            <i data-tauri-drag-region />
            <i data-tauri-drag-region />
          </span>
          <span className="window-title" data-tauri-drag-region>WallFlip</span>
          <span className="window-title-separator" data-tauri-drag-region>·</span>
          <span className="window-title-context" data-tauri-drag-region>Settings</span>
        </div>

        <div className="window-controls" onDoubleClick={(event) => event.stopPropagation()}>
          <button
            className="window-control"
            type="button"
            aria-label="Minimize"
            title="Minimize"
            onClick={() => void settingsWindow.minimize().catch(console.error)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5h10" /></svg>
          </button>
          <button
            className="window-control"
            type="button"
            aria-label="Maximize or restore"
            title="Maximize or restore"
            onClick={() => void settingsWindow.toggleMaximize().catch(console.error)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.25" y="3.25" width="9.5" height="9.5" rx="1" /></svg>
          </button>
          <button
            className="window-control close"
            type="button"
            aria-label="Close settings"
            title="Close"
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
      {note && <span className="note warn">{note}</span>}
    </div>
  );
}

export function Settings() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [saved, setSaved] = useState<Config | null>(null);
  const [autostart, setAuto] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [memoryStatus, setMemoryStatus] = useState<RuntimeMemoryStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getConfig().then((c) => {
      setCfg(c);
      setSaved(c);
    });
    void getAutostart().then(setAuto).catch(() => undefined);

    let active = true;
    let unlisten: (() => void) | undefined;
    void listen<RuntimeMemoryStatus>("memory-status", (event) => {
      if (active) setMemoryStatus(event.payload);
    }).then((dispose) => {
      if (!active) {
        dispose();
        return;
      }
      unlisten = dispose;
      return getMemoryStatus().then((value) => {
        if (active) setMemoryStatus(value);
      });
    }).catch(() => undefined);
    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  if (!cfg) return <div className="loading">Loading…</div>;

  const set = <K extends keyof Config>(key: K, value: Config[K]) => setCfg({ ...cfg, [key]: value });
  const dirty = JSON.stringify(cfg) !== JSON.stringify(saved);

  const browse = async () => {
    const f = await chooseFolder();
    if (f) set("folder", f);
  };

  const save = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const nextConfig: Config = { ...cfg };
      await saveConfig(nextConfig);
      setCfg(nextConfig);
      setSaved(nextConfig);
      setStatus({ ok: true, text: "All changes saved" });
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const toggleAutostart = async (on: boolean) => {
    setAuto(on);
    try {
      await setAutostart(on);
    } catch (e) {
      setAuto(!on);
      setStatus({ ok: false, text: String(e) });
    }
  };

  return (
    <div className="settings-shell">
      <WindowChrome />
      <main className="settings-page">
      <aside className="settings-sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon" aria-hidden="true"><span /><span /><span /></div>
          <div className="sidebar-brand-copy"><strong>WallFlip</strong><small>DESKTOP SETTINGS</small></div>
        </div>
        <div className="sidebar-label">PREFERENCES</div>
        <nav className="sidebar-nav" aria-label="Settings sections">
          <a className="sidebar-link" href="#library"><span className="sidebar-icon">▤</span><span>Wallpaper library</span></a>
          <a className="sidebar-link" href="#appearance"><span className="sidebar-icon">▦</span><span>Gallery appearance</span></a>
          <a className="sidebar-link" href="#advanced-settings"><span className="sidebar-icon">◉</span><span>Advanced settings</span></a>
          <a className="sidebar-link" href="#transitions"><span className="sidebar-icon">✧</span><span>Transitions</span></a>
          <a className="sidebar-link" href="#shortcuts"><span className="sidebar-icon">⌘</span><span>Shortcuts</span></a>
          <a className="sidebar-link" href="#automation"><span className="sidebar-icon">↻</span><span>Automation</span></a>
          <a className="sidebar-link" href="#startup"><span className="sidebar-icon">◷</span><span>Startup</span></a>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-status"><span className="sidebar-status-dot" /> READY WHEN YOU ARE</div>
          <p>Shape the way your desktop looks and feels.</p>
        </div>
      </aside>

      <div className="settings-main">
        <div className="settings-scroll">
        <header className="settings-header">
          <div className="settings-title-copy">
            <div className="eyebrow">PREFERENCES</div>
            <h1>Settings</h1>
            <p>Manage your wallpaper library and personalize how WallFlip works.</p>
          </div>
        </header>

        <div className="settings-stack">
          <section className="panel" id="library">
            <div className="panel-heading">
              <div><h2>Wallpaper library</h2><p>Choose where WallFlip finds your wallpapers.</p></div>
              
            </div>
            <div className="folder-row">
              <div className="path" title={cfg.folder ?? ""}>{cfg.folder ?? "No folder selected"}</div>
              <button className="btn" type="button" onClick={() => void browse()}>Browse…</button>
            </div>
            <label className="check">
              <input type="checkbox" checked={cfg.recursive} onChange={(e) => set("recursive", e.target.checked)} />
              <span>Include images from subfolders</span>
            </label>
          </section>

          <section className="panel" id="appearance">
            <div className="panel-heading">
              <div><h2>Gallery appearance</h2><p>Choose how wallpapers are arranged when the gallery opens.</p></div>
              
            </div>
            <div className="style-grid">
              {STYLES.map((s) => (
                <button key={s.id} type="button" className={"style-card" + (cfg.style === s.id ? " on" : "")}
                  aria-pressed={cfg.style === s.id} onClick={() => set("style", s.id)} title={s.hint}>
                  <span className={"style-preview preview-" + s.id} aria-hidden="true"><i /><i /><i /></span>
                  <span className="style-card-copy"><strong>{s.label}</strong><small>{s.hint}</small></span>
                  {cfg.style === s.id && <span className="style-selected" aria-hidden="true">✓</span>}
                </button>
              ))}
            </div>
            <p className="hint">Press Tab in the gallery to cycle through styles.</p>
          </section>

          <section className="panel panel-wide" id="advanced-settings">
            <div className="panel-heading">
              <div>
                <h2>Advanced settings</h2>
                <p>Optional performance controls for gallery rendering and resource use. Each switch works independently and is off by default.</p>
              </div>
            </div>
            <div className="advanced-settings-grid">
              <label className="advanced-setting-option">
                <input type="checkbox" checked={cfg.gallery_low_memory_when_hidden} onChange={(e) => set("gallery_low_memory_when_hidden", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>WebView2 low-memory mode</strong><small>Ask the hidden gallery WebView to reduce memory use. Normal mode is restored when the gallery opens. This is best-effort and may swap memory to disk.</small></span>
              </label>
              <label className="advanced-setting-option">
                <input type="checkbox" checked={cfg.animation_low_memory_when_idle} onChange={(e) => set("animation_low_memory_when_idle", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Idle animation-window low-memory mode</strong><small>Target transition WebViews only while they are idle and confirmed hidden. Normal mode is restored before an animation starts. Visible or permanently attached wallpaper layers are never put into low-memory mode.</small></span>
              </label>
              <label className="advanced-setting-option">
                <input type="checkbox" checked={cfg.memory_lighter_cards} onChange={(e) => set("memory_lighter_cards", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Lighter card shadows</strong><small>Remove the large blurred shadow around gallery cards to reduce costly visual effects.</small></span>
              </label>
              <label className="advanced-setting-option">
                <input type="checkbox" checked={cfg.memory_fewer_cards} onChange={(e) => set("memory_fewer_cards", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Fewer cards on screen</strong><small>Show at most three neighbouring cards on each side instead of the full layout range.</small></span>
              </label>
              <label className="advanced-setting-option">
                <input type="checkbox" checked={cfg.memory_flat_cards} onChange={(e) => set("memory_flat_cards", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Flat cards</strong><small>Remove card rotation and depth transforms from Carousel, Depth and Fan. This changes the gallery's appearance.</small></span>
              </label>
              <label className="advanced-setting-option">
                <input type="checkbox" checked={cfg.memory_pressure_hint} onChange={(e) => set("memory_pressure_hint", e.target.checked)} />
                <span className="advanced-setting-option-copy"><strong>Experimental Chromium pressure hint</strong><small>Send a moderate memory-pressure notification after the gallery closes. Chromium may ignore it; it does not guarantee GPU-memory release.</small></span>
              </label>
            </div>
            <div className="memory-runtime-status" aria-live="polite">
              <div className="memory-runtime-row">
                <span>Gallery WebView2</span>
                <strong className={"memory-runtime-state " + (memoryStatus?.gallery.state ?? "idle")}>
                  {memoryStatus?.gallery.message ?? "Checking current memory-target status…"}
                </strong>
              </div>
              <div className="memory-runtime-row">
                <span>Animation WebViews</span>
                <strong className={"memory-runtime-state " + (memoryStatus?.animation.state ?? "idle")}>
                  {memoryStatus?.animation.message ?? "Checking current memory-target status…"}
                </strong>
              </div>
            </div>
            <p className="hint advanced-settings-note">“Applied” means WebView2 accepted the target request; it does not guarantee that Windows immediately reclaims GPU or system memory. The Chromium pressure hint remains at moderate. Hardware acceleration and wallpaper transition rendering are unchanged.</p>
          </section>

          <section className="panel panel-wide" id="transitions">
            <div className="panel-heading">
              <div><h2>Wallpaper transitions</h2><p>Choose an animation and set how quickly each wallpaper changes.</p></div>
              
            </div>
            <div className="chips transition-chips">
              {TRANSITIONS.map((t) => (
                <button key={t.id} type="button" className={"chip" + (cfg.transition === t.id ? " on" : "")}
                  aria-pressed={cfg.transition === t.id} onClick={() => set("transition", t.id)}>{t.label}</button>
              ))}
            </div>
            <div className="duration-control">
              <div className="duration-label"><span>Animation duration</span><strong>{(cfg.transition_ms / 1000).toFixed(1)} s</strong></div>
              <input type="range" min={200} max={3000} step={100} value={cfg.transition_ms}
                disabled={cfg.transition === "native"}
                onChange={(e) => set("transition_ms", Number(e.target.value))} aria-label="Animation duration" />
            </div>
            <div className="desktop-layer-note"><span className="status-dot" /><span>Animations play behind desktop icons and open windows.</span></div>
          </section>

          <div className="settings-columns">
            <section className="panel" id="shortcuts">
              <div className="panel-heading">
                <div><h2>Keyboard shortcuts</h2><p>Open the gallery or switch wallpapers instantly.</p></div>
                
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
                <div><h2>Cycle &amp; automation</h2><p>Choose how wallpapers are selected and when they change automatically.</p></div>
                
              </div>
              <div className="mode-chips">
                {MODES.map((m) => (
                  <button key={m.id} type="button" className={"chip" + (cfg.mode === m.id ? " on" : "")}
                    aria-pressed={cfg.mode === m.id} onClick={() => set("mode", m.id)}>{m.label}</button>
                ))}
              </div>
              <div className="select-list">
                <label className="select-row"><span>Picture position</span>
                  <select value={cfg.fit} onChange={(e) => set("fit", e.target.value as Fit)}>
                    {FITS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                  </select>
                </label>
                <label className="select-row"><span>Auto-change</span>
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
                <strong>Start WallFlip with Windows</strong>
                <small>Keep WallFlip ready in the system tray after you sign in.</small>
              </span>
              <input type="checkbox" checked={autostart} onChange={(e) => void toggleAutostart(e.target.checked)} />
            </label>
          </section>
        </div>

        </div>

        <footer className="settings-footer">
          <button className="btn ghost danger" type="button" onClick={() => void quitApp()}>Quit WallFlip</button>
          <span className={"status" + (status ? (status.ok ? " ok" : " err") : "")} role="status">{status?.text}</span>
          <button className="btn primary" type="button" disabled={!dirty || busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </footer>
      </div>
      </main>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getVersion } from "@tauri-apps/api/app";
import {
  applyWallpaper,
  getConfig,
  getGallery,
  hideOverlay,
  openSettings,
  reloadGallery,
} from "../lib/api";
import type { Config, Gallery, StyleName } from "../lib/api";
import { logFrontend } from "../lib/diagnostics";
import { checkLatestStableUpdate } from "../lib/updates";
import { Card } from "./Card";
import { Wall } from "./Wall";
import { cardLook, REACH, sizeFor } from "./layouts";

const STYLES: StyleName[] = ["carousel", "depth", "fan", "wall"];
const GALLERY_THEME_ACCENTS: Record<Config["settings_theme"], string> = {
  "light-blue": "#a8c7fa", purple: "#c6a0f6", orange: "#f0ad70", red: "#f28b82",
  green: "#81c995", pink: "#f2a7c6", teal: "#80cbc4", amber: "#e9c46a",
  indigo: "#9fa8f8", cyan: "#80deea", rose: "#e9a0a8", emerald: "#69c6a5",
};
const STYLE_LABEL: Record<StyleName, string> = {
  carousel: "Carousel",
  depth: "Depth",
  fan: "Fan",
  wall: "Wall",
};

function resolveStyle(setting: Gallery["style"]): StyleName {
  if (setting === "random") return STYLES[Math.floor(Math.random() * STYLES.length)];
  return setting;
}

function prettyName(file: string): string {
  return file.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ");
}

export function Overlay() {
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [active, setActive] = useState(0);
  const [style, setStyle] = useState<StyleName>("carousel");
  const [shown, setShown] = useState(false);
  const [settingsTheme, setSettingsTheme] = useState<Config["settings_theme"]>("light-blue");
  const [toast, setToast] = useState<string | null>(null);
  const [memoryOptions, setMemoryOptions] = useState<Pick<Config, "memory_lighter_cards" | "memory_fewer_cards" | "memory_fewer_cards_exclude_fan" | "memory_flat_cards" | "random_exclude_grid" | "random_no_repeat">>({
    memory_lighter_cards: false,
    memory_fewer_cards: false,
    memory_fewer_cards_exclude_fan: false,
    memory_flat_cards: false,
    random_exclude_grid: false,
    random_no_repeat: false,
  });
  const randomLayoutBag = useRef<StyleName[]>([]);
  const lastRandomLayout = useRef<StyleName | null>(null);
  const randomLayoutSettings = useRef({ excludeGrid: false, noRepeat: false });
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const cols = useRef(1);
  const reportColumns = useCallback((count: number) => { cols.current = count; }, []);
  const toastTimer = useRef<number>(0);
  const wheelAt = useRef(0);
  const freeTimer = useRef<number>(0);

  const items = gallery?.items ?? [];
  const n = items.length;

  const say = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  }, []);

  const refreshMemoryOptions = useCallback(async () => {
    try {
      const config = await getConfig();
      const randomSettings = {
        excludeGrid: config.random_exclude_grid,
        noRepeat: config.random_no_repeat,
      };
      if (
        randomLayoutSettings.current.excludeGrid !== randomSettings.excludeGrid ||
        randomLayoutSettings.current.noRepeat !== randomSettings.noRepeat
      ) {
        randomLayoutBag.current = [];
        randomLayoutSettings.current = randomSettings;
      }
      setSettingsTheme(config.settings_theme ?? "light-blue");
      setMemoryOptions({
        memory_lighter_cards: config.memory_lighter_cards,
        memory_fewer_cards: config.memory_fewer_cards,
        memory_fewer_cards_exclude_fan: config.memory_fewer_cards_exclude_fan,
        memory_flat_cards: config.memory_flat_cards,
        random_exclude_grid: config.random_exclude_grid,
        random_no_repeat: config.random_no_repeat,
      });
    } catch {
      // Keep the safe, default rendering path if config cannot be read.
    }
  }, []);

  const resolveGalleryStyle = useCallback(async (setting: Gallery["style"]) => {
    if (setting !== "random") {
      randomLayoutBag.current = [];
      lastRandomLayout.current = null;
      setStyle(setting);
      return;
    }

    try {
      const config = await getConfig();
      const randomSettings = {
        excludeGrid: config.random_exclude_grid,
        noRepeat: config.random_no_repeat,
      };
      if (
        randomLayoutSettings.current.excludeGrid !== randomSettings.excludeGrid ||
        randomLayoutSettings.current.noRepeat !== randomSettings.noRepeat
      ) {
        randomLayoutBag.current = [];
        randomLayoutSettings.current = randomSettings;
      }
      setMemoryOptions((current) => ({
        ...current,
        random_exclude_grid: config.random_exclude_grid,
        random_no_repeat: config.random_no_repeat,
      }));

      const candidates = STYLES.filter((candidate) => !(config.random_exclude_grid && candidate === "wall"));
      let next: StyleName;

      if (config.random_no_repeat) {
        let remaining = randomLayoutBag.current.filter((candidate) => candidates.includes(candidate));
        if (remaining.length === 0) {
          remaining = [...candidates];
          for (let index = remaining.length - 1; index > 0; index--) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [remaining[index], remaining[swapIndex]] = [remaining[swapIndex], remaining[index]];
          }

          // Avoid an immediate duplicate when a complete no-repeat cycle rolls over.
          const lastIndex = remaining.length - 1;
          if (remaining.length > 1 && remaining[lastIndex] === lastRandomLayout.current) {
            [remaining[0], remaining[lastIndex]] = [remaining[lastIndex], remaining[0]];
          }
        }
        next = remaining.pop() ?? candidates[0] ?? "carousel";
        randomLayoutBag.current = remaining;
      } else {
        randomLayoutBag.current = [];
        next = candidates[Math.floor(Math.random() * candidates.length)] ?? "carousel";
      }

      lastRandomLayout.current = next;
      setStyle(next);
    } catch (error) {
      logFrontend("WARN", "Gallery", "Could not read Random layout options; using the default random selection", String(error));
      setStyle(resolveStyle(setting));
    }
  }, []);

  /** Load the folder listing and (re)focus the wallpaper that is on screen now. */
  const load = useCallback(
    async (fresh: boolean) => {
      logFrontend("DEBUG", "Gallery", fresh ? "Refreshing gallery contents" : "Loading gallery contents");
      try {
        const g = await (fresh ? reloadGallery() : getGallery());
        logFrontend("INFO", "Gallery", `Gallery data loaded: ${g.items.length} wallpapers`);
        setGallery(g);
        const cur = g.current ? g.items.findIndex((i) => i.id === g.current) : -1;
        setActive((prev) => (fresh ? Math.min(prev, Math.max(0, g.items.length - 1)) : Math.max(0, cur)));
        return g;
      } catch (e) {
        logFrontend("ERROR", "Gallery", "Could not load gallery contents", String(e));
        say(String(e));
        return null;
      }
    },
    [say],
  );

  // The hidden main WebView is created at application launch. Run the optional
  // stable-release check here so it starts before the user opens Settings.
  useEffect(() => {
    let cancelled = false;
    const checkAtStartup = async () => {
      try {
        const config = await getConfig();
        if (!config.auto_check_updates) return;

        const currentVersion = await getVersion();
        const result = await checkLatestStableUpdate(currentVersion);
        if (cancelled) return;

        if (result.updateAvailable) {
          logFrontend(
            "WARN",
            "Updates",
            `Stable update v${result.latestVersion} is available at startup`,
            result.releaseUrl,
          );
        } else {
          logFrontend("INFO", "Updates", `Startup update check complete; v${currentVersion} is current`);
        }
      } catch (error) {
        if (!cancelled) {
          logFrontend("WARN", "Updates", "Startup stable update check failed", String(error));
        }
      }
    };

    void checkAtStartup();
    return () => { cancelled = true; };
  }, []);

  // First load + show/hide events from the Rust side.
  useEffect(() => {
    void load(false).then((g) => {
      // The first component load happens while the overlay is hidden. Resolve Random
      // only when the gallery is actually shown, so it does not consume a hidden turn.
      if (g && g.style !== "random") setStyle(g.style);
    });
    void refreshMemoryOptions();
    const unlisten = [
      listen("overlay-shown", async () => {
        window.clearTimeout(freeTimer.current);
        setShown(false);
        const g = await load(false);
        if (g) await resolveGalleryStyle(g.style);
        // two frames: lets the "hidden" state paint once so the entrance animates
        requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      }),
      listen("overlay-hidden", () => {
        setShown(false);
        // memory saver: once the closing animation is over, unload the pictures (the next opening reloads them)
        window.clearTimeout(freeTimer.current);
        freeTimer.current = window.setTimeout(() => {
          void getConfig()
            .then((c) => {
              if (c.gallery_free_memory) setGallery(null);
            })
            .catch(() => undefined);
        }, 400);
      }),
      listen("config-changed", () => { void load(true); void refreshMemoryOptions(); }),
      listen<string>("transition-warning", (event) => say(event.payload)),
    ];
    return () => {
      unlisten.forEach((p) => void p.then((f) => f()));
    };
  }, [load, refreshMemoryOptions, resolveGalleryStyle]);

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const move = useCallback(
    (delta: number) => {
      if (n === 0) return;
      setActive((a) => Math.min(n - 1, Math.max(0, a + delta)));
    },
    [n],
  );

  const apply = useCallback(
    async (index: number) => {
      const item = items[index];
      if (!item) return;
      logFrontend("INFO", "Gallery", `Wallpaper selected: ${item.name}`, undefined, "WallpaperSelection", "STARTED", { wallpaper: item.name });
      try {
        await applyWallpaper(item.id); // Rust hides the overlay on success
        logFrontend("INFO", "Gallery", `Wallpaper selection completed: ${item.name}`, undefined, "WallpaperSelection", "SUCCESS", { wallpaper: item.name });
      } catch (e) {
        logFrontend("ERROR", "Gallery", `Wallpaper selection failed: ${item.name}`, String(e), "WallpaperSelection", "FAILED", { wallpaper: item.name });
        say(String(e));
      }
    },
    [items, say],
  );

  const cycleStyle = useCallback(() => {
    const availableStyles = gallery?.style === "random" && memoryOptions.random_exclude_grid
      ? STYLES.filter((candidate) => candidate !== "wall")
      : STYLES;
    setStyle((current) => {
      const currentIndex = availableStyles.indexOf(current);
      const next = availableStyles[(currentIndex + 1) % availableStyles.length] ?? availableStyles[0];
      logFrontend("DEBUG", "Gallery", `Gallery layout changed: ${STYLE_LABEL[next]}`);
      say(`Style: ${STYLE_LABEL[next]}`);
      return next;
    });
  }, [gallery?.style, memoryOptions.random_exclude_grid, say]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const wall = style === "wall";
      switch (e.key) {
        case "ArrowRight":
        case "l":
          move(1);
          break;
        case "ArrowLeft":
        case "h":
          move(-1);
          break;
        case "ArrowDown":
        case "j":
          move(wall ? cols.current : 1);
          break;
        case "ArrowUp":
        case "k":
          move(wall ? -cols.current : -1);
          break;
        case "PageDown":
          move(10);
          break;
        case "PageUp":
          move(-10);
          break;
        case "Home":
          setActive(0);
          break;
        case "End":
          setActive(Math.max(0, n - 1));
          break;
        case "Enter":
          logFrontend("DEBUG", "Input", "Enter pressed to apply the selected wallpaper");
          void apply(active);
          break;
        case "Escape":
          logFrontend("DEBUG", "Input", "Escape pressed to close the gallery");
          void hideOverlay();
          break;
        case "r":
        case "R":
          logFrontend("DEBUG", "Input", "Reload shortcut pressed");
          say("Reloading…");
          void load(true).then((g) => g && say(`${g.items.length} images`));
          break;
        case "Tab":
          logFrontend("DEBUG", "Input", "Tab pressed to cycle gallery layout");
          cycleStyle();
          break;
        case "s":
        case "S":
          logFrontend("DEBUG", "Input", "Settings shortcut pressed from gallery");
          void openSettings();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, apply, cycleStyle, load, move, n, say, style]);

  // Mouse wheel / trackpad: one step per ~70 ms so it never runs away.
  const onWheel = (e: React.WheelEvent) => {
    if (style === "wall") return; // native scrolling
    const now = performance.now();
    if (now - wheelAt.current < 70) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(d) < 4) return;
    wheelAt.current = now;
    move(d > 0 ? 1 : -1);
  };

  const metrics = useMemo(
    () => (style === "wall" ? null : sizeFor(style, vp.w, vp.h)),
    [style, vp.w, vp.h],
  );

  const cards = useMemo(() => {
    if (style === "wall" || !metrics) return null;
    const limitCards = memoryOptions.memory_fewer_cards && !(style === "fan" && memoryOptions.memory_fewer_cards_exclude_fan);
    const reach = limitCards ? 3 : REACH[style];
    const from = Math.max(0, active - reach);
    const to = Math.min(n - 1, active + reach);
    const out = [];
    for (let i = from; i <= to; i++) {
      const look = cardLook(style, i - active, metrics, memoryOptions.memory_flat_cards, reach);
      if (!look.visible) continue;
      out.push(
        <Card
          key={items[i].id}
          item={items[i]}
          active={i === active}
          style={look.style}
          dim={look.dim}
          onClick={(isActive) => (isActive ? void apply(i) : setActive(i))}
          onDoubleClick={() => void apply(i)}
        />,
      );
    }
    return out;
  }, [style, metrics, active, n, items, apply, memoryOptions.memory_fewer_cards, memoryOptions.memory_fewer_cards_exclude_fan, memoryOptions.memory_flat_cards]);

  const current = items[active];

  return (
    <div
      className={"stage" + (shown ? " shown" : "") + (memoryOptions.memory_lighter_cards ? " advanced-settings-light-cards" : "") + (memoryOptions.memory_flat_cards && style !== "wall" ? " advanced-settings-flat-cards" : "")}
      data-theme={settingsTheme}
      onContextMenuCapture={(event) => event.preventDefault()}
      onWheel={onWheel}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) void hideOverlay();
      }}
      style={
        { "--gallery-accent": GALLERY_THEME_ACCENTS[settingsTheme], ...(metrics ? { "--cw": `${metrics.cw}px`, "--ch": `${metrics.ch}px` } : {}) } as React.CSSProperties
      }
    >
      {n === 0 ? (
        <div className="empty">
          <h1>{gallery?.folder ? "No images in this folder" : "Choose your wallpaper folder"}</h1>
          <p>
            {gallery?.folder
              ? gallery.folder
              : "Pick a folder and WallFlip will show its images here."}
          </p>
          <button onClick={() => void openSettings()}>Open settings</button>
        </div>
      ) : style === "wall" ? (
        <Wall
          items={items}
          active={active}
          onSelect={setActive}
          onApply={(i) => void apply(i)}
          onColumns={reportColumns}
        />
      ) : (
        <div className={"scene " + style}>{cards}</div>
      )}

      {n > 0 && current && (
        <div className="hud">
          <div className="title">{prettyName(current.name)}</div>
          <div className="meta">
            {active + 1} / {n} · {STYLE_LABEL[style]}
          </div>
          <div className="hints">
            <kbd>←</kbd>
            <kbd>→</kbd> browse <span>·</span> <kbd>Enter</kbd> apply <span>·</span> <kbd>Tab</kbd> style{" "}
            <span>·</span> <kbd>R</kbd> reload <span>·</span> <kbd>S</kbd> settings <span>·</span>{" "}
            <kbd>Esc</kbd> close
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

import { convertFileSrc, invoke } from "@tauri-apps/api/core";

export type StyleName = "carousel" | "depth" | "fan" | "wall";
export type StyleSetting = StyleName | "random";
export type CycleMode = "sequential" | "shuffle" | "norepeat";
export type Fit = "fill" | "fit" | "stretch" | "tile" | "center" | "span";

export type TransitionName =
  | "native" | "fade" | "slide" | "push" | "wipe" | "diagonal" | "circle" | "diamond"
  | "zoom" | "zoomout" | "blur" | "blinds" | "tiles" | "flip" | "random";

export type TransitionLayer = "desktop" | "top";
export type SettingsTheme =
  | "light-blue" | "purple" | "orange" | "red" | "green" | "pink"
  | "teal" | "amber" | "indigo" | "cyan" | "rose" | "emerald";

export interface Config {
  settings_theme: SettingsTheme;
  folder: string | null;
  recursive: boolean;
  style: StyleSetting;
  gallery_hotkey: string;
  cycle_hotkey: string;
  hotkeys_ignore_maximized_fullscreen: boolean;
  mode: CycleMode;
  fit: Fit;
  transition: TransitionName;
  transition_ms: number;
  transition_layer: TransitionLayer;
  transition_hold_ms: number;
  transition_seamless: boolean;
  transition_persistent: boolean;
  persistent_low_memory: boolean;
  gallery_free_memory: boolean;
  gallery_low_memory_when_hidden: boolean;
  memory_lighter_cards: boolean;
  memory_fewer_cards: boolean;
  memory_fewer_cards_exclude_fan: boolean;
  memory_flat_cards: boolean;
  random_exclude_grid: boolean;
  random_no_repeat: boolean;
  memory_pressure_hint: boolean;
  auto_check_updates: boolean;
  interval_min: number;
  extensions: string[];
}

export interface Item {
  id: string;
  name: string;
}

export interface Gallery {
  items: Item[];
  /** id of the wallpaper currently on screen, if it is in the folder */
  current: string | null;
  folder: string | null;
  style: StyleSetting;
}

export const getGallery = () => invoke<Gallery>("get_gallery");
export const reloadGallery = () => invoke<Gallery>("reload_gallery");
export const applyWallpaper = (id: string) => invoke<void>("apply_wallpaper", { id });
export const hideOverlay = () => invoke<void>("hide_overlay");
export const openSettings = () => invoke<void>("open_settings_cmd");

export const getConfig = () => invoke<Config>("get_config");
export const saveConfig = (config: Config) => invoke<void>("save_config", { config });
export const flickerTest = (which: number) => invoke<void>("flicker_test", { which });
export const previewTransition = (kind: TransitionName, ms: number) =>
  invoke<void>("preview_transition", { kind, ms });
export const chooseFolder = () => invoke<string | null>("choose_folder");
export const getAutostart = () => invoke<boolean>("get_autostart");
export const setAutostart = (enabled: boolean) => invoke<void>("set_autostart", { enabled });
export const quitApp = () => invoke<void>("quit_app");
export const openLogDirectory = () => invoke<void>("open_log_directory");
export const openExternalUrl = (url: string) => invoke<void>("open_external_url", { url });

/** URL served by the Rust `thumb` protocol (cached JPEG thumbnails). */
export const thumbUrl = (item: Item) => convertFileSrc(item.id, "thumb");


export type DiagnosticLevel = "FATAL" | "ERROR" | "WARN" | "INFO" | "DEBUG" | "TRACE";
export type DiagnosticOutcome = "STARTED" | "COMPLETED" | "SUCCESS" | "FAILED" | "SKIPPED";

export interface DiagnosticLogEntry {
  session_id: string;
  id: number;
  timestamp_ms: number;
  level: DiagnosticLevel;
  category: string;
  event?: string | null;
  outcome?: DiagnosticOutcome | string | null;
  message: string;
  details: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface DiagnosticsSnapshot {
  entries: DiagnosticLogEntry[];
  session_id: string;
  log_file: string;
  dropped_file_entries: number;
  max_entries: number;
  deep_enabled: boolean;
}

export const getDiagnosticLogs = () => invoke<DiagnosticsSnapshot>("get_diagnostics");
export const exportDiagnosticLogs = () => invoke<string>("export_diagnostics");
export const clearDiagnosticLogs = () => invoke<void>("clear_diagnostics");
export const deleteDiagnosticLogFiles = () => invoke<void>("delete_diagnostic_logs");
export const setDeepDiagnostics = (enabled: boolean) =>
  invoke<void>("set_deep_diagnostics", { enabled });

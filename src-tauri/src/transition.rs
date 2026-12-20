//! Animated wallpaper changes.
//!
//! Windows can only cross-fade, so every other animation is drawn by us. One borderless
//! window per monitor (a small web page) shows the old picture and animates to the new
//! one. By default the window lives on the *desktop layer* (see `desktop.rs`): below the
//! icons and every app, so nothing on your screen disappears while it plays.
//!
//! Speed: the windows are created once and kept for `IDLE` after the last use (and are
//! prepared as soon as the gallery opens), so a change starts immediately instead of
//! waiting for a browser view to boot. The real wallpaper is changed *under* the
//! animation; the overlay then lingers invisibly until Windows has applied it, without
//! blocking the next change.

use crate::config::{Fit, Layer, Transition};
use crate::{desktop, wallpaper, AppState};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

/// Messages from the transition pages (see the `transition_*` commands in main.rs).
pub enum Msg {
    Up,
    Ready,
    Painted,
    Failed,
    Done,
}

/// Window labels must be unique: a window destroyed a moment ago may still be registered.
static RUN: AtomicU32 = AtomicU32::new(0);

/// How long a page may take to start / to decode both pictures.
const READY_TIMEOUT: Duration = Duration::from_secs(6);
/// How long a shown window may take to paint both pictures once before we start anyway.
const PAINT_TIMEOUT: Duration = Duration::from_millis(1500);
/// A new desktop-layer window blinks the desktop until it has presented its first frame (2-3 frames, a little more
/// when the browser has been idle). Its page has painted by then, but Windows has not shown it yet: waiting this
/// long before revealing keeps the blink out of sight.
const ATTACH_SETTLE: Duration = Duration::from_millis(150);
/// ... and the same again before the animation starts, so it never begins on a frame that is still being presented
const REVEAL_SETTLE: Duration = Duration::from_millis(150);
/// Windows stay alive this long after their last use, then are destroyed to free memory.
/// Seamless ending: how long the cover stays after the picture is re-applied, so Explorer has painted it
/// underneath before the cover goes away.
const SETTLE: Duration = Duration::from_millis(450);
/// Windows stay alive this long after their last use, then are destroyed to free memory.
const IDLE: Duration = Duration::from_secs(120);

#[derive(Clone, Copy, PartialEq, Debug)]
struct Rect {
    x: i32,
    y: i32,
    w: u32,
    h: u32,
}

#[derive(Clone)]
struct Win {
    label: String,
    mon: Rect,
    work: Rect,
}

/// The kept-alive animation windows.
pub struct Pool {
    wins: Vec<Win>,
    layer: Layer,
    last_used: Instant,
    /// an animation (or its invisible hold) is in progress: the reaper must not touch the windows
    busy: bool,
    /// identifies the latest job, so an older job's cleanup cannot hide a newer job's windows
    generation: u64,
    /// picture to re-apply once the desktop layer is gone (Explorer may leave its layer blank)
    refresh: Option<(PathBuf, Fit)>,
    /// permanent mode: the windows are attached to the desktop layer and visible, showing `shown`
    attached: bool,
    shown: Option<PathBuf>,
    /// the wallpaper Windows reported right after our last change (to notice changes made elsewhere)
    seen: Option<PathBuf>,
}

#[derive(Serialize)]
struct Job<'a> {
    from: String,
    to: String,
    kind: &'a str,
    ms: u32,
    fit: &'a str,
    /// picture size cap (physical px); 0 = keep native size
    w: u32,
    h: u32,
    /// the whole monitor (physical px) and the window's offset inside it
    mw: u32,
    mh: u32,
    ox: i32,
    oy: i32,
    /// the size (physical px) the window must have before it may be shown
    vw: u32,
    vh: u32,
    /// permanent mode: the old pictures stay on screen until the new ones have painted on top of them
    persistent: bool,
    /// permanent layer: keep only the new picture loaded once the animation is over
    lowmem: bool,
}

pub fn hex(p: &Path) -> String {
    p.to_string_lossy().bytes().map(|b| format!("{b:02x}")).collect()
}

pub fn unhex(s: &str) -> Option<PathBuf> {
    if s.is_empty() || s.len() % 2 != 0 {
        return None;
    }
    let bytes: Option<Vec<u8>> = (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(s.get(i..i + 2)?, 16).ok())
        .collect();
    String::from_utf8(bytes?).ok().map(PathBuf::from)
}

fn fit_key(f: Fit) -> &'static str {
    match f {
        Fit::Fill => "fill",
        Fit::Fit => "fit",
        Fit::Stretch => "stretch",
        Fit::Tile => "tile",
        Fit::Center => "center",
        Fit::Span => "span",
    }
}

fn resolve(t: Transition) -> Transition {
    if t == Transition::Random {
        let n = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.subsec_nanos()) as usize;
        Transition::ANIMATED[n % Transition::ANIMATED.len()]
    } else {
        t
    }
}

fn same(a: &Path, b: &Path) -> bool {
    a.to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase()
}

/// The picture on screen right now: Windows' answer, else the last one we applied.
fn current_picture(app: &AppHandle) -> Option<PathBuf> {
    if let Some(p) = wallpaper::current() {
        return Some(p);
    }
    #[cfg(debug_assertions)]
    if let Some(p) = std::env::var_os("WALLFLIP_TEST_OLD") {
        return Some(PathBuf::from(p)); // lets the Linux smoke test exercise the animation
    }
    app.state::<AppState>().playlist.lock().unwrap().current().map(Path::to_path_buf)
}

fn send(app: &AppHandle, m: Msg) {
    if let Some(tx) = app.state::<AppState>().trans_tx.lock().unwrap().as_ref() {
        let _ = tx.send(m);
    }
}
pub fn page_up(app: &AppHandle) {
    send(app, Msg::Up);
}
pub fn page_ready(app: &AppHandle) {
    send(app, Msg::Ready);
}
pub fn page_painted(app: &AppHandle) {
    send(app, Msg::Painted);
}
pub fn page_failed(app: &AppHandle) {
    send(app, Msg::Failed);
}
pub fn page_done(app: &AppHandle) {
    send(app, Msg::Done);
}

fn monitors(app: &AppHandle) -> Result<Vec<(Rect, Rect)>, String> {
    let list = app.available_monitors().map_err(|e| e.to_string())?;
    if list.is_empty() {
        return Err("no monitors".into());
    }
    Ok(list
        .iter()
        .map(|m| {
            let work = m.work_area(); // the screen minus the taskbar
            (
                Rect { x: m.position().x, y: m.position().y, w: m.size().width, h: m.size().height },
                Rect { x: work.position.x, y: work.position.y, w: work.size.width, h: work.size.height },
            )
        })
        .collect())
}

/// Blocks until `n` messages matching `want` arrived or the deadline passed.
fn wait_for(rx: &mpsc::Receiver<Msg>, n: usize, timeout: Duration, want: fn(&Msg) -> bool) -> Result<(), String> {
    let deadline = Instant::now() + timeout;
    let mut got = 0;
    while got < n {
        match rx.recv_timeout(deadline.saturating_duration_since(Instant::now())) {
            Ok(Msg::Failed) => return Err("a picture could not be loaded".into()),
            Ok(m) if want(&m) => got += 1,
            Ok(_) => {}
            Err(_) => return Err("timed out".into()),
        }
    }
    Ok(())
}

fn destroy_pool(app: &AppHandle) {
    let old = app.state::<AppState>().anim.lock().unwrap().take();
    if let Some(p) = old {
        for w in &p.wins {
            if let Some(win) = app.get_webview_window(&w.label) {
                let _ = win.destroy();
            }
        }
    }
}

/// Returns the (possibly just created) windows. `rx` receives the pages' "up" messages.
fn ensure_pool(app: &AppHandle, rx: &mpsc::Receiver<Msg>, layer: Layer) -> Result<(Vec<Win>, bool), String> {
    let st = app.state::<AppState>();
    let mons = monitors(app)?;
    if let Some(p) = st.anim.lock().unwrap().as_ref() {
        let alive = p.wins.iter().all(|w| app.get_webview_window(&w.label).is_some());
        let same_layout = p.wins.len() == mons.len() && p.wins.iter().zip(&mons).all(|(w, (m, k))| w.mon == *m && w.work == *k);
        if p.layer == layer && alive && same_layout {
            return Ok((p.wins.clone(), false));
        }
    }
    destroy_pool(app); // monitors, layer or windows changed

    let run = RUN.fetch_add(1, Ordering::Relaxed);
    let mut wins = Vec::new();
    for (i, (mon, work)) in mons.iter().enumerate() {
        let label = format!("tr{run}x{i}");
        let built = WebviewWindowBuilder::new(app, &label, WebviewUrl::App(format!("transition.html?label={label}").into()))
            .title("WallFlip transition")
            .decorations(false)
            .resizable(false)
            .skip_taskbar(true)
            .always_on_top(layer == Layer::Top)
            .shadow(false)
            .focusable(false)
            .focused(false)
            .visible(false)
            .build();
        wins.push(Win { label, mon: *mon, work: *work });
        // A new window starts at the default size (800x600); its page would then be clipped to that until the
        // browser view catches up with a later resize, which showed as a small dark rectangle flashing at the
        // start of the animation. Give it its final size while it is still hidden.
        if let Ok(win) = &built {
            let area = if layer == Layer::Desktop { mon } else { work };
            let _ = win.set_position(PhysicalPosition::new(area.x, area.y));
            let _ = win.set_size(PhysicalSize::new(area.w, area.h));
        }
        if let Err(e) = built {
            for w in &wins {
                if let Some(win) = app.get_webview_window(&w.label) {
                    let _ = win.destroy();
                }
            }
            return Err(e.to_string());
        }
    }
    let register = |wins: Vec<Win>| {
        *st.anim.lock().unwrap() = Some(Pool { wins, layer, last_used: Instant::now(), busy: false, generation: 0, refresh: None, attached: false, shown: None, seen: None });
    };
    register(wins.clone());
    if let Err(e) = wait_for(rx, wins.len(), READY_TIMEOUT, |m| matches!(m, Msg::Up)) {
        destroy_pool(app);
        return Err(format!("transition pages did not start: {e}"));
    }
    Ok((wins, true))
}

#[cfg(windows)]
fn raw_hwnd(win: &WebviewWindow) -> Result<*mut std::ffi::c_void, String> {
    win.hwnd().map(|h| h.0 as *mut std::ffi::c_void).map_err(|e| e.to_string())
}
#[cfg(not(windows))]
fn raw_hwnd(_win: &WebviewWindow) -> Result<*mut std::ffi::c_void, String> {
    Ok(std::ptr::null_mut())
}

/// Moves a ready window into place and shows it.
fn place(app: &AppHandle, w: &Win, layer: Layer) -> Result<bool, String> {
    crate::log_event(app, "TRACE", "Desktop", &format!("Attaching transition window for {}", w.label), Some(format!("monitor={}x{} at {},{}", w.mon.w, w.mon.h, w.mon.x, w.mon.y)));
    let win = app.get_webview_window(&w.label).ok_or("transition window vanished")?;
    match layer {
        Layer::Desktop => {
            let _ = win.set_size(PhysicalSize::new(w.mon.w, w.mon.h)); // no-op when already that size
            match desktop::attach(raw_hwnd(&win)?, w.mon.x, w.mon.y, w.mon.w as i32, w.mon.h as i32) {
                Ok(cloaked) => {
                    crate::log_event(app, if cloaked { "INFO" } else { "WARN" }, "Desktop",
                        if cloaked { "Desktop window attached and DWM-cloaked" } else { "Desktop window attached using layered transparency fallback" },
                        Some(format!("window={}, monitor={}x{} at {},{}", w.label, w.mon.w, w.mon.h, w.mon.x, w.mon.y)));
                    Ok(cloaked)
                }
                Err(error) => {
                    crate::log_event(app, "ERROR", "Desktop", "Desktop window attachment failed", Some(format!("window={}, error={error}", w.label)));
                    Err(error)
                }
            }
        }
        Layer::Top => {
            win.set_position(PhysicalPosition::new(w.work.x, w.work.y)).map_err(|e| e.to_string())?;
            win.set_size(PhysicalSize::new(w.work.w, w.work.h)).map_err(|e| e.to_string())?;
            win.show().map_err(|e| e.to_string())?;
            // after show(): the GTK backend has no native window to configure before that
            let _ = win.set_ignore_cursor_events(true);
            Ok(false)
        }
    }
}

/// Removes the animation from the screen. Desktop layer: raw Win32 detach (see `desktop::detach`) and
/// give Explorer's wallpaper layer back; top layer: ordinary hide. The page frees its textures afterwards.
fn hide_all(app: &AppHandle, wins: &[Win], layer: Layer) {
    crate::log_event(app, "DEBUG", "Desktop", "Hiding and detaching transition windows", Some(format!("windows={}, layer={:?}", wins.len(), layer)));
    for w in wins {
        if let Some(win) = app.get_webview_window(&w.label) {
            match layer {
                Layer::Desktop => {
                    if let Ok(raw) = raw_hwnd(&win) {
                        desktop::detach(raw);
                    }
                }
                Layer::Top => {
                    let _ = win.hide();
                }
            }
        }
        let _ = app.emit_to(w.label.as_str(), "transition-reset", ());
    }
    // Seamless mode keeps Explorer's wallpaper layer: handing it back is what leaves a blank (black) desktop
    // for a moment, and an unused layer is harmless (live-wallpaper programs leave it in place too).
    let keep = {
        let st = app.state::<AppState>();
        let c = st.cfg.lock().unwrap();
        c.transition_seamless || c.transition_persistent
    };
    if layer == Layer::Desktop && !keep {
        desktop::release_layer();
    }
}

/// Called when the gallery opens. A finished animation lingers (attached to the desktop) while Windows
/// applies the picture; in that state our input is tied to Explorer's and the gallery cannot get the
/// keyboard. Take the animation down right away; the picture is re-applied a moment later instead.
pub fn release_now(app: &AppHandle) {
    let st = app.state::<AppState>();
    let Ok(_turn) = st.apply_lock.try_lock() else { return }; // an animation is running: leave it
    let taken = {
        let mut g = st.anim.lock().unwrap();
        match g.as_mut().filter(|p| p.busy) {
            Some(p) => {
                p.busy = false;
                p.generation += 1; // cancels the pending cleanup of that job
                p.last_used = Instant::now();
                Some((p.wins.clone(), p.layer, p.refresh.take(), p.generation))
            }
            None => None,
        }
    };
    drop(_turn);
    let Some((wins, layer, refresh, generation)) = taken else { return };
    hide_all(app, &wins, layer);
    if let Some((path, fit)) = refresh {
        let app = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(250));
            let st = app.state::<AppState>();
            let _turn = st.apply_lock.lock().unwrap_or_else(|e| e.into_inner());
            // only if nothing else changed the wallpaper meanwhile
            if st.anim.lock().unwrap().as_ref().is_some_and(|p| p.generation == generation) {
                let _ = wallpaper::set(&path, fit);
            }
        });
    }
}

/// Windows steals the keyboard focus while it boots a new browser view; give it back to the gallery.
fn refocus_gallery(app: &AppHandle) {
    for delay in [0u64, 150, 400] {
        std::thread::sleep(Duration::from_millis(delay));
        crate::refocus_overlay(app);
    }
}

/// Prepares the windows ahead of time (called when the gallery opens). No-op when they exist.
pub fn warm(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let st = app.state::<AppState>();
        let (kind, layer) = {
            let c = st.cfg.lock().unwrap();
            (c.transition, c.transition_layer)
        };
        if kind == Transition::Native {
            return;
        }
        let _turn = st.apply_lock.lock().unwrap_or_else(|e| e.into_inner());
        let (tx, rx) = mpsc::channel();
        *st.trans_tx.lock().unwrap() = Some(tx);
        let created = match ensure_pool(&app, &rx, layer) {
            Ok((_, created)) => {
                if let Some(p) = st.anim.lock().unwrap().as_mut() {
                    p.last_used = Instant::now();
                }
                created
            }
            Err(_) => false,
        };
        *st.trans_tx.lock().unwrap() = None;
        drop(_turn);
        if created {
            refocus_gallery(&app);
        }
    });
}

/// Background janitor: destroys the windows once they have been idle for `IDLE`.
pub fn start_reaper(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(15));
        let st = app.state::<AppState>();
        let expired = st.anim.lock().unwrap().as_ref().is_some_and(|p| !p.busy && !p.attached && p.last_used.elapsed() > IDLE);
        if expired {
            let _turn = st.apply_lock.lock().unwrap_or_else(|e| e.into_inner());
            let still = st.anim.lock().unwrap().as_ref().is_some_and(|p| !p.busy && !p.attached && p.last_used.elapsed() > IDLE);
            if still {
                destroy_pool(&app);
            }
        }
    });
}

/// Sets `path` as the wallpaper, animating from the current one when possible.
/// Blocking (about `ms` long): call it from a worker thread, never the UI thread.
///
/// `close_gallery`: close the gallery overlay as soon as the animation is on screen (or right before a plain
/// change), so the desktop work needed to start the animation happens underneath the gallery.
pub fn apply(app: &AppHandle, path: &Path, fit: Fit, kind: Transition, ms: u32, close_gallery: bool) -> Result<(), String> {
    let started_at = Instant::now();
    crate::log_event(app, "TRACE", "Transition", "transition::apply entered", None);
    let st = app.state::<AppState>();
    // one change at a time: a second hotkey press waits for the running animation
    let _turn = st.apply_lock.lock().unwrap_or_else(|e| e.into_inner());
    // hotkeys stay locked until this change is completely finished (see `ChangeGuard`)
    let guard = crate::ChangeGuard::begin(app);

    let (hold, layer, persistent) = {
        let c = st.cfg.lock().unwrap();
        (
            Duration::from_millis(u64::from(c.transition_hold_ms)),
            c.transition_layer,
            c.transition_persistent && c.transition_layer == Layer::Desktop,
        )
    };
    let mut kind = resolve(kind);
    let mut ms = ms;
    let wallpaper_name = path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default();
    crate::log_event_structured(app, "INFO", "Transition", "WallpaperTransition", "STARTED",
        &format!("Transition started for {wallpaper_name}"),
        Some(format!("effect={}, duration={}ms, fit={:?}, layer={:?}, persistent={persistent}", kind.key(), ms, fit, layer)),
        Some(serde_json::json!({
            "wallpaper": wallpaper_name.clone(),
            "effect": kind.key(),
            "duration_ms": ms,
            "fit": format!("{fit:?}"),
            "layer": format!("{layer:?}"),
            "persistent": persistent
        })));
    let mut fallback_reason: Option<String> = None;
    if persistent && kind == Transition::Native {
        // the permanent layer must show every change, including the timed ones: a short fade
        kind = Transition::Fade;
        ms = 500;
    }
    if kind != Transition::Native {
        let old = if persistent { shown_picture(app) } else { None }.or_else(|| current_picture(app));
        if let Some(old) = old {
            if persistent && same(&old, path) {
                if close_gallery {
                    crate::hide_overlay_now(app);
                }
                return Ok(()); // already showing it
            }
            if !same(&old, path) {
                match play(app, &old, path, fit, kind, ms, hold, layer, &guard, close_gallery, persistent, false) {
                    Ok(result) => {
                        match &result {
                            Ok(()) => crate::log_event_structured(
                                app, "INFO", "Transition", "WallpaperTransition", "SUCCESS",
                                "Animated transition completed",
                                Some(format!("wallpaper={}, elapsed={}ms", wallpaper_name, started_at.elapsed().as_millis())),
                                Some(serde_json::json!({
                                    "wallpaper": wallpaper_name.clone(),
                                    "elapsed_ms": started_at.elapsed().as_millis(),
                                    "effect": kind.key()
                                })),
                            ),
                            Err(error) => crate::log_event_structured(
                                app, "ERROR", "Transition", "WallpaperTransition", "FAILED",
                                "Wallpaper setter failed after animation", Some(error.clone()),
                                Some(serde_json::json!({ "wallpaper": wallpaper_name.clone() })),
                            ),
                        }
                        crate::log_event_structured(
                            app,
                            "DEBUG",
                            "Performance",
                            "TransitionTiming",
                            if result.is_ok() { "SUCCESS" } else { "FAILED" },
                            "Wallpaper transition timing recorded",
                            None,
                            Some(serde_json::json!({
                                "wallpaper": wallpaper_name.clone(),
                                "elapsed_ms": started_at.elapsed().as_millis(),
                                "effect": kind.key()
                            })),
                        );
                        return result;
                    }
                    Err(error) => {
                        crate::log_event_structured(app, "WARN", "Transition", "WallpaperTransition", "SKIPPED",
                            "Animated transition unavailable; using normal wallpaper change", Some(error.clone()),
                            Some(serde_json::json!({
                                "wallpaper": wallpaper_name.clone(),
                                "fallback": "windows-wallpaper-api"
                            })));
                        if close_gallery {
                            crate::hide_overlay_now(app);
                        }
                        // Do not automatically use Layer::Top: it can cover desktop icons and open windows.
                        // The normal Windows wallpaper change below is the safe fallback.
                        #[cfg(debug_assertions)]
                        eprintln!("wallflip: animation unavailable; using normal wallpaper change: {error}");
                        fallback_reason = Some(error);
                    }
                }
            }
        }
    }
    if close_gallery {
        crate::hide_overlay_now(app);
    }
    // A plain change must not leave a permanent cover showing the old picture.
    detach_locked(app);
    crate::log_event(app, "DEBUG", "Wallpaper", "Applying wallpaper through the Windows wallpaper API", Some(wallpaper_name.clone()));
    let result = wallpaper::set(path, fit);
    match &result {
        Ok(()) => crate::log_event_structured(
            app, "INFO", "Wallpaper", "WallpaperApiApply", "SUCCESS",
            "Windows wallpaper API completed successfully",
            Some(format!("wallpaper={}, elapsed={}ms", wallpaper_name, started_at.elapsed().as_millis())),
            Some(serde_json::json!({
                "wallpaper": wallpaper_name.clone(),
                "elapsed_ms": started_at.elapsed().as_millis(),
                "fit": format!("{fit:?}")
            })),
        ),
        Err(error) => crate::log_event_structured(
            app, "ERROR", "Wallpaper", "WallpaperApiApply", "FAILED",
            "Windows wallpaper API failed", Some(error.clone()),
            Some(serde_json::json!({ "wallpaper": wallpaper_name.clone() })),
        ),
    }
    if result.is_ok() && fallback_reason.is_some() {
        let warning = "Animated transition unavailable; wallpaper changed normally.".to_string();
        *st.transition_warning.lock().unwrap() = Some(warning.clone());
        let _ = app.emit("transition-warning", warning);
    }
    result
}

/// Flicker diagnostics (Settings > "Flicker test"): each test isolates one possible cause, so a phone video of
/// each says which of them flickers.
///  1 = only Windows changes the wallpaper (none of our windows exists)
///  2 = only our animation runs (Windows' wallpaper is not touched)
///  3 = our window sits still on the desktop while Windows changes the wallpaper underneath it
pub fn diagnose(app: &AppHandle, which: u8, a: &Path, b: &Path, fit: Fit) -> Result<(), String> {
    let st = app.state::<AppState>();
    let _turn = st.apply_lock.lock().unwrap_or_else(|e| e.into_inner());
    let guard = crate::ChangeGuard::begin(app);
    let pause = |ms: u64| std::thread::sleep(Duration::from_millis(ms));
    let hold = Duration::from_millis(1800);
    detach_locked(app);
    match which {
        1 => {
            pause(1500);
            wallpaper::set(b, fit)?;
            pause(4000);
            wallpaper::set(a, fit)?;
            pause(2500);
        }
        2 => {
            play(app, a, b, fit, Transition::Circle, 1200, hold, Layer::Desktop, &guard, false, true, true)?.ok();
            pause(2500);
            play(app, b, a, fit, Transition::Circle, 1200, hold, Layer::Desktop, &guard, false, true, true)?.ok();
            pause(2500);
            detach_locked(app);
        }
        _ => {
            play(app, a, a, fit, Transition::Fade, 150, hold, Layer::Desktop, &guard, false, true, true)?.ok();
            pause(3000);
            wallpaper::set(b, fit)?;
            pause(5000);
            wallpaper::set(a, fit)?;
            pause(4000);
            detach_locked(app);
        }
    }
    Ok(())
}

/// What the permanent layer is showing right now.
fn shown_picture(app: &AppHandle) -> Option<PathBuf> {
    app.state::<AppState>().anim.lock().unwrap().as_ref().filter(|p| p.attached).and_then(|p| p.shown.clone())
}

/// Takes the permanent animation layer off the desktop (caller holds `apply_lock`). The wallpaper Windows
/// holds underneath is the same picture, so it simply shows through.
fn detach_locked(app: &AppHandle) {
    let st = app.state::<AppState>();
    let taken = {
        let mut g = st.anim.lock().unwrap();
        match g.as_mut().filter(|p| p.attached) {
            Some(p) => {
                p.attached = false;
                p.shown = None;
                p.seen = None;
                p.busy = false;
                p.generation += 1;
                Some((p.wins.clone(), p.layer))
            }
            None => None,
        }
    };
    if let Some((wins, layer)) = taken {
        hide_all(app, &wins, layer);
    }
}

/// Settings: the permanent layer was switched off.
pub fn release_persistent(app: &AppHandle) {
    let st = app.state::<AppState>();
    let _turn = st.apply_lock.lock().unwrap_or_else(|e| e.into_inner());
    detach_locked(app);
}

/// The permanent layer covers Windows' own wallpaper, so a change made elsewhere (Windows settings, another
/// program) would be invisible. Look every few seconds and bring the layer up to date when that happens.
pub fn start_persist_watch(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(3));
        let st = app.state::<AppState>();
        let (on, fit, hold, layer) = {
            let c = st.cfg.lock().unwrap();
            (c.transition_persistent, c.fit, Duration::from_millis(u64::from(c.transition_hold_ms)), c.transition_layer)
        };
        if !on {
            continue;
        }
        let Ok(_turn) = st.apply_lock.try_lock() else { continue };
        let state = st.anim.lock().unwrap().as_ref().filter(|p| p.attached).map(|p| (p.shown.clone(), p.seen.clone()));
        let (Some((Some(shown), Some(seen))), Some(cur)) = (state, wallpaper::current()) else { continue };
        if same(&cur, &seen) {
            continue;
        }
        let guard = crate::ChangeGuard::begin(&app);
        if play(&app, &shown, &cur, fit, Transition::Fade, 600, hold, layer, &guard, false, true, true).is_err() {
            detach_locked(&app);
        }
    });
}

/// Outer `Err` = the animation could not run (wallpaper untouched); inner = result of setting it.
#[allow(clippy::too_many_arguments)]
fn play(
    app: &AppHandle,
    old: &Path,
    new: &Path,
    fit: Fit,
    kind: Transition,
    ms: u32,
    hold: Duration,
    layer: Layer,
    guard: &std::sync::Arc<crate::ChangeGuard>,
    close_gallery: bool,
    persistent: bool,
    skip_set: bool,
) -> Result<Result<(), String>, String> {
    let st = app.state::<AppState>();
    let low_memory = st.cfg.lock().unwrap().persistent_low_memory;
    let (tx, rx) = mpsc::channel();
    *st.trans_tx.lock().unwrap() = Some(tx);

    crate::log_event(app, "DEBUG", "Transition", "Preparing transition pool and pages", Some(format!("old={}, new={}", old.file_name().map(|n| n.to_string_lossy()).unwrap_or_default(), new.file_name().map(|n| n.to_string_lossy()).unwrap_or_default())));
    let outcome = (|| -> Result<(Vec<Win>, Result<(), String>, Instant, u64), String> {
        let (wins, created) = ensure_pool(app, &rx, layer)?;
        crate::log_event(app, "DEBUG", "Transition", &format!("Transition pool ready: {} monitor windows", wins.len()), Some(format!("new_pool={created}")));
        let generation = {
            let mut g = st.anim.lock().unwrap();
            let p = g.as_mut().ok_or("transition windows missing")?;
            p.generation += 1;
            p.busy = true;
            p.last_used = Instant::now();
            p.generation
        };

        // 1. hand every page its job; wait until both pictures are decoded
        for w in &wins {
            // centre/tile must keep native pixel size, everything else is shrunk to the screen
            let (qw, qh) = if matches!(fit, Fit::Center | Fit::Tile) { (0, 0) } else { (w.mon.w, w.mon.h) };
            // desktop layer: the window covers the monitor; top layer: only the work area (not the taskbar)
            let area = if layer == Layer::Desktop { w.mon } else { w.work };
            let job = Job {
                from: hex(old),
                to: hex(new),
                kind: &kind.key(),
                ms,
                fit: fit_key(fit),
                w: qw,
                h: qh,
                mw: w.mon.w,
                mh: w.mon.h,
                ox: w.mon.x - area.x,
                oy: w.mon.y - area.y,
                vw: area.w,
                vh: area.h,
                persistent,
                lowmem: persistent && low_memory,
            };
            app.emit_to(w.label.as_str(), "transition-load", &job).map_err(|e| e.to_string())?;
        }
        if let Err(error) = wait_for(&rx, wins.len(), READY_TIMEOUT, |m| matches!(m, Msg::Ready)) {
            crate::log_event(app, "ERROR", "Transition", "Transition pages did not become ready", Some(error.clone()));
            return Err(error);
        }
        crate::log_event(app, "DEBUG", "Transition", "All transition pages reported ready", None);

        // 2. put the windows in place, let them paint both pictures once. A permanent layer is in place already.
        let already = persistent && st.anim.lock().unwrap().as_ref().is_some_and(|p| p.attached);
        // Keep the DWM cloak result for each HWND separately. A monitor may use the layered
        // alpha fallback while another successfully uses DWM cloaking.
        let mut cloak_states = Vec::with_capacity(wins.len());
        if !already {
            for w in &wins {
                cloak_states.push(place(app, w, layer)?);
            }
        }
        for w in &wins {
            let _ = app.emit_to(w.label.as_str(), "transition-show", ());
        }
        if let Err(error) = wait_for(&rx, wins.len(), PAINT_TIMEOUT, |m| matches!(m, Msg::Painted)) {
            crate::log_event(app, "WARN", "Transition", "Transition paint acknowledgement timed out; continuing", Some(error));
        } else {
            crate::log_event(app, "DEBUG", "Transition", "All transition pages painted", None);
        }
        // the windows were attached hidden (their page is black until it has painted): show them now
        if layer == Layer::Desktop && !already {
            std::thread::sleep(ATTACH_SETTLE);
            for (w, was_cloaked) in wins.iter().zip(cloak_states.iter().copied()) {
                let win = app
                    .get_webview_window(&w.label)
                    .ok_or_else(|| format!("transition window {} vanished before reveal", w.label))?;
                let raw = raw_hwnd(&win)?;
                if let Err(error) = desktop::reveal(raw, was_cloaked) {
                    crate::log_event(app, "ERROR", "Desktop", "Desktop window reveal failed", Some(format!("window={}, error={error}", w.label)));
                    return Err(error);
                }
                crate::log_event(app, "INFO", "Desktop", "Desktop window revealed after page paint", Some(format!("window={}, previously_cloaked={was_cloaked}", w.label)));
            }
            if persistent {
                if let Some(p) = st.anim.lock().unwrap().as_mut() {
                    p.attached = true;
                }
            }
        }
        // the animation window is up and painted: now the gallery can go
        if close_gallery {
            crate::hide_overlay_now(app);
        }

        // 3. change the real wallpaper NOW, hidden under the animation: Windows needs a moment to
        //    decode and fade, and that time is spent under cover instead of after the animation
        if layer == Layer::Desktop && !already {
            std::thread::sleep(REVEAL_SETTLE);
        }
        let started = Instant::now();
        let result = std::thread::scope(|scope| {
            let setter = scope.spawn(|| if skip_set { Ok(()) } else { wallpaper::set(new, fit) });
            for w in &wins {
                let _ = app.emit_to(w.label.as_str(), "transition-go", ());
            }
            // a hung page only delays us, it cannot block us
            let _ = wait_for(&rx, wins.len(), Duration::from_millis(u64::from(ms)) + Duration::from_millis(2500), |m| {
                matches!(m, Msg::Done)
            });
            setter.join().unwrap_or_else(|_| Err("wallpaper thread crashed".into()))
        });
        crate::log_event(app, "DEBUG", "Transition", "Transition animation sequence finished", Some(format!("elapsed={}ms", started.elapsed().as_millis())));
        Ok((wins, result, started, generation))
    })();

    *st.trans_tx.lock().unwrap() = None;

    match outcome {
        Err(e) => {
            crate::log_event(app, "ERROR", "Transition", "Transition setup or animation failed", Some(e.clone()));
            // nothing was changed: remove whatever is showing
            let wins = st.anim.lock().unwrap().as_mut().map(|p| {
                p.busy = false;
                p.attached = false;
                p.shown = None;
                p.seen = None;
                p.wins.clone()
            });
            if let Some(wins) = wins {
                hide_all(app, &wins, layer);
            }
            Err(e)
        }
        Ok((_, result, _, generation)) if persistent => {
            // permanent layer: nothing is taken down. Remember what it shows and what Windows says it shows.
            let seen = wallpaper::current();
            if let Some(p) = st.anim.lock().unwrap().as_mut().filter(|p| p.generation == generation) {
                p.busy = false;
                p.last_used = Instant::now();
                p.shown = Some(new.to_path_buf());
                p.seen = seen;
            }
            if result.is_err() {
                st.animated_failure.store(true, Ordering::SeqCst);
            }
            Ok(result)
        }
        Ok((wins, result, started, generation)) => {
            if result.is_err() {
                st.animated_failure.store(true, Ordering::SeqCst);
            } else if layer == Layer::Desktop {
                if let Some(p) = st.anim.lock().unwrap().as_mut().filter(|p| p.generation == generation) {
                    // Re-applying the same picture makes Windows reload it with no cross-fade: the wallpaper layer
                    // goes black for a moment. The seamless mode keeps Explorer's layer, so it never needs it.
                    if !st.cfg.lock().unwrap().transition_seamless {
                        p.refresh = Some((new.to_path_buf(), fit));
                    }
                }
            }
            // Keep covering until Windows has applied the new picture -- but in the background, so the
            // next change is not delayed. A newer job takes over the windows and cancels this cleanup.
            let app = app.clone();
            let guard = guard.clone(); // the change counts as running until the cover is gone
            let ok = result.is_ok();
            let wait = if ok { hold.saturating_sub(started.elapsed()) } else { Duration::ZERO };
            std::thread::spawn(move || {
                std::thread::sleep(wait);
                let st = app.state::<AppState>();
                // no new change may start while we take the animation down
                let _turn = st.apply_lock.lock().unwrap_or_else(|e| e.into_inner());
                let _guard = guard;
                let covered = ok && layer == Layer::Desktop && st.cfg.lock().unwrap().transition_seamless;
                let refresh = {
                    let mut g = st.anim.lock().unwrap();
                    match g.as_mut().filter(|p| p.generation == generation) {
                        Some(p) => {
                            // covered ending: stay "busy" until the cover is gone, so opening the gallery
                            // meanwhile still takes the cover down at once
                            if !covered {
                                p.busy = false;
                            }
                            p.last_used = Instant::now();
                            Some(p.refresh.take())
                        }
                        None => None, // a newer change (or the gallery) owns the windows now
                    }
                };
                match (covered, refresh) {
                    (true, Some(Some((path, fit)))) => {
                        // still covering: repaint the picture first, give it time, only then remove the cover
                        let _ = wallpaper::set(&path, fit);
                        drop(_turn);
                        std::thread::sleep(SETTLE);
                        let _turn = st.apply_lock.lock().unwrap_or_else(|e| e.into_inner());
                        // a newer change or the gallery may have taken the windows over meanwhile
                        let ours = {
                            let mut g = st.anim.lock().unwrap();
                            match g.as_mut().filter(|p| p.generation == generation) {
                                Some(p) => {
                                    p.busy = false;
                                    p.last_used = Instant::now();
                                    true
                                }
                                None => false,
                            }
                        };
                        if ours {
                            hide_all(&app, &wins, layer);
                        }
                    }
                    (_, Some(refresh)) => {
                        if covered {
                            // nothing to repaint: just finish
                            if let Some(p) = st.anim.lock().unwrap().as_mut().filter(|p| p.generation == generation) {
                                p.busy = false;
                            }
                        }
                        hide_all(&app, &wins, layer);
                        if let (true, Some((path, fit))) = (ok, refresh) {
                            // Explorer may leave its wallpaper layer blank after the animation layer is
                            // removed: ask it to paint the (already applied) picture once more
                            std::thread::sleep(Duration::from_millis(200));
                            let _ = wallpaper::set(&path, fit);
                        }
                    }
                    (_, None) => {}
                }
            });
            Ok(result)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hex_roundtrip_including_unicode() {
        for s in ["C:\\Wall papers\\a b.jpg", "/tmp/x/ünï-壁紙.png"] {
            assert_eq!(unhex(&hex(Path::new(s))).as_deref(), Some(Path::new(s)));
        }
        assert!(unhex("").is_none());
        assert!(unhex("abc").is_none());
        assert!(unhex("zz").is_none());
    }

    #[test]
    fn random_never_picks_native_or_random() {
        for _ in 0..50 {
            let t = resolve(Transition::Random);
            assert!(t != Transition::Random && t != Transition::Native);
        }
        assert_eq!(resolve(Transition::Wipe), Transition::Wipe);
    }
}

//! Optional WebView2 memory controls for hidden WebView windows.
//! Runtime status is surfaced in Advanced settings so release builds do not hide failures.

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
#[cfg(windows)]
use std::sync::{Arc, Mutex};

#[derive(Clone, Copy)]
pub enum StatusTarget { Gallery, Animation }

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TargetStatus { pub state: String, pub message: String }

impl TargetStatus {
    fn idle(message: &str) -> Self { Self { state: "idle".into(), message: message.into() } }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeStatus { pub gallery: TargetStatus, pub animation: TargetStatus }

impl Default for RuntimeStatus {
    fn default() -> Self {
        Self {
            gallery: TargetStatus::idle("No WebView2 memory request has been made yet."),
            animation: TargetStatus::idle("No idle, hidden animation windows are available yet."),
        }
    }
}

fn publish_status(app: &AppHandle, target: StatusTarget, state: &str, message: impl Into<String>) {
    let snapshot = {
        let mut status = app.state::<crate::AppState>().memory_status.lock().unwrap();
        let value = TargetStatus { state: state.into(), message: message.into() };
        match target {
            StatusTarget::Gallery => status.gallery = value,
            StatusTarget::Animation => status.animation = value,
        }
        status.clone()
    };
    let _ = app.emit("memory-status", snapshot);
}

pub fn set_animation_memory_status(app: &AppHandle, state: &str, message: impl Into<String>) {
    publish_status(app, StatusTarget::Animation, state, message);
}

#[cfg(windows)]
fn apply_to_window(window: &tauri::WebviewWindow, low: bool) -> Result<(), String> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows::core::Interface;

    let target = if low { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
    let result_slot = Arc::new(Mutex::new(None));
    let callback_slot = Arc::clone(&result_slot);

    window.with_webview(move |webview| {
        // Tauri supplies a live WebView on its UI thread. Query the lowest
        // interface version that exposes SetMemoryUsageTargetLevel.
        let result = unsafe {
            webview.controller().CoreWebView2()
                .map_err(|error| error.to_string())
                .and_then(|core| core.cast::<ICoreWebView2_19>()
                    .map_err(|error| format!("This WebView2 runtime does not support the required memory API: {error}")))
                .and_then(|core| core.SetMemoryUsageTargetLevel(target).map_err(|error| error.to_string()))
        };
        *callback_slot.lock().unwrap() = Some(result);
    }).map_err(|error| format!("Could not access the WebView2 window: {error}"))?;

    result_slot.lock().unwrap().take()
        .unwrap_or_else(|| Err("WebView2 did not run the memory-target callback.".into()))
}

#[cfg(windows)]
fn set_one_window(app: &AppHandle, label: &str, low: bool) -> Result<(), String> {
    let Some(window) = app.get_webview_window(label) else {
        return Err(format!("WebView window '{label}' was not found."));
    };
    apply_to_window(&window, low)
}

pub fn set_gallery_memory_level(app: &AppHandle, low: bool) {
    #[cfg(windows)]
    {
        publish_status(app, StatusTarget::Gallery, "pending",
            if low { "Requesting the low-memory target…" } else { "Restoring the normal memory target…" });
        match set_one_window(app, "main", low) {
            Ok(()) => publish_status(app, StatusTarget::Gallery, "applied",
                if low {
                    "WebView2 accepted the low-memory target request. Actual reclamation is best-effort."
                } else {
                    "WebView2 accepted the normal memory target request."
                }),
            Err(error) => publish_status(app, StatusTarget::Gallery, "failed", format!("Memory-target request failed: {error}")),
        }
    }
    #[cfg(not(windows))]
    {
        let _ = low;
        publish_status(app, StatusTarget::Gallery, "unsupported", "WebView2 memory targeting is only available on Windows.");
    }
}

/// Applies a target to a known set of idle, hidden transition WebViews. Callers
/// must verify the pool is not busy/attached and the native windows are hidden.
pub fn set_animation_memory_level(app: &AppHandle, labels: &[String], low: bool) {
    #[cfg(windows)]
    {
        if labels.is_empty() {
            publish_status(app, StatusTarget::Animation, "idle", "No idle, hidden animation windows are currently available.");
            return;
        }
        publish_status(app, StatusTarget::Animation, "pending",
            if low { "Requesting low-memory mode for idle, hidden animation windows…" } else { "Restoring normal memory mode for animation windows…" });

        let mut failures = Vec::new();
        for label in labels {
            if let Err(error) = set_one_window(app, label, low) {
                failures.push(format!("{label}: {error}"));
            }
        }
        if failures.is_empty() {
            publish_status(app, StatusTarget::Animation, "applied",
                if low {
                    format!("Low-memory target accepted for {} idle, hidden animation WebView(s).", labels.len())
                } else {
                    format!("Normal memory target accepted for {} animation WebView(s).", labels.len())
                });
        } else {
            publish_status(app, StatusTarget::Animation, "failed",
                format!("Could not update every animation WebView: {}", failures.join("; ")));
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (labels, low);
        publish_status(app, StatusTarget::Animation, "unsupported", "Animation WebView memory targeting is only available on Windows.");
    }
}

/// Sends a moderate Chromium memory-pressure notification to the gallery's
/// WebView2 instance. This remains experimental and does not promise GPU reclamation.
#[cfg(windows)]
pub fn send_moderate_pressure_hint(app: &AppHandle) {
    use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
    use windows::core::w;

    let Some(window) = app.get_webview_window("main") else { return; };
    let _ = window.with_webview(|webview| {
        let completed = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|result, _| {
            if let Err(error) = result {
                #[cfg(debug_assertions)]
                eprintln!("wallflip: Chromium memory-pressure hint completion failed: {error}");
            }
            Ok(())
        }));
        // SAFETY: Tauri invokes this closure on the UI thread with a live view.
        let result = unsafe {
            webview.controller().CoreWebView2().and_then(|core| {
                core.CallDevToolsProtocolMethod(
                    w!("Memory.simulatePressureNotification"),
                    w!(r#"{"level":"moderate"}"#),
                    &completed,
                )
            })
        };
        if let Err(error) = result {
            #[cfg(debug_assertions)]
            eprintln!("wallflip: Chromium memory-pressure hint was unavailable: {error}");
        }
    });
}

#[cfg(not(windows))]
pub fn send_moderate_pressure_hint(_app: &AppHandle) {}

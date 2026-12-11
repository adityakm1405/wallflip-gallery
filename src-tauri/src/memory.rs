//! Optional WebView2 memory controls for hidden WebView windows.
//! Runtime status is surfaced in Advanced settings so release builds do not hide failures.

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

#[cfg(windows)]
use std::sync::{mpsc, Arc, Mutex};
#[cfg(windows)]
use std::time::Duration;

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
        let app_state = app.state::<crate::AppState>();
        let mut status = app_state.memory_status.lock().unwrap();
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
fn queue_target<F>(window: &tauri::WebviewWindow, low: bool, on_complete: F) -> Result<(), String>
where
    F: FnOnce(Result<(), String>) + Send + 'static,
{
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows::core::Interface;

    let target = if low { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
    window.with_webview(move |webview| {
        // Tauri dispatches this closure to the WebView's UI thread. Report the
        // COM result from inside the callback, not when the dispatch is queued.
        let result = unsafe {
            webview.controller().CoreWebView2()
                .map_err(|error| error.to_string())
                .and_then(|core| core.cast::<ICoreWebView2_19>()
                    .map_err(|error| format!("This WebView2 runtime does not support the required memory API: {error}")))
                .and_then(|core| core.SetMemoryUsageTargetLevel(target).map_err(|error| error.to_string()))
        };
        on_complete(result);
    }).map_err(|error| format!("Could not schedule WebView2 access: {error}"))
}

#[cfg(windows)]
fn gallery_result(app: &AppHandle, low: bool, result: Result<(), String>) {
    match result {
        Ok(()) => publish_status(app, StatusTarget::Gallery, "applied",
            if low {
                "WebView2 accepted the low-memory target request. Actual reclamation is best-effort."
            } else {
                "WebView2 accepted the normal memory target request."
            }),
        Err(error) => publish_status(app, StatusTarget::Gallery, "failed", format!("Memory-target request failed: {error}")),
    }
}

pub fn set_gallery_memory_level(app: &AppHandle, low: bool) {
    #[cfg(windows)]
    {
        publish_status(app, StatusTarget::Gallery, "pending",
            if low { "Requesting the low-memory target…" } else { "Restoring the normal memory target…" });
        let Some(window) = app.get_webview_window("main") else {
            publish_status(app, StatusTarget::Gallery, "failed", "The gallery WebView window was not found.");
            return;
        };
        let callback_app = app.clone();
        let queued = queue_target(&window, low, move |result| gallery_result(&callback_app, low, result));
        if let Err(error) = queued {
            gallery_result(app, low, Err(error));
        }
    }
    #[cfg(not(windows))]
    {
        let _ = low;
        publish_status(app, StatusTarget::Gallery, "unsupported", "WebView2 memory targeting is only available on Windows.");
    }
}

#[cfg(windows)]
#[derive(Default)]
struct AnimationBatch {
    total: usize,
    completed: usize,
    failures: Vec<String>,
}

#[cfg(windows)]
fn finish_animation_request(
    app: &AppHandle,
    batch: &Arc<Mutex<AnimationBatch>>,
    label: &str,
    result: Result<(), String>,
) {
    let final_result = {
        let mut progress = batch.lock().unwrap();
        progress.completed += 1;
        if let Err(error) = result {
            progress.failures.push(format!("{label}: {error}"));
        }
        if progress.completed == progress.total {
            Some((progress.total, std::mem::take(&mut progress.failures)))
        } else {
            None
        }
    };

    if let Some((total, failures)) = final_result {
        if failures.is_empty() {
            publish_status(app, StatusTarget::Animation, "applied",
                format!("WebView2 accepted the memory target for all {total} idle, hidden animation window(s)."));
        } else {
            publish_status(app, StatusTarget::Animation, "failed",
                format!("Could not update every animation WebView: {}", failures.join("; ")));
        }
    }
}

/// Queues best-effort memory-target changes for a set of already-verified hidden
/// animation windows. Completion status is published from each UI-thread callback.
pub fn set_animation_memory_level(app: &AppHandle, labels: &[String], low: bool) {
    #[cfg(windows)]
    {
        if labels.is_empty() {
            publish_status(app, StatusTarget::Animation, "idle", "No idle, hidden animation windows are currently available.");
            return;
        }
        publish_status(app, StatusTarget::Animation, "pending",
            if low { "Requesting low-memory mode for idle, hidden animation windows…" } else { "Restoring normal memory mode for animation windows…" });

        let batch = Arc::new(Mutex::new(AnimationBatch { total: labels.len(), ..AnimationBatch::default() }));
        for label in labels {
            let Some(window) = app.get_webview_window(label) else {
                finish_animation_request(app, &batch, label, Err(format!("WebView window '{label}' was not found.")));
                continue;
            };
            let callback_app = app.clone();
            let callback_batch = Arc::clone(&batch);
            let callback_label = label.clone();
            if let Err(error) = queue_target(&window, low, move |result| {
                finish_animation_request(&callback_app, &callback_batch, &callback_label, result);
            }) {
                finish_animation_request(app, &batch, label, Err(error));
            }
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (labels, low);
        publish_status(app, StatusTarget::Animation, "unsupported", "Animation WebView memory targeting is only available on Windows.");
    }
}

/// Restores Normal and waits for the UI-thread COM calls to complete. Transitions
/// must not begin until this has succeeded for every animation WebView.
#[cfg(windows)]
pub fn restore_animation_memory_before_transition(app: &AppHandle, labels: &[String]) -> Result<(), String> {
    let Some(total) = (!labels.is_empty()).then_some(labels.len()) else {
        return Ok(());
    };
    publish_status(app, StatusTarget::Animation, "pending", "Restoring the normal memory target before the transition…");

    let mut failures = Vec::new();
    for label in labels {
        let Some(window) = app.get_webview_window(label) else {
            failures.push(format!("{label}: window not found"));
            continue;
        };
        let (tx, rx) = mpsc::sync_channel(1);
        if let Err(error) = queue_target(&window, false, move |result| { let _ = tx.send(result); }) {
            failures.push(format!("{label}: {error}"));
            continue;
        }
        match rx.recv_timeout(Duration::from_secs(5)) {
            Ok(Ok(())) => {}
            Ok(Err(error)) => failures.push(format!("{label}: {error}")),
            Err(error) => failures.push(format!("{label}: normal-target request did not complete ({error})")),
        }
    }

    if failures.is_empty() {
        publish_status(app, StatusTarget::Animation, "applied",
            format!("Normal memory target restored for all {total} animation WebView(s)."));
        Ok(())
    } else {
        let message = format!("Transition not started because Normal mode could not be confirmed: {}", failures.join("; "));
        publish_status(app, StatusTarget::Animation, "failed", message.clone());
        Err(message)
    }
}

#[cfg(not(windows))]
pub fn restore_animation_memory_before_transition(_app: &AppHandle, _labels: &[String]) -> Result<(), String> {
    Ok(())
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

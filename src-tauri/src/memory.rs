//! Optional WebView2 memory controls for the hidden gallery window.
//!
//! MemoryUsageTargetLevel is the supported WebView2 API. The DevTools pressure
//! notification is a separate, experimental diagnostic hint and is never sent
//! unless the user explicitly enables it.

use tauri::AppHandle;
#[cfg(windows)]
use tauri::Manager;

#[cfg(windows)]
pub fn set_gallery_memory_level(app: &AppHandle, low: bool) {
    use wry::{MemoryUsageLevel, WebViewExtWindows};

    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let level = if low {
        MemoryUsageLevel::Low
    } else {
        MemoryUsageLevel::Normal
    };

    let _ = window.with_webview(move |webview| {
        if let Err(error) = webview.set_memory_usage_level(level) {
            #[cfg(debug_assertions)]
            eprintln!("wallflip: could not set WebView2 memory target: {error}");
        }
    });
}

#[cfg(not(windows))]
pub fn set_gallery_memory_level(_app: &AppHandle, _low: bool) {}

/// Sends a *moderate* Chromium memory-pressure notification to the gallery's
/// WebView2 instance. This is experimental and does not promise GPU reclamation.
#[cfg(windows)]
pub fn send_moderate_pressure_hint(app: &AppHandle) {
    use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
    use windows::core::w;
    use wry::WebViewExtWindows;

    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let _ = window.with_webview(|webview| {
        let completed = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|result, _| {
            if let Err(error) = result {
                #[cfg(debug_assertions)]
                eprintln!("wallflip: Chromium memory-pressure hint completion failed: {error}");
            }
            Ok(())
        }));
        // SAFETY: This is a DevTools protocol call on the live WebView2 instance,
        // from the UI-thread callback provided by Tauri's with_webview hook.
        let result = unsafe {
            webview.webview().CallDevToolsProtocolMethod(
                w!("Memory.simulatePressureNotification"),
                w!(r#"{"level":"moderate"}"#),
                &completed,
            )
        };
        if let Err(error) = result {
            #[cfg(debug_assertions)]
            eprintln!("wallflip: Chromium memory-pressure hint was unavailable: {error}");
        }
    });
}

#[cfg(not(windows))]
pub fn send_moderate_pressure_hint(_app: &AppHandle) {}

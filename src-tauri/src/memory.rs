//! Optional WebView2 memory controls for the hidden gallery window.
//!
//! The official WebView2 memory-usage target is used for the hidden gallery.
//! A separate DevTools pressure notification is exposed only as an explicitly
//! enabled experiment; neither option guarantees GPU-memory reclamation.

use tauri::AppHandle;
#[cfg(windows)]
use tauri::Manager;

#[cfg(windows)]
pub fn set_gallery_memory_level(app: &AppHandle, low: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_20,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows::core::Interface;

    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let target = if low {
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
    } else {
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
    };

    let _ = window.with_webview(move |webview| {
        // Tauri's PlatformWebview exposes the WebView2 controller. Query the
        // newer CoreWebView2 interface that owns MemoryUsageTargetLevel.
        // SAFETY: Tauri invokes this closure on the UI thread with a live view.
        let result = unsafe {
            webview
                .controller()
                .CoreWebView2()
                .and_then(|core| core.cast::<ICoreWebView2_20>())
                .and_then(|core| core.SetMemoryUsageTargetLevel(target))
        };
        if let Err(error) = result {
            #[cfg(debug_assertions)]
            eprintln!("wallflip: could not set WebView2 memory target: {error}");
        }
    });
}

#[cfg(not(windows))]
pub fn set_gallery_memory_level(_app: &AppHandle, _low: bool) {}

/// Sends a moderate Chromium memory-pressure notification to the gallery's
/// WebView2 instance. This is experimental and does not promise GPU reclamation.
#[cfg(windows)]
pub fn send_moderate_pressure_hint(app: &AppHandle) {
    use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
    use windows::core::w;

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

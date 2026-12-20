//! Optional WebView2 memory controls for the hidden gallery window.

use tauri::{AppHandle, Manager};

#[cfg(windows)]
pub fn set_gallery_memory_level(app: &AppHandle, low: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19,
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

    let target_name = if low { "low" } else { "normal" };
    crate::log_event_structured(app, "DEBUG", "Memory", "WebViewMemoryTarget", "STARTED",
        "Updating the gallery WebView2 memory target", None,
        Some(serde_json::json!({ "target": target_name })));

    // Tauri dispatches this closure to the WebView's UI thread.
    let app_for_callback = app.clone();
    let result = window.with_webview(move |webview| {
        let result = unsafe {
            webview.controller().CoreWebView2()
                .map_err(|error| error.to_string())
                .and_then(|core| core.cast::<ICoreWebView2_19>()
                    .map_err(|error| format!("WebView2 memory targeting is unavailable: {error}")))
                .and_then(|core| core.SetMemoryUsageTargetLevel(target).map_err(|error| error.to_string()))
        };
        match result {
            Ok(()) => crate::log_event_structured(&app_for_callback, "DEBUG", "Memory",
                "WebViewMemoryTarget", "SUCCESS", "Gallery WebView2 memory target updated", None,
                Some(serde_json::json!({ "target": target_name }))),
            Err(error) => {
                crate::log_event_structured(&app_for_callback, "WARN", "Memory",
                    "WebViewMemoryTarget", "FAILED", "Could not set the gallery WebView2 memory target",
                    Some(error.to_string()), Some(serde_json::json!({ "target": target_name })));
                eprintln!("wallflip: could not set the gallery WebView2 memory target: {error}");
            }
        }
    });
    if let Err(error) = result {
        crate::log_event_structured(app, "WARN", "Memory", "WebViewMemoryTarget", "FAILED",
            "Could not access the gallery WebView2", Some(error.to_string()),
            Some(serde_json::json!({ "target": target_name })));
        eprintln!("wallflip: could not access the gallery WebView2: {error}");
    }
}

#[cfg(not(windows))]
pub fn set_gallery_memory_level(_app: &AppHandle, _low: bool) {}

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

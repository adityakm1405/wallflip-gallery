use serde::Serialize;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_updater::UpdaterExt;

#[derive(Clone, Serialize)]
pub struct UpdateNotice {
    pub version: String,
    pub notes: Option<String>,
}

async fn check(app: &AppHandle) -> Result<Option<UpdateNotice>, String> {
    let updater = app.updater_builder().build().map_err(|e| e.to_string())?;
    let update = updater.check().await.map_err(|e| e.to_string())?;
    Ok(update.map(|u| UpdateNotice { version: u.version, notes: u.body }))
}

pub fn check_on_startup(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        match check(&app).await {
            Ok(Some(info)) => {
                log_update(&app, "INFO", "A signed update is available", Some(info.version));
                show_notification(&app);
            }
            Ok(None) => log_update(&app, "DEBUG", "Application is up to date", None),
            Err(error) => log_update(&app, "WARN", "Automatic update check failed", Some(error)),
        }
    });
}

fn log_update(app: &AppHandle, level: &str, message: &str, details: Option<String>) {
    crate::log_event(app, level, "Updates", message, details);
}

fn show_notification(app: &AppHandle) {
    if let Some(existing) = app.get_webview_window("update-notification") {
        let _ = existing.show();
        let _ = existing.set_focus();
        return;
    }
    let (x, y) = app.primary_monitor().ok().flatten().map(|monitor| {
        let scale = monitor.scale_factor();
        let position = monitor.position();
        let size = monitor.size();
        (position.x as f64 / scale + size.width as f64 / scale - 384.0,
         position.y as f64 / scale + 24.0)
    }).unwrap_or((1000.0, 24.0));

    if let Err(error) = WebviewWindowBuilder::new(app, "update-notification", WebviewUrl::App("notification.html".into()))
        .title("WallFlip update")
        .inner_size(360.0, 176.0)
        .position(x, y)
        .decorations(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .visible(true)
        .build()
    {
        log_update(app, "ERROR", "Could not show update notification", Some(error.to_string()));
    }
}

#[tauri::command]
pub async fn check_for_update(app: AppHandle) -> Result<Option<UpdateNotice>, String> {
    check(&app).await
}

#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    let updater = app.updater_builder().build().map_err(|e| e.to_string())?;
    let update = updater.check().await.map_err(|e| e.to_string())?
        .ok_or_else(|| "No update is currently available.".to_string())?;
    log_update(&app, "INFO", "Starting signed update installation", Some(update.version.clone()));
    update.download_and_install(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
    Ok(())
}

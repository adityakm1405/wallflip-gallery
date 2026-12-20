use base64::{engine::general_purpose::STANDARD, Engine as _};
use minisign_verify::{PublicKey, Signature};
use serde::{Deserialize, Serialize};
use std::{env, fs, path::PathBuf, process::Command};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_updater::UpdaterExt;

const PUBLIC_KEY_FILE: &str = "untrusted comment: minisign public key: 6A4E5428117DEF50\nRWRQ730RKFROahSnD+Ul22Ec5J32SaOmjrLotm3VXpJ1tDho07KCMqrq";
const RELEASE_API: &str = "https://api.github.com/repos/adityakm1405/wallflip-gallery/releases/latest";
const OFFICIAL_RELEASE_PREFIX: &str = "https://github.com/adityakm1405/wallflip-gallery/releases/download/";

fn decode_tauri_signature(encoded: &str) -> Result<String, String> {
    let bytes = STANDARD.decode(encoded.trim())
        .map_err(|e| format!("The Tauri signature is not valid Base64: {e}"))?;
    String::from_utf8(bytes)
        .map_err(|e| format!("The decoded Tauri signature is not valid UTF-8: {e}"))
}

#[cfg(test)]
mod signature_tests {
    use super::*;

    #[test]
    fn decodes_tauri_base64_wrapped_signature_file() {
        let minisign_file = "untrusted comment: signature from minisign secret key\nAQID\n";
        let encoded = STANDARD.encode(minisign_file);
        assert_eq!(decode_tauri_signature(&encoded).unwrap(), minisign_file);
    }

    #[test]
    fn requires_the_signed_version_in_the_trusted_comment() {
        assert!(trusted_comment_has_version(
            "timestamp:123\tfile:WallFlip.exe\tversion:2.7.1",
            "2.7.1"
        ));
        assert!(!trusted_comment_has_version(
            "timestamp:123\tfile:WallFlip.exe\tversion:2.6.0",
            "2.7.1"
        ));
    }

    #[test]
    fn versioned_release_urls_use_the_installed_version_tag() {
        assert_eq!(
            versioned_release_page_url("2.8.0"),
            "https://github.com/adityakm1405/wallflip-gallery/releases/tag/v2.8.0"
        );
        assert_eq!(
            versioned_release_api_url("2.7.0"),
            "https://api.github.com/repos/adityakm1405/wallflip-gallery/releases/tags/v2.7.0"
        );
    }
}

#[derive(Clone, Serialize)]
pub struct UpdateNotice {
    pub version: String,
    pub notes: Option<String>,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseNotes {
    pub version: String,
    pub notes: String,
    pub release_url: String,
}

#[derive(Deserialize)]
struct GitHubRelease {
    tag_name: String,
    html_url: String,
    body: Option<String>,
    draft: bool,
    prerelease: bool,
    assets: Vec<ReleaseAsset>,
}

#[derive(Deserialize)]
struct ReleaseAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Deserialize)]
struct ReleaseManifest {
    version: String,
}

async fn release_manifest_version(release: &GitHubRelease) -> Result<semver::Version, String> {
    let manifest_url = release_asset(release, "latest.json")?;
    let client = reqwest::Client::builder()
        .user_agent("WallFlip-Updater")
        .build().map_err(|e| e.to_string())?;
    let response = client.get(manifest_url).send().await.map_err(|e| e.to_string())?
        .error_for_status().map_err(|e| e.to_string())?;
    let manifest: ReleaseManifest = response.json().await.map_err(|e| e.to_string())?;
    semver::Version::parse(manifest.version.trim_start_matches('v'))
        .map_err(|e| format!("Invalid version in latest.json: {e}"))
}

fn trusted_comment_has_version(trusted_comment: &str, version: &str) -> bool {
    let expected = format!("version:{version}");
    trusted_comment.split('\t').any(|field| field.trim() == expected)
}

fn is_portable_install() -> bool {
    let Ok(exe) = env::current_exe() else { return true };
    let path = exe.to_string_lossy().to_lowercase();
    let installed = env::var("LOCALAPPDATA").unwrap_or_default().to_lowercase();
    let installed_path = format!("{}\\programs\\wallflip\\", installed.trim_end_matches('\\').trim_end_matches('/'));
    !path.starts_with(&installed_path)
}

async fn latest_release() -> Result<GitHubRelease, String> {
    let client = reqwest::Client::builder()
        .user_agent("WallFlip-Updater")
        .build().map_err(|e| e.to_string())?;
    let response = client.get(RELEASE_API).header("Accept", "application/vnd.github+json")
        .send().await.map_err(|e| e.to_string())?
        .error_for_status().map_err(|e| e.to_string())?;
    let release: GitHubRelease = response.json().await.map_err(|e| e.to_string())?;
    if release.draft || release.prerelease || !release.html_url.starts_with("https://github.com/adityakm1405/wallflip-gallery/releases/tag/") {
        return Err("GitHub did not return a stable official WallFlip release.".into());
    }
    Ok(release)
}

fn release_asset(release: &GitHubRelease, name: &str) -> Result<String, String> {
    let url = release.assets.iter().find(|asset| asset.name.eq_ignore_ascii_case(name))
        .map(|asset| asset.browser_download_url.clone())
        .ok_or_else(|| format!("The release is missing {name}."))?;
    if !url.starts_with(OFFICIAL_RELEASE_PREFIX) {
        return Err("GitHub returned an unexpected update asset URL.".into());
    }
    Ok(url)
}

fn versioned_release_page_url(version: &str) -> String {
    format!("https://github.com/adityakm1405/wallflip-gallery/releases/tag/v{version}")
}

fn versioned_release_api_url(version: &str) -> String {
    format!("https://api.github.com/repos/adityakm1405/wallflip-gallery/releases/tags/v{version}")
}

async fn release_notes_for_version(version: &str) -> Result<ReleaseNotes, String> {
    let parsed = semver::Version::parse(version.trim_start_matches('v'))
        .map_err(|error| format!("Invalid installed version for release notes lookup: {error}"))?;
    let version = parsed.to_string();
    let expected_tag = format!("v{version}");
    let client = reqwest::Client::builder()
        .user_agent("WallFlip-ReleaseNotes")
        .build()
        .map_err(|error| error.to_string())?;
    let response = client
        .get(versioned_release_api_url(&version))
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|error| format!("Could not fetch release notes for WallFlip v{version}: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not fetch the v{version} WallFlip release: {error}"))?;
    let release: GitHubRelease = response
        .json()
        .await
        .map_err(|error| format!("Could not read the v{version} WallFlip release: {error}"))?;

    let expected_url = versioned_release_page_url(&version);
    if release.tag_name != expected_tag
        || release.draft
        || release.prerelease
        || release.html_url != expected_url
    {
        return Err(format!("GitHub did not return the stable official WallFlip v{version} release."));
    }

    Ok(ReleaseNotes {
        version,
        notes: release.body.unwrap_or_default(),
        release_url: release.html_url,
    })
}

fn pending_release_marker(version: String) -> ReleaseNotes {
    ReleaseNotes {
        release_url: versioned_release_page_url(&version),
        version,
        notes: String::new(),
    }
}

fn pending_release_notes_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|directory| directory.join("post-update-release-notes.json"))
        .map_err(|error| error.to_string())
}

fn save_pending_release_notes(app: &AppHandle, notes: &ReleaseNotes) -> Result<(), String> {
    let path = pending_release_notes_path(app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let content = serde_json::to_vec(notes).map_err(|error| error.to_string())?;
    fs::write(path, content).map_err(|error| error.to_string())
}

fn discard_pending_release_notes(app: &AppHandle) {
    if let Ok(path) = pending_release_notes_path(app) {
        let _ = fs::remove_file(path);
    }
}

pub fn has_pending_release_notes(app: &AppHandle) -> bool {
    let Ok(path) = pending_release_notes_path(app) else { return false; };
    let Ok(content) = fs::read_to_string(&path) else { return false; };
    match serde_json::from_str::<ReleaseNotes>(&content) {
        Ok(notes) if notes.version == env!("CARGO_PKG_VERSION") => true,
        _ => {
            let _ = fs::remove_file(path);
            false
        }
    }
}

#[tauri::command]
pub async fn take_post_update_release_notes(app: AppHandle) -> Result<Option<ReleaseNotes>, String> {
    let path = pending_release_notes_path(&app)?;
    let content = match fs::read_to_string(&path) {
        Ok(content) => content,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.to_string()),
    };

    let marker = match serde_json::from_str::<ReleaseNotes>(&content) {
        Ok(marker) if marker.version == env!("CARGO_PKG_VERSION") => marker,
        _ => {
            let _ = fs::remove_file(path);
            return Ok(None);
        }
    };

    // Keep the marker until the installed version's release notes have been fetched successfully.
    let notes = release_notes_for_version(&marker.version).await?;
    fs::remove_file(path).map_err(|error| error.to_string())?;
    Ok(Some(notes))
}

#[tauri::command]
pub async fn get_installed_version_release_notes() -> Result<ReleaseNotes, String> {
    release_notes_for_version(env!("CARGO_PKG_VERSION")).await
}

async fn check(app: &AppHandle) -> Result<Option<UpdateNotice>, String> {
    if is_portable_install() {
        let release = latest_release().await?;
        let latest = release_manifest_version(&release).await?;
        let current = semver::Version::parse(env!("CARGO_PKG_VERSION"))
            .map_err(|e| format!("Invalid installed version: {e}"))?;
        if latest > current {
            Ok(Some(UpdateNotice { version: latest.to_string(), notes: None }))
        } else {
            Ok(None)
        }
    } else {
        let updater = app.updater_builder().build().map_err(|e| e.to_string())?;
        let update = updater.check().await.map_err(|e| e.to_string())?;
        Ok(update.map(|u| UpdateNotice { version: u.version, notes: u.body }))
    }
}

pub fn check_on_startup(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        match check(&app).await {
            Ok(Some(info)) => {
                log_update(&app, "INFO", "UpdateCheck", "SUCCESS", "A signed update is available", Some(info.version));
                show_notification(&app);
            }
            Ok(None) => log_update(&app, "DEBUG", "UpdateCheck", "COMPLETED", "Application is up to date", None),
            Err(error) => log_update(&app, "WARN", "UpdateCheck", "FAILED", "Automatic update check failed", Some(error)),
        }
    });
}

fn log_update(app: &AppHandle, level: &str, event: &str, outcome: &str, message: &str, details: Option<String>) {
    crate::log_event_structured(app, level, "Updates", event, outcome, message, details, None);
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
        log_update(app, "ERROR", "UpdateNotification", "FAILED", "Could not show update notification", Some(error.to_string()));
    }
}

#[tauri::command]
pub async fn check_for_update(app: AppHandle) -> Result<Option<UpdateNotice>, String> {
    check(&app).await
}

async fn install_portable_update(app: &AppHandle) -> Result<(), String> {
    let release = latest_release().await?;
    let latest = release_manifest_version(&release).await?;
    let current = semver::Version::parse(env!("CARGO_PKG_VERSION")).map_err(|e| e.to_string())?;
    if latest <= current { return Err("No newer portable update is available.".into()); }

    let portable_url = release_asset(&release, "WallFlip-portable.exe")?;
    let portable_sig_url = release_asset(&release, "WallFlip-portable.exe.sig")?;
    let helper_url = release_asset(&release, "WallFlip-portable-updater.exe")?;
    let helper_sig_url = release_asset(&release, "WallFlip-portable-updater.exe.sig")?;

    let target = env::current_exe().map_err(|e| e.to_string())?;
    let parent = target.parent().ok_or("Could not locate the portable application folder.")?;
    let probe = parent.join(".wallflip-write-test");
    fs::write(&probe, b"test").map_err(|_| "The portable app folder is not writable. Move WallFlip to a user-writable folder before updating.".to_string())?;
    let _ = fs::remove_file(&probe);

    let client = reqwest::Client::builder().user_agent("WallFlip-Updater").build().map_err(|e| e.to_string())?;
    let helper_bytes = client.get(&helper_url).send().await.map_err(|e| e.to_string())?
        .error_for_status().map_err(|e| e.to_string())?.bytes().await.map_err(|e| e.to_string())?;
    let helper_signature = client.get(&helper_sig_url).send().await.map_err(|e| e.to_string())?
        .error_for_status().map_err(|e| e.to_string())?.text().await.map_err(|e| e.to_string())?;
    let key = PublicKey::decode(PUBLIC_KEY_FILE).map_err(|e| e.to_string())?;
    let signature_text = decode_tauri_signature(&helper_signature)?;
    let signature = Signature::decode(&signature_text)
        .map_err(|e| format!("The downloaded updater signature is not valid Minisign data: {e}"))?;
    key.verify(&helper_bytes, &signature, false).map_err(|_| "The portable updater helper failed signature verification.".to_string())?;
    if !trusted_comment_has_version(signature.trusted_comment(), &latest.to_string()) {
        return Err("The portable updater helper signature does not match the release manifest version.".into());
    }

    let helper_path: PathBuf = env::temp_dir().join(format!("WallFlip-portable-updater-{}.exe", std::process::id()));
    fs::write(&helper_path, &helper_bytes).map_err(|e| e.to_string())?;
    let pending_notes = pending_release_marker(latest.to_string());
    save_pending_release_notes(app, &pending_notes)?;
    let mut command = Command::new(&helper_path);
    command.args([
        std::process::id().to_string(),
        target.to_string_lossy().into_owned(),
        portable_url,
        portable_sig_url,
        PUBLIC_KEY_FILE.to_string(),
        latest.to_string(),
    ]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    if let Err(error) = command.spawn() {
        discard_pending_release_notes(app);
        return Err(format!("Could not launch the portable updater helper: {error}"));
    }
    log_update(app, "INFO", "UpdateInstall", "STARTED", "Portable update helper launched", Some(latest.to_string()));
    app.exit(0);
    Ok(())
}

#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    if is_portable_install() {
        return install_portable_update(&app).await;
    }
    let updater = app.updater_builder().build().map_err(|e| e.to_string())?;
    let update = updater.check().await.map_err(|e| e.to_string())?
        .ok_or_else(|| "No update is currently available.".to_string())?;
    log_update(&app, "INFO", "UpdateInstall", "STARTED", "Starting signed installer update", Some(update.version.clone()));
    let release = latest_release().await?;
    let release_version = release_manifest_version(&release).await?;
    let installed_update_version = semver::Version::parse(update.version.trim_start_matches('v'))
        .map_err(|error| format!("Invalid updater version: {error}"))?;
    if release_version != installed_update_version {
        return Err("The updater version does not match the latest release notes.".into());
    }
    let pending_notes = pending_release_marker(release_version.to_string());
    save_pending_release_notes(&app, &pending_notes)?;
    if let Err(error) = update.download_and_install(|_, _| {}, || {}).await {
        discard_pending_release_notes(&app);
        return Err(error.to_string());
    }
    Ok(())
}

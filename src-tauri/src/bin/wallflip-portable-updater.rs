#![cfg_attr(windows, windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD, Engine as _};
use minisign_verify::{PublicKey, Signature};
use reqwest::blocking::Client;

use std::{env, fs, path::PathBuf, process::Command, thread, time::Duration};

fn decode_tauri_signature(encoded: &str) -> Result<String, String> {
    let bytes = STANDARD.decode(encoded.trim())
        .map_err(|e| format!("The Tauri signature is not valid Base64: {e}"))?;
    String::from_utf8(bytes)
        .map_err(|e| format!("The decoded Tauri signature is not valid UTF-8: {e}"))
}

fn trusted_comment_has_version(trusted_comment: &str, version: &str) -> bool {
    let expected = format!("version:{version}");
    trusted_comment.split('\\t').any(|field| field.trim() == expected)
}

fn fail(message: &str) -> ! {
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
        let body: Vec<u16> = message.encode_utf16().chain(std::iter::once(0)).collect();
        let title: Vec<u16> = "WallFlip update".encode_utf16().chain(std::iter::once(0)).collect();
        MessageBoxW(std::ptr::null_mut(), body.as_ptr(), title.as_ptr(), MB_OK | MB_ICONERROR);
    }
    std::process::exit(1);
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() != 7 {
        fail("Invalid updater arguments.");
    }
    let pid: u32 = args[1].parse().unwrap_or_else(|_| fail("Invalid process ID."));
    let target = PathBuf::from(&args[2]);
    let download_url = &args[3];
    let signature_url = &args[4];
    let public_key_text = &args[5];
    let expected_version = &args[6];

    if !download_url.starts_with("https://github.com/adityakm1405/wallflip-gallery/releases/download/")
        || !signature_url.starts_with("https://github.com/adityakm1405/wallflip-gallery/releases/download/") {
        fail("Refusing an update URL outside the official WallFlip releases.");
    }

    let client = Client::builder().user_agent("WallFlip-Portable-Updater").build()
        .unwrap_or_else(|e| fail(&format!("Could not initialize download client: {e}")));
    let binary = client.get(download_url).send()
        .and_then(|r| r.error_for_status())
        .and_then(|r| r.bytes())
        .unwrap_or_else(|e| fail(&format!("Could not download the update: {e}")));
    let signature_text = client.get(signature_url).send()
        .and_then(|r| r.error_for_status())
        .and_then(|r| r.text())
        .unwrap_or_else(|e| fail(&format!("Could not download the update signature: {e}")));

    let public_key = PublicKey::decode(public_key_text)
        .unwrap_or_else(|e| fail(&format!("Invalid embedded update public key: {e}")));
    let signature_text = decode_tauri_signature(&signature_text)
        .unwrap_or_else(|e| fail(&format!("Could not decode update signature: {e}")));
    let signature = Signature::decode(signature_text)
        .unwrap_or_else(|e| fail(&format!("Invalid Minisign update signature: {e}")));
    public_key.verify(&binary, &signature, false)
        .unwrap_or_else(|_| fail("The downloaded executable failed signature verification."));
    if !trusted_comment_has_version(signature.trusted_comment(), expected_version) {
        fail("The downloaded executable signature does not match the expected release version.");
    }

    let parent = target.parent().unwrap_or_else(|| fail("Could not locate the portable application folder."));
    let temp = parent.join(format!(".wallflip-update-{pid}.exe"));
    let backup = parent.join("WallFlip-portable.exe.old");
    fs::write(&temp, &binary).unwrap_or_else(|e| fail(&format!("Cannot write the update beside the app: {e}")));

    let wait_script = format!(
        "while (Get-Process -Id {pid} -ErrorAction SilentlyContinue) {{ Start-Sleep -Milliseconds 250 }}"
    );
    let mut wait_command = Command::new("powershell.exe");
    wait_command.args(["-NoProfile", "-NonInteractive", "-Command", &wait_script]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        wait_command.creation_flags(0x08000000);
    }
    let wait_status = wait_command
        .status()
        .unwrap_or_else(|e| fail(&format!("Could not wait for WallFlip to close: {e}")));
    if !wait_status.success() {
        let _ = fs::remove_file(&temp);
        fail("Could not wait for the running application to close.");
    }

    if backup.exists() { let _ = fs::remove_file(&backup); }
    if let Err(error) = fs::rename(&target, &backup) {
        let _ = fs::remove_file(&temp);
        fail(&format!("Could not replace the portable executable. The folder may be read-only: {error}"));
    }
    if let Err(error) = fs::rename(&temp, &target) {
        let _ = fs::rename(&backup, &target);
        fail(&format!("Could not install the downloaded executable; the previous version was restored: {error}"));
    }

    let _ = Command::new(&target).current_dir(parent).spawn();
    thread::sleep(Duration::from_secs(2));
    let _ = fs::remove_file(&backup);
    let _ = expected_version;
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
}

use minisign_verify::{PublicKey, Signature};
use reqwest::blocking::Client;
#![cfg_attr(windows, windows_subsystem = "windows")]

use std::{env, fs, path::PathBuf, process::Command, thread, time::Duration};

fn fail(message: &str) -> ! {
    eprintln!("WallFlip portable updater: {message}");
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
    let signature = Signature::decode(&signature_text)
        .unwrap_or_else(|e| fail(&format!("Invalid update signature file: {e}")));
    public_key.verify(&binary, &signature, false)
        .unwrap_or_else(|_| fail("The downloaded executable failed signature verification."));

    let parent = target.parent().unwrap_or_else(|| fail("Could not locate the portable application folder."));
    let temp = parent.join(format!(".wallflip-update-{pid}.exe"));
    let backup = parent.join("WallFlip-portable.exe.old");
    fs::write(&temp, &binary).unwrap_or_else(|e| fail(&format!("Cannot write the update beside the app: {e}")));

    let wait_script = format!(
        "while (Get-Process -Id {pid} -ErrorAction SilentlyContinue) {{ Start-Sleep -Milliseconds 250 }}"
    );
    let wait_status = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", &wait_script])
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

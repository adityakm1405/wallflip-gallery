//! Lightweight, buffered diagnostics for first-use desktop-layer flicker.
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::Instant;

static START: OnceLock<Instant> = OnceLock::new();
static PATH: OnceLock<PathBuf> = OnceLock::new();
static EVENTS: OnceLock<Mutex<Vec<String>>> = OnceLock::new();

pub fn init(path: PathBuf) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let _ = File::create(&path);
    let _ = PATH.set(path);
    let _ = START.set(Instant::now());
    event("diagnostics initialized");
}

pub fn event(message: impl AsRef<str>) {
    if PATH.get().is_none() {
        return;
    }
    let elapsed_ms = START.get().map_or(0.0, |start| start.elapsed().as_secs_f64() * 1000.0);
    let line = format!("{elapsed_ms:012.3} ms | {}\n", message.as_ref());
    let events = EVENTS.get_or_init(|| Mutex::new(Vec::new()));
    if let Ok(mut events) = events.lock() {
        // Avoid unbounded growth if the app stays open for a very long time without a flush.
        if events.len() < 4096 {
            events.push(line);
        }
    }
}

pub fn flush() {
    let Some(path) = PATH.get() else { return };
    let events = EVENTS.get_or_init(|| Mutex::new(Vec::new()));
    let batch = match events.lock() {
        Ok(mut events) => std::mem::take(&mut *events),
        Err(_) => return,
    };
    if batch.is_empty() {
        return;
    }
    let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) else {
        return;
    };
    for line in batch {
        let _ = file.write_all(line.as_bytes());
    }
    let _ = file.flush();
}

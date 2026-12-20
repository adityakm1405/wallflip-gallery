//! Bounded, asynchronous diagnostics for the Developer Console.
//!
//! The UI keeps a capped in-memory view. A background writer appends JSONL records
//! and rotates the log files so diagnostic activity never blocks wallpaper work.

use serde::Serialize;
use std::collections::VecDeque;
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, SyncSender, TrySendError};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

pub const MAX_ENTRIES: usize = 5_000;
const WRITER_QUEUE: usize = 2_048;
const MAX_FILE_BYTES: u64 = 5 * 1024 * 1024;
const ROTATED_FILES: usize = 3;

#[derive(Clone, Debug, Serialize)]
pub struct LogEntry {
    pub session_id: String,
    pub id: u64,
    pub timestamp_ms: u64,
    pub level: String,
    pub category: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub event: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub outcome: Option<String>,
    pub message: String,
    pub details: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub metadata: Option<serde_json::Value>,
}

#[derive(Clone, Debug, Serialize)]
pub struct DiagnosticsSnapshot {
    pub entries: Vec<LogEntry>,
    pub session_id: String,
    pub log_file: String,
    pub dropped_file_entries: u64,
    pub max_entries: usize,
    pub deep_enabled: bool,
}

enum WriterCommand {
    Write(LogEntry),
    DeleteFiles(mpsc::Sender<Result<(), String>>),
}

struct Inner {
    app: AppHandle,
    sender: SyncSender<WriterCommand>,
    entries: Mutex<VecDeque<LogEntry>>,
    sequence: AtomicU64,
    dropped_file_entries: AtomicU64,
    deep_enabled: AtomicBool,
    session_id: String,
    log_file: PathBuf,
}

#[derive(Clone)]
pub struct Diagnostics {
    inner: Arc<Inner>,
}

impl Diagnostics {
    pub fn new(app: AppHandle, log_dir: PathBuf) -> Self {
        let now = now_ms();
        let session_id = format!("{}-{now}", std::process::id());
        let log_file = log_dir.join("wallflip-diagnostics.jsonl");
        let (sender, receiver) = mpsc::sync_channel(WRITER_QUEUE);
        let writer_path = log_file.clone();

        let _ = thread::Builder::new()
            .name("diagnostics-writer".into())
            .spawn(move || writer_loop(receiver, writer_path));

        Self {
            inner: Arc::new(Inner {
                app,
                sender,
                entries: Mutex::new(VecDeque::with_capacity(MAX_ENTRIES)),
                sequence: AtomicU64::new(0),
                dropped_file_entries: AtomicU64::new(0),
                deep_enabled: AtomicBool::new(false),
                session_id,
                log_file,
            }),
        }
    }

    pub fn log(&self, level: &str, category: &str, message: &str, details: Option<String>) {
        self.log_structured(level, category, None, None, message, details, None);
    }

    pub fn log_structured(
        &self,
        level: &str,
        category: &str,
        event: Option<&str>,
        outcome: Option<&str>,
        message: &str,
        details: Option<String>,
        metadata: Option<serde_json::Value>,
    ) {
        let level = match level.to_ascii_uppercase().as_str() {
            "FATAL" => "FATAL",
            "ERROR" => "ERROR",
            "WARN" | "WARNING" => "WARN",
            "INFO" => "INFO",
            "DEBUG" => "DEBUG",
            "TRACE" => "TRACE",
            _ => "INFO",
        };
        if level == "TRACE" && !self.inner.deep_enabled.load(Ordering::Relaxed) {
            return;
        }

        let entry = LogEntry {
            session_id: self.inner.session_id.clone(),
            id: self.inner.sequence.fetch_add(1, Ordering::Relaxed) + 1,
            timestamp_ms: now_ms(),
            level: level.to_string(),
            category: category.chars().take(48).collect(),
            event: event.map(|value| value.chars().take(64).collect()),
            outcome: outcome.map(|value| value.to_ascii_uppercase().chars().take(16).collect()),
            message: message.chars().take(2_000).collect(),
            details: details.map(|value| value.chars().take(2_048).collect()),
            metadata,
        };

        {
            let mut entries = self.inner.entries.lock().unwrap_or_else(|e| e.into_inner());
            entries.push_back(entry.clone());
            while entries.len() > MAX_ENTRIES {
                entries.pop_front();
            }
        }

        let _ = self.inner.app.emit_to("settings", "diagnostic-log", &entry);

        match self.inner.sender.try_send(WriterCommand::Write(entry)) {
            Ok(()) => {}
            Err(TrySendError::Full(_)) => {
                self.inner.dropped_file_entries.fetch_add(1, Ordering::Relaxed);
            }
            Err(TrySendError::Disconnected(_)) => {
                self.inner.dropped_file_entries.fetch_add(1, Ordering::Relaxed);
            }
        }
    }

    pub fn snapshot(&self) -> DiagnosticsSnapshot {
        let entries = self.inner.entries.lock().unwrap_or_else(|e| e.into_inner()).iter().cloned().collect();
        DiagnosticsSnapshot {
            entries,
            session_id: self.inner.session_id.clone(),
            log_file: self.inner.log_file.to_string_lossy().into_owned(),
            dropped_file_entries: self.inner.dropped_file_entries.load(Ordering::Relaxed),
            max_entries: MAX_ENTRIES,
            deep_enabled: self.inner.deep_enabled.load(Ordering::Relaxed),
        }
    }

    pub fn export_jsonl(&self) -> String {
        self.inner.entries.lock().unwrap_or_else(|e| e.into_inner())
            .iter()
            .filter_map(|entry| serde_json::to_string(entry).ok())
            .collect::<Vec<_>>()
            .join("\n")
    }

    /// Clears only the in-memory console view. Persisted JSONL files are left untouched.
    pub fn clear(&self) {
        self.inner.entries.lock().unwrap_or_else(|e| e.into_inner()).clear();
        self.inner.dropped_file_entries.store(0, Ordering::Relaxed);
    }

    /// Deletes the active diagnostic file and its rotated archives through the writer
    /// thread, so files are closed before removal (required on Windows).
    pub fn delete_files(&self) -> Result<(), String> {
        let (reply, result) = mpsc::channel();
        self.inner.sender.send(WriterCommand::DeleteFiles(reply))
            .map_err(|error| format!("Could not queue diagnostic file deletion: {error}"))?;
        result.recv_timeout(Duration::from_secs(15))
            .map_err(|error| format!("Timed out deleting diagnostic files: {error}"))?
    }

    pub fn set_deep_enabled(&self, enabled: bool) {
        self.inner.deep_enabled.store(enabled, Ordering::Relaxed);
        self.log(
            "INFO",
            "Diagnostics",
            if enabled { "Deep diagnostics enabled" } else { "Deep diagnostics disabled" },
            None,
        );
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn rotated_path(path: &Path, index: usize) -> PathBuf {
    PathBuf::from(format!("{}.{}", path.to_string_lossy(), index))
}

fn rotate(path: &Path) {
    for index in (1..=ROTATED_FILES).rev() {
        let source = if index == 1 { path.to_path_buf() } else { rotated_path(path, index - 1) };
        let target = rotated_path(path, index);
        if target.exists() {
            let _ = fs::remove_file(&target);
        }
        if source.exists() {
            let _ = fs::rename(source, target);
        }
    }
}

fn clear_files(path: &Path) -> Result<(), String> {
    for target in std::iter::once(path.to_path_buf())
        .chain((1..=ROTATED_FILES).map(|index| rotated_path(path, index)))
    {
        match fs::remove_file(&target) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(format!("Could not delete {}: {error}", target.display())),
        }
    }
    Ok(())
}

fn open_log(path: &Path) -> Option<File> {
    path.parent().and_then(|parent| fs::create_dir_all(parent).ok())?;
    OpenOptions::new().create(true).append(true).open(path).ok()
}

fn writer_loop(receiver: mpsc::Receiver<WriterCommand>, path: PathBuf) {
    let mut file = open_log(&path);
    let mut file_size = file.as_ref().and_then(|f| f.metadata().ok()).map_or(0, |m| m.len());

    while let Ok(command) = receiver.recv() {
        match command {
            WriterCommand::DeleteFiles(reply) => {
                if let Some(mut current) = file.take() {
                    let _ = current.flush();
                }
                let deletion = clear_files(&path);
                // Leave the file absent; the next log write recreates it as needed.
                file = None;
                file_size = 0;
                let _ = reply.send(deletion);
            }
            WriterCommand::Write(entry) => {
                let Ok(mut line) = serde_json::to_vec(&entry) else { continue };
                line.push(b'\n');
                if file_size.saturating_add(line.len() as u64) > MAX_FILE_BYTES {
                    if let Some(mut current) = file.take() {
                        let _ = current.flush();
                    }
                    rotate(&path);
                    file = OpenOptions::new().create(true).write(true).truncate(true).open(&path).ok();
                    file_size = 0;
                }
                if file.is_none() {
                    file = open_log(&path);
                }
                let write_ok = if let Some(current) = file.as_mut() {
                    current.write_all(&line).is_ok()
                } else {
                    false
                };
                if write_ok {
                    file_size = file_size.saturating_add(line.len() as u64);
                } else {
                    file = None;
                    file_size = 0;
                }
            }
        }
    }

    if let Some(mut current) = file {
        let _ = current.flush();
    }
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn log_rotation_keeps_only_the_configured_history() {
        let dir = std::env::temp_dir().join(format!("wallflip-diagnostics-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("diagnostics.jsonl");
        fs::write(&path, "current").unwrap();
        fs::write(rotated_path(&path, 1), "previous-1").unwrap();
        fs::write(rotated_path(&path, 2), "previous-2").unwrap();
        fs::write(rotated_path(&path, 3), "previous-3").unwrap();

        rotate(&path);

        assert_eq!(fs::read_to_string(rotated_path(&path, 1)).unwrap(), "current");
        assert_eq!(fs::read_to_string(rotated_path(&path, 2)).unwrap(), "previous-1");
        assert_eq!(fs::read_to_string(rotated_path(&path, 3)).unwrap(), "previous-2");
        assert!(!path.exists());

        clear_files(&path).unwrap();
        assert!(!rotated_path(&path, 1).exists());
        let _ = fs::remove_dir_all(&dir);
    }
}

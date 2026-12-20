import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Tooltip } from "./Tooltip";
import {
  clearDiagnosticLogs,
  deleteDiagnosticLogFiles,
  exportDiagnosticLogs,
  getDiagnosticLogs,
  openLogDirectory,
  setDeepDiagnostics,
} from "../lib/api";
import type { DiagnosticLevel, DiagnosticLogEntry, DiagnosticsSnapshot } from "../lib/api";

const ROW_HEIGHT = 58;
const OVERSCAN = 7;
const LEVELS: Array<"ALL" | DiagnosticLevel> = ["ALL", "FATAL", "ERROR", "WARN", "INFO", "DEBUG", "TRACE"];

function mergeEntries(current: DiagnosticLogEntry[], incoming: DiagnosticLogEntry[]): DiagnosticLogEntry[] {
  const byId = new Map<number, DiagnosticLogEntry>();
  for (const entry of current) byId.set(entry.id, entry);
  for (const entry of incoming) byId.set(entry.id, entry);
  return [...byId.values()].sort((a, b) => a.id - b.id).slice(-5000);
}

function timeLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }) + "." + String(timestamp % 1000).padStart(3, "0");
}

export function DeveloperConsole() {
  const [entries, setEntries] = useState<DiagnosticLogEntry[]>([]);
  const [snapshot, setSnapshot] = useState<DiagnosticsSnapshot | null>(null);
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<"ALL" | DiagnosticLevel>("ALL");
  const [category, setCategory] = useState("ALL");
  const [scrollTop, setScrollTop] = useState(0);
  const [followTail, setFollowTail] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [deepEnabled, setDeepEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const listener = listen<DiagnosticLogEntry>("diagnostic-log", (event) => {
      if (!active) return;
      setEntries((current) => {
        const last = current.length ? current[current.length - 1].id : 0;
        return event.payload.id > last
          ? [...current, event.payload].slice(-5000)
          : mergeEntries(current, [event.payload]);
      });
      setSelectedId((current) => current ?? event.payload.id);
    });

    void getDiagnosticLogs()
      .then((value) => {
        if (!active) return;
        setSnapshot(value);
        setDeepEnabled(value.deep_enabled);
        setEntries((current) => mergeEntries(current, value.entries));
        setSelectedId((current) => current ?? (value.entries.length ? value.entries[value.entries.length - 1].id : null));
      })
      .catch((error) => {
        if (active) console.error("WallFlip: could not load diagnostic history", error);
      });

    return () => {
      active = false;
      void listener.then((unlisten) => unlisten());
    };
  }, []);

  const categories = useMemo(() => [...new Set(entries.map((entry) => entry.category))].sort(), [entries]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (level !== "ALL" && entry.level !== level) return false;
      if (category !== "ALL" && entry.category !== category) return false;
      if (!needle) return true;
      return [
        entry.message,
        entry.category,
        entry.event ?? "",
        entry.outcome ?? "",
        entry.details ?? "",
        entry.metadata ? JSON.stringify(entry.metadata) : "",
      ].join(" ").toLowerCase().includes(needle);
    });
  }, [entries, query, level, category]);

  const selected = entries.find((entry) => entry.id === selectedId) ?? (filtered.length ? filtered[filtered.length - 1] : null);
  const levelCounts = useMemo(() => {
    const counts: Record<DiagnosticLevel, number> = {
      FATAL: 0,
      ERROR: 0,
      WARN: 0,
      INFO: 0,
      DEBUG: 0,
      TRACE: 0,
    };
    for (const entry of entries) counts[entry.level] += 1;
    return counts;
  }, [entries]);
  const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const end = Math.min(filtered.length, Math.ceil((scrollTop + 360) / ROW_HEIGHT) + OVERSCAN);
  const visibleRows = filtered.slice(start, end);
  const listNode = listRef.current;
  const maxScroll = Math.max(0, (listNode?.scrollHeight ?? 0) - (listNode?.clientHeight ?? 0));
  const scrollbarThumbHeight = listNode?.scrollHeight
    ? Math.min(100, Math.max(8, (listNode.clientHeight / listNode.scrollHeight) * 100))
    : 100;
  const scrollbarThumbTop = maxScroll > 0
    ? (scrollTop / maxScroll) * (100 - scrollbarThumbHeight)
    : 0;

  const moveConsoleScrollToPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const list = listRef.current;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!list || maxScroll <= 0 || bounds.height <= 0) return;
    const progress = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    list.scrollTop = progress * maxScroll;
  };

  useEffect(() => {
    if (followTail && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [entries.length, filtered.length, followTail]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
    setScrollTop(0);
  }, [query, level, category]);

  const refreshSnapshot = async () => {
    try {
      const value = await getDiagnosticLogs();
      setSnapshot(value);
      setDeepEnabled(value.deep_enabled);
      setEntries(value.entries);
    } catch (error) {
      console.error("WallFlip: refresh diagnostic entries failed", error);
    }
  };

  const changeDeep = async (enabled: boolean) => {
    setDeepEnabled(enabled);
    try {
      await setDeepDiagnostics(enabled);
    } catch (error) {
      setDeepEnabled(!enabled);
      console.error("WallFlip: could not change diagnostic tracing level", error);
    }
  };

  const copyLogs = async () => {
    setBusy(true);
    try {
      const content = await exportDiagnosticLogs();
      await navigator.clipboard.writeText(content);
    } catch (error) {
      console.error("WallFlip: could not copy diagnostic logs", error);
    } finally {
      setBusy(false);
    }
  };

  const saveLogs = async () => {
    setBusy(true);
    try {
      const content = await exportDiagnosticLogs();
      const blob = new Blob([content], { type: "application/x-ndjson;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `WallFlip-${snapshot?.session_id ?? "session"}-diagnostics.jsonl`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("WallFlip: could not export diagnostic logs", error);
    } finally {
      setBusy(false);
    }
  };

  const openLogFolder = async () => {
    try {
      await openLogDirectory();
    } catch (error) {
      console.error("WallFlip: could not open diagnostic log folder", error);
    }
  };

  const clearLogs = async () => {
    setBusy(true);
    try {
      await clearDiagnosticLogs();
      setEntries([]);
      setSelectedId(null);
      setSnapshot((current) => current
        ? { ...current, entries: [], dropped_file_entries: 0 }
        : current);
      setScrollTop(0);
    } catch (error) {
      console.error("WallFlip: could not clear diagnostic console", error);
    } finally {
      setBusy(false);
    }
  };

  const deleteStoredLogs = async () => {
    setBusy(true);
    try {
      await deleteDiagnosticLogFiles();
      setDeleteConfirmOpen(false);
    } catch (error) {
      console.error("WallFlip: could not delete stored diagnostic log files", error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel panel-wide developer-console-panel" id="developer-console">
      <div className="panel-heading developer-console-heading">
        <div><h2>Developer Console</h2><p>Live application events, transition diagnostics and error details.</p></div>
      </div>

      <div className="console-stats-group">
        <div className="console-stats-label">Log levels</div>
        <div className="console-stats">
          <div className="console-stat-fatal"><strong>{levelCounts.FATAL.toLocaleString()}</strong><small>FATAL</small></div>
          <div className="console-stat-error"><strong>{levelCounts.ERROR.toLocaleString()}</strong><small>ERROR</small></div>
          <div className="console-stat-warn"><strong>{levelCounts.WARN.toLocaleString()}</strong><small>WARN</small></div>
          <div className="console-stat-info"><strong>{levelCounts.INFO.toLocaleString()}</strong><small>INFO</small></div>
          <div className="console-stat-debug"><strong>{levelCounts.DEBUG.toLocaleString()}</strong><small>DEBUG</small></div>
          <div className="console-stat-trace"><strong>{levelCounts.TRACE.toLocaleString()}</strong><small>TRACE</small></div>
        </div>
      </div>

      <div className="console-stats-group">
        <div className="console-stats-label">Runtime</div>
        <div className="console-runtime-stats">
          <div className="console-stat-buffered"><strong>{entries.length.toLocaleString()}</strong><small>Buffered entries</small></div>
          <div className="console-stat-drops"><strong className={(snapshot?.dropped_file_entries ?? 0) > 0 ? "console-runtime-drop-count" : ""}>{(snapshot?.dropped_file_entries ?? 0).toLocaleString()}</strong><small>File queue drops</small></div>
        </div>
      </div>

      <div className="console-toolbar">
        <input className="console-search" value={query}
          onChange={(event) => { setQuery(event.target.value); setScrollTop(0); }}
          placeholder="Search messages, categories or details…" aria-label="Search diagnostic logs" />
        <select value={level} onChange={(event) => { setLevel(event.target.value as "ALL" | DiagnosticLevel); setScrollTop(0); }} aria-label="Filter log level">
          {LEVELS.map((value) => <option key={value} value={value}>{value === "ALL" ? "All levels" : value}</option>)}
        </select>
        <select value={category} onChange={(event) => { setCategory(event.target.value); setScrollTop(0); }} aria-label="Filter log category">
          <option value="ALL">All categories</option>
          {categories.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </div>

      <div className="console-actions">
        <label className="console-trace-toggle">
          <input type="checkbox" checked={deepEnabled} onChange={(event) => void changeDeep(event.target.checked)} />
          <span><strong>Deep tracing</strong><small>More function and timing details; off by default.</small></span>
        </label>
        <div className="console-action-buttons">
          <Tooltip content="Copy the current console entries to the clipboard.">
            <button className="btn ghost" type="button" disabled={busy || entries.length === 0} onClick={() => void copyLogs()}>Copy</button>
          </Tooltip>
          <Tooltip content="Download the current console entries as a JSONL file.">
            <button className="btn ghost" type="button" disabled={busy || entries.length === 0} onClick={() => void saveLogs()}>Export</button>
          </Tooltip>
          <Tooltip content="Reload the diagnostic entries currently available in memory.">
            <button className="btn ghost" type="button" disabled={busy} onClick={() => void refreshSnapshot()}>Refresh</button>
          </Tooltip>
          <Tooltip content="Clear the visible console only. Stored log files are kept.">
            <button className="btn ghost action-danger" type="button" disabled={busy} onClick={() => void clearLogs()}>Clear</button>
          </Tooltip>
        </div>
      </div>

      <div className="console-log-meta">
        <span>{filtered.length.toLocaleString()} matching entries · latest {entries.length.toLocaleString()} retained in memory</span>
      </div>

      <div className="console-log-frame">
        <div className="console-log-list" ref={listRef}
          onScroll={(event) => {
            const node = event.currentTarget;
            setScrollTop(node.scrollTop);
            setFollowTail(node.scrollHeight - node.scrollTop - node.clientHeight < 64);
          }}
          role="listbox" aria-label="Diagnostic log entries" tabIndex={0}>
          {filtered.length === 0 ? (
            <div className="console-empty">{entries.length === 0 ? "No diagnostic events yet." : "No entries match the current filters."}</div>
          ) : (
            <div className="console-virtual-space" style={{ height: filtered.length * ROW_HEIGHT }}>
              {visibleRows.map((entry, offset) => {
                const index = start + offset;
                return (
                  <button key={entry.id} type="button" role="option" aria-selected={entry.id === selected?.id}
                    className={"console-log-row" + (entry.id === selected?.id ? " selected" : "")}
                    style={{ transform: `translateY(${index * ROW_HEIGHT}px)` }}
                    onClick={() => setSelectedId(entry.id)}>
                    <time>{timeLabel(entry.timestamp_ms)}</time>
                    <span className={"console-level level-" + entry.level.toLowerCase()}>{entry.level}</span>
                    <span className="console-category">{entry.category}</span>
                    <span className="console-message">
                      {entry.event && <span className="console-event">{entry.event}</span>}
                      {entry.message}
                      {entry.outcome && <span className={"console-outcome outcome-" + entry.outcome.toLowerCase()}>{entry.outcome}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {maxScroll > 0 && (
          <div
            className="console-scrollbar"
            aria-hidden="true"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              moveConsoleScrollToPointer(event);
            }}
            onPointerMove={(event) => {
              if (event.buttons === 1) moveConsoleScrollToPointer(event);
            }}
          >
            <span
              className="console-scrollbar-thumb"
              style={{
                height: `${scrollbarThumbHeight}%`,
                top: `${scrollbarThumbTop}%`,
              }}
            />
          </div>
        )}
      </div>

      <div className="console-detail">
        <div className="console-detail-heading">
          <strong>{selected ? `Entry #${selected.id} · ${selected.category}` : "Entry details"}</strong>
          {selected && <span className={"console-level level-" + selected.level.toLowerCase()}>{selected.level}</span>}
        </div>
        {selected ? (
          <>
            {(selected.event || selected.outcome) && (
              <div className="console-detail-meta">
                {selected.event && <div><small>Event</small><strong>{selected.event}</strong></div>}
                {selected.outcome && <div><small>Outcome</small><span className={"console-outcome outcome-" + selected.outcome.toLowerCase()}>{selected.outcome}</span></div>}
              </div>
            )}
            <p>{selected.message}</p>
            {selected.details && <pre>{selected.details}</pre>}
            {selected.metadata && (
              <div className="console-structured-data">
                <small>Structured details</small>
                <pre>{JSON.stringify(selected.metadata, null, 2)}</pre>
              </div>
            )}
          </>
        ) : <p>Select a log entry to inspect its details.</p>}
      </div>

      <div className="console-footer">
        <span>Session: {snapshot?.session_id ?? "loading…"}</span>
        <div className="console-log-location">
          <span aria-label={snapshot?.log_file ?? "Diagnostic log file location"}>Log file: {snapshot?.log_file ?? "loading…"}</span>
          <Tooltip content="Open the folder containing WallFlip diagnostic log files.">
            <button className="btn ghost" type="button" onClick={() => void openLogFolder()}>Open folder</button>
          </Tooltip>
          <Tooltip content="Permanently delete the stored log file and its rotated archives.">
            <button className="btn ghost action-danger" type="button" disabled={busy} onClick={() => setDeleteConfirmOpen(true)}>Delete logs</button>
          </Tooltip>
        </div>
      </div>

      {deleteConfirmOpen && (
        <div className="settings-confirm-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busy) setDeleteConfirmOpen(false);
        }}>
          <section className="settings-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-logs-title" aria-describedby="delete-logs-description">
            <div className="settings-confirm-icon" aria-hidden="true">!</div>
            <div className="settings-confirm-copy">
              <h3 id="delete-logs-title">Delete stored diagnostic logs?</h3>
              <p id="delete-logs-description">This permanently removes the active log file and its rotated archives from your computer. Entries currently visible in the console will remain until you clear them separately.</p>
            </div>
            <div className="settings-confirm-actions">
              <button className="btn ghost" type="button" disabled={busy} onClick={() => setDeleteConfirmOpen(false)}>Cancel</button>
              <button className="btn ghost action-danger" type="button" disabled={busy} onClick={() => void deleteStoredLogs()}>{busy ? "Deleting…" : "Delete logs"}</button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

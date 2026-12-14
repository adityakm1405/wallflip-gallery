import { useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  clearDiagnosticLogs,
  exportDiagnosticLogs,
  getDiagnosticLogs,
  openLogDirectory,
  setDeepDiagnostics,
} from "../lib/api";
import type { DiagnosticLevel, DiagnosticLogEntry, DiagnosticsSnapshot } from "../lib/api";

const ROW_HEIGHT = 58;
const OVERSCAN = 7;
const LEVELS: Array<"ALL" | DiagnosticLevel> = ["ALL", "ERROR", "WARN", "INFO", "DEBUG", "TRACE"];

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
  const [notice, setNotice] = useState<string | null>(null);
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
        if (active) setNotice("Could not load diagnostic history: " + String(error));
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
      return [entry.message, entry.category, entry.details ?? ""].join(" ").toLowerCase().includes(needle);
    });
  }, [entries, query, level, category]);

  const selected = entries.find((entry) => entry.id === selectedId) ?? (filtered.length ? filtered[filtered.length - 1] : null);
  const errorCount = entries.filter((entry) => entry.level === "ERROR").length;
  const warningCount = entries.filter((entry) => entry.level === "WARN").length;
  const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const end = Math.min(filtered.length, Math.ceil((scrollTop + 360) / ROW_HEIGHT) + OVERSCAN);
  const visibleRows = filtered.slice(start, end);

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
      setNotice("Refresh failed: " + String(error));
    }
  };

  const changeDeep = async (enabled: boolean) => {
    setDeepEnabled(enabled);
    try {
      await setDeepDiagnostics(enabled);
      setNotice(enabled ? "Deep tracing enabled for this session." : "Deep tracing disabled.");
    } catch (error) {
      setDeepEnabled(!enabled);
      setNotice("Could not change trace level: " + String(error));
    }
  };

  const copyLogs = async () => {
    setBusy(true);
    try {
      const content = await exportDiagnosticLogs();
      await navigator.clipboard.writeText(content);
      setNotice("Current session logs copied.");
    } catch (error) {
      setNotice("Could not copy logs: " + String(error));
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
      setNotice("Diagnostic export created.");
    } catch (error) {
      setNotice("Could not export logs: " + String(error));
    } finally {
      setBusy(false);
    }
  };

  const openLogFolder = async () => {
    try {
      await openLogDirectory();
    } catch (error) {
      setNotice("Could not open log folder: " + String(error));
    }
  };

  const clearLogs = async () => {
    if (!window.confirm("Clear the current diagnostic history and log files?")) return;
    setBusy(true);
    try {
      await clearDiagnosticLogs();
      setEntries([]);
      setSelectedId(null);
      setNotice("Diagnostic history cleared.");
      await refreshSnapshot();
    } catch (error) {
      setNotice("Could not clear logs: " + String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel panel-wide developer-console-panel" id="developer-console">
      <div className="panel-heading developer-console-heading">
        <div><h2>Developer Console</h2><p>Live application events, transition diagnostics and error details.</p></div>
        <span className="console-live"><i /> LIVE</span>
      </div>

      <div className="console-stats">
        <div><strong>{entries.length.toLocaleString()}</strong><small>Buffered entries</small></div>
        <div><strong className="console-error-count">{errorCount}</strong><small>Errors</small></div>
        <div><strong className="console-warn-count">{warningCount}</strong><small>Warnings</small></div>
        <div><strong>{snapshot?.dropped_file_entries ?? 0}</strong><small>File queue drops</small></div>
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
          <button className="btn ghost" type="button" disabled={busy || entries.length === 0} onClick={() => void copyLogs()}>Copy</button>
          <button className="btn ghost" type="button" disabled={busy || entries.length === 0} onClick={() => void saveLogs()}>Export</button>
          <button className="btn ghost" type="button" disabled={busy} onClick={() => void refreshSnapshot()}>Refresh</button>
          <button className="btn danger" type="button" disabled={busy} onClick={() => void clearLogs()}>Clear</button>
        </div>
      </div>

      <div className="console-log-meta">
        <span>{filtered.length.toLocaleString()} matching entries · latest {entries.length.toLocaleString()} retained in memory</span>
        <button type="button" className={"console-follow" + (followTail ? " on" : "")} onClick={() => setFollowTail((value) => !value)}>
          {followTail ? "Following latest" : "Follow latest"}
        </button>
      </div>

      <div className="console-log-list" ref={listRef}
        onScroll={(event) => {
          const node = event.currentTarget;
          setScrollTop(node.scrollTop);
          setFollowTail(node.scrollHeight - node.scrollTop - node.clientHeight < 64);
        }}
        role="listbox" aria-label="Diagnostic log entries">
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
                  <span className="console-message">{entry.message}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="console-detail">
        <div className="console-detail-heading">
          <strong>{selected ? `Entry #${selected.id} · ${selected.category}` : "Entry details"}</strong>
          {selected && <span className={"console-level level-" + selected.level.toLowerCase()}>{selected.level}</span>}
        </div>
        {selected ? <><p>{selected.message}</p>{selected.details && <pre>{selected.details}</pre>}</> : <p>Select a log entry to inspect its details.</p>}
      </div>

      <div className="console-footer">
        <span>Session: {snapshot?.session_id ?? "loading…"}</span>
        <div className="console-log-location">
          <span title={snapshot?.log_file ?? ""}>Log file: {snapshot?.log_file ?? "loading…"}</span>
          <button className="btn ghost" type="button" onClick={() => void openLogFolder()}>Open folder</button>
        </div>
      </div>
      {notice && <div className="console-notice" role="status">{notice}</div>}
    </section>
  );
}

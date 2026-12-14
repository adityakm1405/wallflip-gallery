import { invoke } from "@tauri-apps/api/core";
import type { DiagnosticLevel } from "./api";

/** Send an important frontend event to the shared Rust diagnostics pipeline. */
export function logFrontend(
  level: DiagnosticLevel,
  category: string,
  message: string,
  details?: string,
): void {
  void invoke("frontend_log", { level, category, message, details: details ?? null }).catch(() => {
    // Diagnostics must never interfere with the application if the Rust side is unavailable.
  });
}

/** Capture uncaught exceptions and rejected promises from the current WebView. */
export function installFrontendErrorLogging(source: string): () => void {
  const onError = (event: ErrorEvent) => {
    const stack = event.error instanceof Error ? event.error.stack : undefined;
    const location = event.filename ? `${event.filename}:${event.lineno ?? 0}:${event.colno ?? 0}` : "unknown location";
    logFrontend("ERROR", source, event.message || "Unhandled WebView error", [location, stack].filter(Boolean).join("\n"));
  };

  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason instanceof Error ? event.reason.stack ?? event.reason.message : String(event.reason);
    logFrontend("ERROR", source, "Unhandled promise rejection", reason);
  };

  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}

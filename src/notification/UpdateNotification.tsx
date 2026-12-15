import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

type UpdateNotice = { version: string; notes?: string | null };

export function UpdateNotification() {
  const [update, setUpdate] = useState<UpdateNotice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void invoke<UpdateNotice | null>("check_for_update")
      .then((result) => { if (active) setUpdate(result); })
      .catch((reason) => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, []);

  const close = async () => {
    try {
      await getCurrentWindow().close();
    } catch (reason) {
      console.error("Could not close the update notification window:", reason);
    }
  };
  const install = async () => {
    setBusy(true);
    setError("");
    try { await invoke("install_update"); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); setBusy(false); }
  };

  return (
    <main className="update-notification">
      <div className="notification-topline">
        <div className="notification-brand"><span className="notification-mark"><i /><i /><i /><i /></span><span>WALLFLIP</span></div>
        <button className="notification-close" type="button" aria-label="Close notification" onClick={() => void close()}>×</button>
      </div>
      <div className="notification-content">
        <div className="notification-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 18v2h14v-2" /></svg></div>
        <div className="notification-copy">
          <strong>{busy ? "Installing update…" : "A new version is ready"}</strong>
          <span>{update ? "WallFlip v" + update.version + " is available." : error ? "Could not load update details." : "Checking update details…"}</span>
        </div>
      </div>
      {error && <p className="notification-error">{error}</p>}
      <div className="notification-actions">
        <button className="notification-dismiss" type="button" onClick={() => void close()} disabled={busy}>Close</button>
        <button className="notification-update" type="button" onClick={() => void install()} disabled={busy || !update}>{busy ? "Please wait…" : "Update"}</button>
      </div>
    </main>
  );
}

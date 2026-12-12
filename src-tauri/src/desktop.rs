//! Puts a window on the *desktop layer*: above Windows' own wallpaper, below the desktop
//! icons and below every app window. Used for the change animation so it never hides the
//! icons or your windows.
//!
//! Windows 11 24H2+ ("raised desktop"): the icon view (`SHELLDLL_DefView`) is a child of
//! `Progman` and Explorer's wallpaper `WorkerW` is a child below it. A *layered* child of
//! `Progman` inserted directly under the icon view is composited between the two.
//! Older builds: after the `0x052C` message the wallpaper lives in a top-level `WorkerW`
//! sibling that follows the icon host; our window becomes its child.

use std::ffi::c_void;

/// Re-parents the window `hwnd` onto the desktop layer and shows it at the given screen
/// rectangle (physical pixels). Errors leave the window top-level and untouched.
#[cfg(windows)]
pub fn attach(hwnd: *mut c_void, x: i32, y: i32, w: i32, h: i32) -> Result<(), String> {
    imp::attach(hwnd, x, y, w, h)
}

/// Hides the window and turns it back into an ordinary top-level window. Done with raw Win32 calls:
/// the windowing library's own `hide()` re-applies its window style and would undo the attachment.
#[cfg(windows)]
pub fn detach(hwnd: *mut c_void) {
    imp::detach(hwnd)
}

/// Gives Explorer's wallpaper layer back if `attach` had to create it, so the desktop returns to
/// its normal state (the layer is reference-counted by Explorer).
#[cfg(windows)]
pub fn release_layer() {
    imp::release_layer()
}

/// Makes the (attached, still see-through) window visible. `attach` leaves it fully transparent so that
/// its not-yet-painted black page never shows; call this once the page has painted.
#[cfg(windows)]
pub fn reveal(hwnd: *mut c_void) {
    imp::reveal(hwnd)
}

/// Creates Explorer's wallpaper layer if it does not exist yet (creating it makes the desktop blink once).
#[cfg(windows)]
pub fn ensure_layer() {
    imp::ensure_layer()
}

#[cfg(not(windows))]
pub fn reveal(_hwnd: *mut c_void) {}

#[cfg(not(windows))]
pub fn ensure_layer() {}

#[cfg(not(windows))]
pub fn detach(_hwnd: *mut c_void) {}

#[cfg(not(windows))]
pub fn release_layer() {}

#[cfg(not(windows))]
pub fn attach(_hwnd: *mut c_void, _x: i32, _y: i32, _w: i32, _h: i32) -> Result<(), String> {
    Err("the desktop layer is only available on Windows".into())
}

#[cfg(windows)]
mod imp {
    use std::ffi::c_void;
    use std::sync::atomic::{AtomicBool, Ordering};
    use windows::core::{w, BOOL, PCWSTR};
    use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, RECT, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, FindWindowExW, FindWindowW, GetParent, GetWindowLongPtrW, GetWindowRect,
        IsWindowVisible, SendMessageTimeoutW, SetLayeredWindowAttributes, SetParent,
        SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, GWL_STYLE, HWND_BOTTOM, LWA_ALPHA, SMTO_NORMAL,
        SWP_HIDEWINDOW, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SWP_SHOWWINDOW, WS_CAPTION, WS_CHILD, WS_EX_LAYERED, WS_EX_NOACTIVATE,
        WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP, WS_THICKFRAME, WS_VISIBLE,
    };

    /// Explorer message that creates the separate wallpaper layer; `(0xD, 1)` is what Lively sends.
    const SPAWN_WORKERW: u32 = 0x052C;
    /// true while the wallpaper layer exists because *we* asked for it
    static SPAWNED: AtomicBool = AtomicBool::new(false);

    fn icon_view_in(parent: HWND) -> Option<HWND> {
        unsafe { FindWindowExW(Some(parent), None, w!("SHELLDLL_DefView"), PCWSTR::null()).ok() }
    }

    /// Classic layout: the top-level window that hosts the icon view.
    fn icon_host() -> Option<HWND> {
        unsafe extern "system" fn each(hwnd: HWND, lparam: LPARAM) -> BOOL {
            if icon_view_in(hwnd).is_some() {
                unsafe { *(lparam.0 as *mut Option<HWND>) = Some(hwnd) };
                return BOOL(0); // stop
            }
            BOOL(1)
        }
        let mut found: Option<HWND> = None;
        unsafe {
            let _ = EnumWindows(Some(each), LPARAM(&mut found as *mut Option<HWND> as isize));
        }
        found
    }

    fn rect_of(hwnd: HWND) -> Result<RECT, String> {
        let mut r = RECT::default();
        unsafe { GetWindowRect(hwnd, &mut r) }.map_err(|e| e.message())?;
        Ok(r)
    }

    /// The raised desktop needs the wallpaper WorkerW behind every injected Progman child.
    /// Keep the same z-order invariant used by Lively on Windows 11 24H2+.
    fn ensure_workerw_z_order(progman: HWND) {
        let Ok(workerw) = (unsafe {
            FindWindowExW(Some(progman), None, w!("WorkerW"), PCWSTR::null())
        }) else {
            crate::diagnostics::event("desktop.z_order WorkerW child not found");
            return;
        };

        let child_after_workerw = unsafe {
            FindWindowExW(Some(progman), Some(workerw), PCWSTR::null(), PCWSTR::null())
        }.ok();
        let already_bottom = child_after_workerw.is_none();
        crate::diagnostics::event(format!(
            "desktop.z_order workerw={:p} already_bottom={} child_after={:p}",
            workerw.0,
            already_bottom,
            child_after_workerw.map_or(std::ptr::null_mut(), |hwnd| hwnd.0)
        ));

        if !already_bottom {
            let result = unsafe {
                SetWindowPos(
                    workerw,
                    Some(HWND_BOTTOM),
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                )
            };
            crate::diagnostics::event(format!(
                "desktop.z_order moved_workerw_to_bottom={}",
                result.is_ok()
            ));
        }
    }

    /// WS_POPUP -> WS_CHILD (SetParent on a popup does not behave), no activation, no taskbar button.
    fn make_child_style(hwnd: HWND, layered: bool) -> Result<(), String> {
        unsafe {
            let style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;
            let style = (style & !(WS_POPUP.0 | WS_CAPTION.0 | WS_THICKFRAME.0)) | WS_CHILD.0 | WS_VISIBLE.0;
            SetWindowLongPtrW(hwnd, GWL_STYLE, style as isize);
            let mut ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
            ex = (ex & !WS_EX_TOPMOST.0) | WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0;
            if layered {
                ex |= WS_EX_LAYERED.0; // a plain child of Progman is never composited on 24H2+
            }
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex as isize);
            if layered {
                SetLayeredWindowAttributes(hwnd, COLORREF(0), 0, LWA_ALPHA).map_err(|e| e.message())?; // see `reveal`
            }
        }
        Ok(())
    }

    fn ensure_layer_for(progman: HWND, source: &str) {
        // Ask Explorer for its wallpaper layer, once: repeating the message can undo it.
        let workerw = unsafe { FindWindowExW(Some(progman), None, w!("WorkerW"), PCWSTR::null()) }.is_ok();
        let host = icon_host();
        let has_layer = workerw || host.is_some_and(|host| host != progman);
        let raised_icon_view = icon_view_in(progman).is_some();
        crate::diagnostics::event(format!(
            "desktop.ensure_layer source={} progman={:p} icon_view={} workerw_child={} icon_host={:p} has_layer={} spawned_before={}",
            source,
            progman.0,
            raised_icon_view,
            workerw,
            host.map_or(std::ptr::null_mut(), |hwnd| hwnd.0),
            has_layer,
            SPAWNED.load(Ordering::SeqCst)
        ));
        if !has_layer {
            let sent = unsafe {
                SendMessageTimeoutW(progman, SPAWN_WORKERW, WPARAM(0xD), LPARAM(1), SMTO_NORMAL, 1000, None)
            };
            let sent = sent.0 != 0;
            SPAWNED.store(true, Ordering::SeqCst);
            crate::diagnostics::event(format!(
                "desktop.ensure_layer create_message_sent={} spawned_after={}",
                sent,
                SPAWNED.load(Ordering::SeqCst)
            ));
            std::thread::sleep(std::time::Duration::from_millis(60));
            crate::diagnostics::event("desktop.ensure_layer creation_wait_complete=60ms");
        }
    }

    pub fn ensure_layer() {
        crate::diagnostics::event("desktop.ensure_layer startup_call_begin");
        if let Ok(progman) = unsafe { FindWindowW(w!("Progman"), PCWSTR::null()) } {
            ensure_layer_for(progman, "startup");
        } else {
            crate::diagnostics::event("desktop.ensure_layer startup_call_no_progman");
        }
        crate::diagnostics::event("desktop.ensure_layer startup_call_end");
    }

    pub fn reveal(raw: *mut c_void) {
        // fails (harmlessly) for a window that is not layered (classic layout)
        let result = unsafe { SetLayeredWindowAttributes(HWND(raw), COLORREF(0), 255, LWA_ALPHA) };
        crate::diagnostics::event(format!(
            "desktop.reveal hwnd={:p} alpha_255_result={}",
            raw,
            result.is_ok()
        ));
    }

    pub fn attach(raw: *mut c_void, x: i32, y: i32, w: i32, h: i32) -> Result<(), String> {
        let hwnd = HWND(raw);
        crate::diagnostics::event(format!(
            "desktop.attach begin hwnd={:p} rect=({},{} {}x{})",
            raw, x, y, w, h
        ));
        let progman = unsafe { FindWindowW(w!("Progman"), PCWSTR::null()) }
            .map_err(|_| "desktop window (Progman) not found".to_string())?;

        ensure_layer_for(progman, "attach");

        let (parent, insert_after, layered, layout) = if let Some(view) = icon_view_in(progman) {
            // raised desktop (24H2+): child of Progman, directly under the icon view
            (progman, Some(view), true, "raised-desktop")
        } else if let Some(host) = icon_host() {
            // classic: child of the wallpaper WorkerW that follows the icon host
            let target = unsafe { FindWindowExW(None, Some(host), w!("WorkerW"), PCWSTR::null()) }
                .map_err(|_| "wallpaper window (WorkerW) not found".to_string())?;
            (target, None, false, "classic-workerw")
        } else {
            crate::diagnostics::event("desktop.attach failed: desktop layout not recognised");
            return Err("desktop layout not recognised".into());
        };
        crate::diagnostics::event(format!(
            "desktop.attach layout={} parent={:p} insert_after={:p} layered={}",
            layout,
            parent.0,
            insert_after.map_or(std::ptr::null_mut(), |hwnd| hwnd.0),
            layered
        ));

        let style_result = make_child_style(hwnd, layered);
        crate::diagnostics::event(format!("desktop.attach make_child_style_result={:?}", style_result));
        style_result?;
        // The return value is the *previous* parent (null for a top-level window), so it says nothing
        // about success: verify with GetParent instead.
        unsafe {
            let _ = SetParent(hwnd, Some(parent));
        }
        let actual_parent = unsafe { GetParent(hwnd) }.ok();
        crate::diagnostics::event(format!(
            "desktop.attach set_parent expected={:p} actual={:p} success={}",
            parent.0,
            actual_parent.map_or(std::ptr::null_mut(), |hwnd| hwnd.0),
            actual_parent == Some(parent)
        ));
        if actual_parent != Some(parent) {
            return Err("could not attach to the desktop layer".into());
        }

        // child coordinates are relative to the parent's top-left corner
        let origin = rect_of(parent)?;
        let position_result = unsafe {
            SetWindowPos(hwnd, insert_after, x - origin.left, y - origin.top, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW)
        };
        crate::diagnostics::event(format!(
            "desktop.attach set_window_pos_show_result={}",
            position_result.is_ok()
        ));
        position_result.map_err(|e| e.message())?;
        if layout == "raised-desktop" {
            ensure_workerw_z_order(progman);
        }
        let visible = unsafe { IsWindowVisible(hwnd) }.as_bool();
        crate::diagnostics::event(format!("desktop.attach return visible={}", visible));
        if visible {
            Ok(())
        } else {
            Err("desktop-layer window is not visible".into())
        }
    }

    pub fn detach(raw: *mut c_void) {
        crate::diagnostics::event(format!("desktop.detach begin hwnd={:p}", raw));
        let hwnd = HWND(raw);
        unsafe {
            let _ = SetWindowPos(
                hwnd,
                None,
                0,
                0,
                0,
                0,
                SWP_HIDEWINDOW | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
            );
            let _ = SetParent(hwnd, None);
            let style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;
            SetWindowLongPtrW(hwnd, GWL_STYLE, ((style & !WS_CHILD.0) | WS_POPUP.0) as isize);
        }
    }

    pub fn release_layer() {
        if !SPAWNED.swap(false, Ordering::SeqCst) {
            return;
        }
        unsafe {
            if let Ok(progman) = FindWindowW(w!("Progman"), PCWSTR::null()) {
                SendMessageTimeoutW(progman, SPAWN_WORKERW, WPARAM(0xD), LPARAM(0), SMTO_NORMAL, 1000, None);
            }
        }
    }
}

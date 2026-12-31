//! Tauri `AppHandle`, `Window`, `Webview`, and `RunEvent` lifecycle handlers.

use std::path::Path;
use std::thread;

use tauri::webview::{PageLoadEvent, PageLoadPayload};
use tauri::{
    AppHandle, Emitter, EventTarget, Manager, RunEvent, Runtime, Webview, Window, WindowEvent,
};

use crate::host::{
    CloseReason, HOST_EVENT_CHANNEL, HostError, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL, ManagedHost,
    MenuAction, MenuLabels,
};
use crate::session::ReturnLinks;

use super::super::bounds::{capture_window_geometry, restore_window_geometry};
use super::super::menu::{MenuDispatch, build_tauri_menu, dispatch_menu_id};
use super::super::shutdown::CloseAction;
#[cfg(target_os = "macos")]
use super::super::startup::focus_main_window;
use super::state::{
    CloseExitMode, ManagedWindowState, deliver_close_request_with, exit_mode_for_reason,
    flush_deferred_about_with, handle_main_document_load_start,
    reemit_pending_close_after_snapshot_with,
};

fn emit_pending_host_events<R: Runtime>(app: &AppHandle<R>) {
    if let Some(host) = app.try_state::<ManagedHost>() {
        let _ = host.flush_events_with(|event| {
            app.emit_to(
                EventTarget::webview(MAIN_WEBVIEW_LABEL),
                HOST_EVENT_CHANNEL,
                event,
            )
        });
    }
}

fn emit_about_menu_event<R: Runtime>(app: &AppHandle<R>) {
    if let Some(host) = app.try_state::<ManagedHost>() {
        let _ = host.with_state(|state| {
            let _ = state.enqueue_menu_action(MenuAction::About)?;
            Ok(())
        });
        emit_pending_host_events(app);
    }
}

fn execute_single_close<R: Runtime>(app: &AppHandle<R>, reason: CloseReason) {
    match exit_mode_for_reason(reason) {
        CloseExitMode::DestroyMainWindow => {
            if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
                let _ = window.destroy();
            } else {
                app.exit(0);
            }
        }
        CloseExitMode::ExitApp => {
            app.exit(0);
        }
        CloseExitMode::RequestRestart => {
            app.request_restart();
        }
    }
}

fn start_bounded_shutdown<R: Runtime>(app: &AppHandle<R>) {
    let Some(window_state) = app.try_state::<ManagedWindowState>() else {
        app.exit(0);
        return;
    };
    let Some(claimed_reason) = window_state.begin_cleanup() else {
        return;
    };

    if let Some(rect) = app
        .get_webview_window(MAIN_WINDOW_LABEL)
        .and_then(|main_window| capture_window_geometry(&main_window))
    {
        window_state.record_geometry(rect);
    }
    window_state.flush_geometry();

    let app_handle = app.clone();
    let spawn_result = thread::Builder::new()
        .name("avandar-shutdown-driver".to_owned())
        .spawn(move || {
            if let (Some(window_state), Some(host)) = (
                app_handle.try_state::<ManagedWindowState>(),
                app_handle.try_state::<ManagedHost>(),
            ) {
                window_state.finish_native_close(
                    &host,
                    crate::signals::app_signals(),
                    claimed_reason,
                );
            }
            let permitted_reason = app_handle
                .try_state::<ManagedWindowState>()
                .and_then(|state| state.mark_close_permitted());
            if let Some(reason) = permitted_reason {
                let close_handle = app_handle.clone();
                let _ = app_handle.run_on_main_thread(move || {
                    execute_single_close(&close_handle, reason);
                });
            }
        });

    if spawn_result.is_err() {
        if let Some(host) = app.try_state::<ManagedHost>() {
            window_state.finish_native_close(&host, crate::signals::app_signals(), claimed_reason);
        }
        if let Some(reason) = window_state.mark_close_permitted() {
            execute_single_close(app, reason);
        }
    }
}

fn initiate_close<R: Runtime>(app: &AppHandle<R>, reason: CloseReason) {
    let action = {
        let Some(window_state) = app.try_state::<ManagedWindowState>() else {
            return;
        };
        window_state.request_close(reason)
    };

    match action {
        CloseAction::Stay => {}
        CloseAction::Ask { id, reason } => {
            if let (Some(host), Some(window_state)) = (
                app.try_state::<ManagedHost>(),
                app.try_state::<ManagedWindowState>(),
            ) {
                let _ = deliver_close_request_with(&host, &window_state, id, reason, |event| {
                    app.emit_to(
                        EventTarget::webview(MAIN_WEBVIEW_LABEL),
                        HOST_EVENT_CHANNEL,
                        event,
                    )
                });
            } else if let Some(window_state) = app.try_state::<ManagedWindowState>() {
                window_state.cancel_pending(id);
            }
        }
        CloseAction::Proceed(_) => {
            start_bounded_shutdown(app);
        }
    }
}

/// Applies localized menu labels onto the running Tauri application while `ManagedHost` is
/// locked without re-acquiring `ManagedHost` or running inline main-thread event flushes.
///
/// # Errors
///
/// Returns [`crate::host::HostErrorCode::InternalError`] when native menu construction
/// or installation fails.
pub fn apply_menu_labels<R: Runtime>(
    app: &AppHandle<R>,
    labels: &MenuLabels,
) -> Result<(), HostError> {
    let menu = build_tauri_menu(app, labels).map_err(|_| HostError::internal())?;
    let _ = app.set_menu(menu).map_err(|_| HostError::internal())?;
    Ok(())
}

/// Completes post-snapshot host coordination after `host_snapshot` releases [`ManagedHost`].
///
/// Marks the renderer ready, flushes any buffered pre-mount `About` trigger, and
/// re-emits any active pending close confirmation.
pub fn finish_renderer_snapshot<R: Runtime>(app: &AppHandle<R>, snapshot_seq: u64) {
    if let (Some(host), Some(window_state)) = (
        app.try_state::<ManagedHost>(),
        app.try_state::<ManagedWindowState>(),
    ) {
        let _ = flush_deferred_about_with(&host, &window_state, |event| {
            app.emit_to(
                EventTarget::webview(MAIN_WEBVIEW_LABEL),
                HOST_EVENT_CHANNEL,
                event,
            )
        });
        let _ =
            reemit_pending_close_after_snapshot_with(&host, &window_state, snapshot_seq, |event| {
                app.emit_to(
                    EventTarget::webview(MAIN_WEBVIEW_LABEL),
                    HOST_EVENT_CHANNEL,
                    event,
                )
            });
    }
}

/// Records a validated `host_close_reply` answer against [`ManagedWindowState`] while
/// [`ManagedHost`] is locked without starting shutdown inline.
///
/// # Errors
///
/// Returns [`crate::host::HostErrorCode::CloseReplyUnknown`] if `id` does not match an
/// active confirmation or [`crate::host::HostErrorCode::InternalError`] if state is
/// unavailable or poisoned.
pub fn apply_close_reply<R: Runtime>(
    app: &AppHandle<R>,
    id: u64,
    allow: bool,
) -> Result<(), HostError> {
    let window_state = app
        .try_state::<ManagedWindowState>()
        .ok_or_else(HostError::internal)?;
    let _ = window_state.finish_close(id, allow)?;
    Ok(())
}

/// Starts bounded shutdown strictly after `host_close_reply` clears `pending_close_id`
/// and releases [`ManagedHost`].
pub fn finish_close_reply<R: Runtime>(app: &AppHandle<R>) {
    if app.try_state::<ManagedWindowState>().is_some() {
        start_bounded_shutdown(app);
    }
}

/// Restores saved geometry onto the `main` window if present.
pub fn restore_main_window<R: Runtime>(app: &AppHandle<R>, geometry_path: Option<&Path>) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        restore_window_geometry(&window, geometry_path);
    }
}

/// Handles native menu item activations dispatched by Tauri.
pub fn handle_menu_event<R: Runtime>(app: &AppHandle<R>, menu_id: &str) {
    let Some(dispatch) = dispatch_menu_id(menu_id) else {
        return;
    };
    match dispatch {
        MenuDispatch::EmitHostMenu(MenuAction::About) => {
            let emit_now = app
                .try_state::<ManagedWindowState>()
                .is_none_or(|state| state.record_about_trigger());
            if emit_now {
                emit_about_menu_event(app);
            }
        }
        MenuDispatch::RequestClose(reason) => {
            initiate_close(app, reason);
        }
        MenuDispatch::Edit(_) | MenuDispatch::Window(_) => {}
    }
}

/// Handles window move, resize, DPI change, and close-request events for `main`.
pub fn handle_window_event<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    if window.label() != MAIN_WINDOW_LABEL {
        return;
    }
    let app = window.app_handle();
    match event {
        WindowEvent::Focused(true) => {
            crate::signals::app_signals().record_now(crate::signals::SignalKind::Foreground);
        }
        WindowEvent::Moved(_)
        | WindowEvent::Resized(_)
        | WindowEvent::ScaleFactorChanged { .. } => {
            if let (Some(main_window), Some(window_state)) = (
                app.get_webview_window(MAIN_WINDOW_LABEL),
                app.try_state::<ManagedWindowState>(),
            ) && let Some(rect) = capture_window_geometry(&main_window)
            {
                window_state.record_geometry(rect);
            }
        }
        WindowEvent::CloseRequested { api, .. } => {
            let permitted = app
                .try_state::<ManagedWindowState>()
                .is_some_and(|state| state.is_close_permitted());
            if !permitted {
                api.prevent_close();
                initiate_close(app, CloseReason::Window);
            }
        }
        _ => {}
    }
}

/// Resets per-document close-replay suppression when the `main` webview starts loading a document.
pub fn handle_page_load<R: Runtime>(webview: &Webview<R>, payload: &PageLoadPayload<'_>) {
    if webview.label() != MAIN_WEBVIEW_LABEL
        || webview.window().label() != MAIN_WINDOW_LABEL
        || !matches!(payload.event(), PageLoadEvent::Started)
    {
        return;
    }
    if let Some(host) = webview.app_handle().try_state::<ManagedHost>() {
        handle_main_document_load_start(&host);
    }
}

/// Handles application-level exit, macOS dock reopen events, and the links that
/// macOS hands over.
///
/// A link holds a one-time code. `tao` logs the whole link at level `trace`, so
/// no logger of this app may take `tao` at that level.
pub fn handle_run_event<R: Runtime>(app: &AppHandle<R>, event: &RunEvent, links: &ReturnLinks) {
    // Windows passes links as arguments instead.
    #[cfg(not(target_os = "macos"))]
    let _ = links;
    match event {
        RunEvent::ExitRequested { api, .. } => {
            let permitted = app
                .try_state::<ManagedWindowState>()
                .is_some_and(|state| state.is_close_permitted());
            if !permitted {
                api.prevent_exit();
                initiate_close(app, CloseReason::Quit);
            }
        }
        RunEvent::Exit => {
            if let Some(window_state) = app.try_state::<ManagedWindowState>() {
                window_state.flush_geometry();
                if let Some(host) = app.try_state::<ManagedHost>() {
                    window_state.finish_native_close(
                        &host,
                        crate::signals::app_signals(),
                        CloseReason::Quit,
                    );
                }
            }
        }
        #[cfg(target_os = "macos")]
        RunEvent::Opened { urls } => {
            for url in urls {
                // The session tells the window what a link has changed.
                let _ = links.accept_return(url);
            }
            // Without a window yet, the app is starting and will show one.
            focus_main_window(app);
        }
        #[cfg(target_os = "macos")]
        RunEvent::Reopen {
            has_visible_windows: false,
            ..
        } => {
            focus_main_window(app);
        }
        _ => {}
    }
}

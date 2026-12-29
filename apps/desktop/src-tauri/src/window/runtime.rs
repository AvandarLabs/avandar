//! Thin Tauri runtime integration for window placement, menus, and shutdown coordination.
//!
//! # Lock ordering
//!
//! Whenever both [`crate::host::ManagedHost`] and [`ManagedWindowState`] are accessed in one
//! call chain, locks are acquired in the strict acyclic order:
//! `ManagedHost` -> `ManagedWindowState::coordinator` / `ManagedWindowState::work_state`.
//! Runtime callbacks (`handle_menu_event`, `handle_window_event`, `handle_run_event`) always
//! drop any [`ManagedWindowState`] guard before acquiring [`crate::host::ManagedHost`], and
//! `host_set_menu` schedules deferred About emission asynchronously via `run_on_main_thread`.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Emitter, EventTarget, Manager, RunEvent, Runtime, Window, WindowEvent};

use crate::host::{
    CloseReason, HOST_EVENT_CHANNEL, HostError, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL, ManagedHost,
    MenuAction, MenuLabels,
};

use super::bounds::{persist_window_geometry, restore_window_geometry};
use super::menu::{MenuDispatch, build_tauri_menu, dispatch_menu_id};
use super::shutdown::{
    CloseAction, DEFAULT_CLEANUP_TIMEOUT, ShutdownCoordinator, run_bounded_cleanup,
};
#[cfg(target_os = "macos")]
use super::startup::focus_main_window;

/// Readiness state for forwarding native About menu events to the renderer.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum AboutDeliveryState {
    /// Renderer has not completed initial menu sync yet; no About trigger pending.
    #[default]
    AwaitingRenderer,
    /// Renderer has not mounted yet and an About trigger is buffered until ready.
    Deferred,
    /// Renderer is ready and receives About events immediately.
    Ready,
}

/// Mutable activity and pre-mount About state owned by [`ManagedWindowState`].
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub struct WindowWorkState {
    /// Whether an open editor has unsaved changes.
    pub dirty: bool,
    /// Whether a local import job is currently running.
    pub importing: bool,
    /// Delivery state for native About menu events across renderer startup.
    pub about_delivery: AboutDeliveryState,
}

impl WindowWorkState {
    /// Records an About menu trigger, returning `true` when it can be emitted immediately
    /// or `false` when buffered until the renderer attaches.
    pub const fn record_about_trigger(&mut self) -> bool {
        match self.about_delivery {
            AboutDeliveryState::Ready => true,
            AboutDeliveryState::AwaitingRenderer | AboutDeliveryState::Deferred => {
                self.about_delivery = AboutDeliveryState::Deferred;
                false
            }
        }
    }

    /// Marks the renderer ready and returns `true` if a buffered About trigger must be flushed.
    pub const fn mark_renderer_ready(&mut self) -> bool {
        let flush_about = matches!(self.about_delivery, AboutDeliveryState::Deferred);
        self.about_delivery = AboutDeliveryState::Ready;
        flush_about
    }
}

/// Tauri-managed runtime state coordinating window geometry, menus, and safe shutdown.
pub struct ManagedWindowState {
    coordinator: Mutex<ShutdownCoordinator>,
    work_state: Mutex<WindowWorkState>,
    geometry_path: Option<PathBuf>,
    cleanup_timeout: Duration,
}

impl ManagedWindowState {
    /// Creates managed window runtime state backed by `geometry_path`.
    #[must_use]
    pub const fn new(geometry_path: Option<PathBuf>) -> Self {
        Self {
            coordinator: Mutex::new(ShutdownCoordinator::new()),
            work_state: Mutex::new(WindowWorkState {
                dirty: false,
                importing: false,
                about_delivery: AboutDeliveryState::AwaitingRenderer,
            }),
            geometry_path,
            cleanup_timeout: DEFAULT_CLEANUP_TIMEOUT,
        }
    }

    /// Returns the configured path for geometry-only persistence, if available.
    #[must_use]
    pub fn geometry_path(&self) -> Option<&Path> {
        self.geometry_path.as_deref()
    }

    fn current_work_flags(&self) -> (bool, bool) {
        self.work_state
            .lock()
            .map_or((false, false), |guard| (guard.dirty, guard.importing))
    }

    fn is_close_permitted(&self) -> bool {
        self.coordinator
            .lock()
            .is_ok_and(|guard| guard.is_close_permitted())
    }

    fn request_close(&self, reason: CloseReason) -> CloseAction {
        let (dirty, importing) = self.current_work_flags();
        self.coordinator
            .lock()
            .map_or(CloseAction::Stay, |mut guard| {
                guard.request_close(reason, dirty, importing)
            })
    }

    fn finish_close(&self, id: u64, allow: bool) -> Result<CloseAction, HostError> {
        let mut guard = self.coordinator.lock().map_err(|_| HostError::internal())?;
        if guard.pending().map(|pending| pending.id) != Some(id) {
            return Err(HostError::close_reply_unknown());
        }
        Ok(guard.finish_close(id, allow))
    }

    fn cancel_pending(&self, id: u64) {
        if let Ok(mut guard) = self.coordinator.lock() {
            guard.cancel_pending(id);
        }
    }

    fn begin_cleanup(&self) -> Option<CloseReason> {
        self.coordinator
            .lock()
            .ok()
            .and_then(|mut guard| guard.begin_cleanup())
    }

    fn mark_close_permitted(&self) -> Option<CloseReason> {
        self.coordinator
            .lock()
            .ok()
            .and_then(|mut guard| guard.mark_close_permitted())
    }

    fn record_about_trigger(&self) -> bool {
        self.work_state
            .lock()
            .map_or(true, |mut guard| guard.record_about_trigger())
    }

    fn mark_renderer_ready(&self) -> bool {
        self.work_state
            .lock()
            .is_ok_and(|mut guard| guard.mark_renderer_ready())
    }
}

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

fn emit_close_request_event<R: Runtime>(app: &AppHandle<R>, id: u64, reason: CloseReason) -> bool {
    let Some(host) = app.try_state::<ManagedHost>() else {
        return false;
    };
    let enqueued = host
        .with_state(|state| {
            let _ = state.enqueue_close_request(id, reason)?;
            Ok(())
        })
        .is_ok();
    if enqueued {
        emit_pending_host_events(app);
    }
    enqueued
}

fn execute_single_close<R: Runtime>(app: &AppHandle<R>, reason: CloseReason) {
    match reason {
        CloseReason::Window => {
            if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
                let _ = window.destroy();
            } else {
                app.exit(0);
            }
        }
        CloseReason::Quit => {
            app.exit(0);
        }
        CloseReason::Restart | CloseReason::Update => {
            app.restart();
        }
    }
}

fn start_bounded_shutdown<R: Runtime>(app: &AppHandle<R>) {
    let Some(window_state) = app.try_state::<ManagedWindowState>() else {
        app.exit(0);
        return;
    };
    let Some(_claimed_reason) = window_state.begin_cleanup() else {
        return;
    };

    if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        persist_window_geometry(&main_window, window_state.geometry_path());
    }

    let timeout = window_state.cleanup_timeout;
    let app_handle = app.clone();
    let spawn_result = thread::Builder::new()
        .name("avandar-shutdown-driver".to_owned())
        .spawn(move || {
            let _outcome = run_bounded_cleanup(timeout, |_cancelled| true);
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

    if spawn_result.is_err()
        && let Some(reason) = window_state.mark_close_permitted()
    {
        execute_single_close(app, reason);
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
            if !emit_close_request_event(app, id, reason)
                && let Some(window_state) = app.try_state::<ManagedWindowState>()
            {
                window_state.cancel_pending(id);
            }
        }
        CloseAction::Proceed(_) => {
            start_bounded_shutdown(app);
        }
    }
}

/// Applies localized menu labels onto the running Tauri application and flushes any
/// pre-mount About event once the renderer becomes ready.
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

    let should_flush_about = app
        .try_state::<ManagedWindowState>()
        .is_some_and(|state| state.mark_renderer_ready());
    if should_flush_about {
        let deferred_handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            emit_about_menu_event(&deferred_handle);
        });
    }
    Ok(())
}

/// Handles a validated `host_close_reply` answer from the renderer via [`ManagedWindowState`].
///
/// # Errors
///
/// Returns [`crate::host::HostErrorCode::InternalError`] if window coordinator state is
/// unavailable or poisoned.
pub fn apply_close_reply<R: Runtime>(
    app: &AppHandle<R>,
    id: u64,
    allow: bool,
) -> Result<(), HostError> {
    let action = {
        let window_state = app
            .try_state::<ManagedWindowState>()
            .ok_or_else(HostError::internal)?;
        window_state.finish_close(id, allow)?
    };

    if matches!(action, CloseAction::Proceed(_)) {
        let shutdown_handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            start_bounded_shutdown(&shutdown_handle);
        });
    }
    Ok(())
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
        WindowEvent::Moved(_)
        | WindowEvent::Resized(_)
        | WindowEvent::ScaleFactorChanged { .. } => {
            if let (Some(main_window), Some(window_state)) = (
                app.get_webview_window(MAIN_WINDOW_LABEL),
                app.try_state::<ManagedWindowState>(),
            ) {
                persist_window_geometry(&main_window, window_state.geometry_path());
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

/// Handles application-level exit and macOS dock reopen events.
pub fn handle_run_event<R: Runtime>(app: &AppHandle<R>, event: &RunEvent) {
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

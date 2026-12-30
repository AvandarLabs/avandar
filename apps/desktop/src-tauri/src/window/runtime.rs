//! Thin Tauri runtime integration for window placement, menus, and shutdown coordination.
//!
//! # Lock ordering
//!
//! Whenever both [`crate::host::ManagedHost`] and [`ManagedWindowState`] are accessed in one
//! call chain, locks are acquired in the strict acyclic order:
//! `ManagedHost` -> `ManagedWindowState::coordinator` / `ManagedWindowState::work_state`.
//! Because `tauri-runtime-wry`'s `AppHandle::run_on_main_thread` executes inline when already
//! called on the main UI thread, handlers invoked while `ManagedHost` is locked
//! ([`apply_menu_labels`] and [`apply_close_reply`]) never re-enter `ManagedHost` or start
//! shutdown inline. Instead, [`finish_renderer_snapshot`] and [`finish_close_reply`] run strictly
//! after `ManagedHost::with_state` drops its guard.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use tauri::webview::{PageLoadEvent, PageLoadPayload};
use tauri::{
    AppHandle, Emitter, EventTarget, Manager, RunEvent, Runtime, Webview, Window, WindowEvent,
};

use crate::host::{
    CloseReason, HOST_EVENT_CHANNEL, HostError, HostEvent, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL,
    ManagedHost, MenuAction, MenuLabels,
};

use super::bounds::{
    DEFAULT_GEOMETRY_DEBOUNCE, DebouncedGeometryWriter, Rect, capture_window_geometry,
    restore_window_geometry,
};
use super::menu::{MenuDispatch, build_tauri_menu, dispatch_menu_id};
use super::shutdown::{
    CloseAction, DEFAULT_CLEANUP_TIMEOUT, PendingClose, ShutdownCoordinator, run_bounded_cleanup,
};
#[cfg(target_os = "macos")]
use super::startup::focus_main_window;

/// Readiness state for forwarding native About menu events to the renderer.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum AboutDeliveryState {
    /// Renderer has not completed its initial snapshot handshake yet; no About trigger pending.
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
    /// Returns `true` once the renderer has completed its initial snapshot handshake.
    #[must_use]
    pub const fn is_renderer_ready(&self) -> bool {
        matches!(self.about_delivery, AboutDeliveryState::Ready)
    }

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

/// Final native close mechanism chosen for an approved [`CloseReason`].
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CloseExitMode {
    /// Destroy the `main` window so the single-window app shuts down cleanly.
    DestroyMainWindow,
    /// Exit the Tauri application cleanly via `AppHandle::exit(0)`.
    ExitApp,
    /// Request a graceful event-loop restart via `AppHandle::request_restart()` so
    /// `RunEvent::Exit` runs single-instance cleanup before spawning the new process.
    RequestRestart,
}

/// Maps an approved [`CloseReason`] to its final [`CloseExitMode`].
#[must_use]
pub const fn exit_mode_for_reason(reason: CloseReason) -> CloseExitMode {
    match reason {
        CloseReason::Window => CloseExitMode::DestroyMainWindow,
        CloseReason::Quit => CloseExitMode::ExitApp,
        CloseReason::Restart | CloseReason::Update => CloseExitMode::RequestRestart,
    }
}

/// Tauri-managed runtime state coordinating window geometry, menus, and safe shutdown.
pub struct ManagedWindowState {
    coordinator: Mutex<ShutdownCoordinator>,
    work_state: Mutex<WindowWorkState>,
    geometry_writer: Option<DebouncedGeometryWriter>,
    cleanup_timeout: Duration,
}

impl ManagedWindowState {
    /// Creates managed window runtime state backed by an optional geometry file path.
    #[must_use]
    pub fn new(geometry_path: Option<PathBuf>) -> Self {
        Self::with_debounce(geometry_path, DEFAULT_GEOMETRY_DEBOUNCE)
    }

    /// Creates managed window runtime state with an explicit geometry write debounce duration.
    #[must_use]
    pub fn with_debounce(geometry_path: Option<PathBuf>, debounce: Duration) -> Self {
        Self {
            coordinator: Mutex::new(ShutdownCoordinator::new()),
            work_state: Mutex::new(WindowWorkState {
                dirty: false,
                importing: false,
                about_delivery: AboutDeliveryState::AwaitingRenderer,
            }),
            geometry_writer: geometry_path.map(|path| DebouncedGeometryWriter::new(path, debounce)),
            cleanup_timeout: DEFAULT_CLEANUP_TIMEOUT,
        }
    }

    /// Returns the configured path for geometry-only persistence, if available.
    #[must_use]
    pub fn geometry_path(&self) -> Option<&Path> {
        self.geometry_writer
            .as_ref()
            .map(DebouncedGeometryWriter::path)
    }

    /// Updates active editor dirty and import flags tracked by the shutdown coordinator.
    pub fn set_work_flags(&self, dirty: bool, importing: bool) {
        if let Ok(mut guard) = self.work_state.lock() {
            guard.dirty = dirty;
            guard.importing = importing;
        }
    }

    /// Returns the currently active pending close confirmation, if any.
    #[must_use]
    pub fn pending_close(&self) -> Option<PendingClose> {
        self.coordinator
            .lock()
            .ok()
            .and_then(|guard| guard.pending())
    }

    /// Records a validated window geometry snapshot for debounced off-UI-thread persistence.
    pub fn record_geometry(&self, rect: Rect) {
        if let Some(writer) = &self.geometry_writer {
            writer.record(rect);
        }
    }

    /// Flushes the latest captured window geometry to disk.
    pub fn flush_geometry(&self) {
        if let Some(writer) = &self.geometry_writer {
            writer.flush();
        }
    }

    /// Records an About menu trigger, returning `true` when ready to emit immediately.
    #[must_use]
    pub fn record_about_trigger(&self) -> bool {
        self.work_state
            .lock()
            .map_or(true, |mut guard| guard.record_about_trigger())
    }

    /// Marks the renderer ready and returns `true` if a buffered pre-mount About must flush.
    #[must_use]
    pub fn mark_renderer_ready(&self) -> bool {
        self.work_state
            .lock()
            .is_ok_and(|mut guard| guard.mark_renderer_ready())
    }

    /// Evaluates a close request against current work flags and renderer readiness.
    ///
    /// Clean closes proceed immediately even before the renderer mounts. Dirty or
    /// importing closes refuse entering `Pending` while no renderer listener exists,
    /// avoiding a permanently wedged confirmation state.
    #[must_use]
    pub fn request_close(&self, reason: CloseReason) -> CloseAction {
        let (dirty, importing, renderer_ready) = self
            .work_state
            .lock()
            .map_or((false, false, false), |guard| {
                (guard.dirty, guard.importing, guard.is_renderer_ready())
            });
        if (dirty || importing) && !renderer_ready {
            return CloseAction::Stay;
        }
        self.coordinator
            .lock()
            .map_or(CloseAction::Stay, |mut guard| {
                guard.request_close(reason, dirty, importing)
            })
    }

    /// Applies a validated renderer close reply against the coordinator.
    ///
    /// # Errors
    ///
    /// Returns [`crate::host::HostErrorCode::CloseReplyUnknown`] if `id` does not match the
    /// active pending close confirmation, or [`crate::host::HostErrorCode::InternalError`]
    /// if the coordinator lock is poisoned.
    pub fn finish_close(&self, id: u64, allow: bool) -> Result<CloseAction, HostError> {
        let mut guard = self.coordinator.lock().map_err(|_| HostError::internal())?;
        if guard.pending().map(|pending| pending.id) != Some(id) {
            return Err(HostError::close_reply_unknown());
        }
        Ok(guard.finish_close(id, allow))
    }

    /// Rolls back a pending close confirmation when prompt delivery to the renderer fails.
    pub fn cancel_pending(&self, id: u64) {
        if let Ok(mut guard) = self.coordinator.lock() {
            guard.cancel_pending(id);
        }
    }

    /// Claims the one-shot cleanup slot after shutdown has been approved.
    #[must_use]
    pub fn begin_cleanup(&self) -> Option<CloseReason> {
        self.coordinator
            .lock()
            .ok()
            .and_then(|mut guard| guard.begin_cleanup())
    }

    /// Claims the one-shot final close permit after bounded cleanup completes.
    #[must_use]
    pub fn mark_close_permitted(&self) -> Option<CloseReason> {
        self.coordinator
            .lock()
            .ok()
            .and_then(|mut guard| guard.mark_close_permitted())
    }

    /// Returns `true` once bounded cleanup finished and final close is permitted.
    #[must_use]
    pub fn is_close_permitted(&self) -> bool {
        self.coordinator
            .lock()
            .is_ok_and(|guard| guard.is_close_permitted())
    }
}

/// Flushes a buffered pre-mount `About` trigger once the renderer is ready using `emit`.
///
/// Must be called only after [`ManagedHost`] is unlocked so emitting never deadlocks on
/// `ManagedHost::state`.
///
/// # Errors
///
/// Returns [`HostError`] if locking [`ManagedHost`] or sequencing the `About` event fails.
pub fn flush_deferred_about_with<E, F>(
    host: &ManagedHost,
    window_state: &ManagedWindowState,
    mut emit: F,
) -> Result<bool, HostError>
where
    F: FnMut(&HostEvent) -> Result<(), E>,
{
    if !window_state.mark_renderer_ready() {
        return Ok(false);
    }
    host.with_state(|state| {
        let _ = state.enqueue_menu_action(MenuAction::About)?;
        let events = state.drain_events();
        for event in &events {
            if emit(event).is_err() {
                state.record_emit_failure(event.seq);
            }
        }
        Ok(true)
    })
}

/// Enqueues and emits an active `close` confirmation event.
///
/// Verifies `window_state` still holds `(id, reason)` inside [`ManagedHost`], and
/// rolls back both [`ManagedHost`] and [`ManagedWindowState`] only on initial delivery failure.
pub fn deliver_close_request_with<E, F>(
    host: &ManagedHost,
    window_state: &ManagedWindowState,
    id: u64,
    reason: CloseReason,
    mut emit: F,
) -> bool
where
    F: FnMut(&HostEvent) -> Result<(), E>,
{
    host.with_state(|state| {
        if window_state.pending_close() != Some(PendingClose { id, reason }) {
            return Ok(false);
        }
        let was_already_pending = state.pending_close_id() == Some(id);
        let Ok(close_event) = state.enqueue_close_request(id, reason) else {
            if !was_already_pending {
                window_state.cancel_pending(id);
            }
            return Ok(false);
        };
        let target_seq = close_event.seq;
        let events = state.drain_events();
        let mut target_emitted = false;
        for event in &events {
            if emit(event).is_err() {
                state.record_emit_failure(event.seq);
            } else if event.seq == target_seq {
                target_emitted = true;
            }
        }
        if !target_emitted && !was_already_pending {
            let _ = state.clear_pending_close_if_matches(id);
            window_state.cancel_pending(id);
        }
        Ok(target_emitted)
    })
    .unwrap_or_else(|_| {
        window_state.cancel_pending(id);
        false
    })
}

/// Re-emits an active pending close confirmation after an authorized `host_snapshot`.
///
/// Runs after releasing [`ManagedHost`] and skips redundant re-emission for any
/// snapshot sequence already covered by an earlier re-emit.
///
/// # Errors
///
/// Returns [`HostError`] if locking [`ManagedHost`] or sequencing the `close` event fails.
pub fn reemit_pending_close_after_snapshot_with<E, F>(
    host: &ManagedHost,
    window_state: &ManagedWindowState,
    snapshot_seq: u64,
    mut emit: F,
) -> Result<bool, HostError>
where
    F: FnMut(&HostEvent) -> Result<(), E>,
{
    host.with_state(|state| {
        let Some(pending) = window_state.pending_close() else {
            return Ok(false);
        };
        if state.pending_close_id() != Some(pending.id) {
            return Ok(false);
        }
        if state
            .pending_close_reemitted_at_seq()
            .is_some_and(|reemitted_seq| snapshot_seq <= reemitted_seq)
        {
            return Ok(false);
        }
        let close_event = state.enqueue_close_request(pending.id, pending.reason)?;
        let target_seq = close_event.seq;
        let events = state.drain_events();
        let mut target_emitted = false;
        for event in &events {
            if emit(event).is_err() {
                state.record_emit_failure(event.seq);
            } else if event.seq == target_seq {
                target_emitted = true;
            }
        }
        if target_emitted {
            state.mark_pending_close_reemitted_at(target_seq);
        }
        Ok(target_emitted)
    })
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
    let Some(_claimed_reason) = window_state.begin_cleanup() else {
        return;
    };

    if let Some(rect) = app
        .get_webview_window(MAIN_WINDOW_LABEL)
        .and_then(|main_window| capture_window_geometry(&main_window))
    {
        window_state.record_geometry(rect);
    }
    window_state.flush_geometry();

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

    if spawn_result.is_err() {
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
        WindowEvent::Moved(_)
        | WindowEvent::Resized(_)
        | WindowEvent::ScaleFactorChanged { .. } => {
            if let (Some(main_window), Some(window_state)) = (
                app.get_webview_window(MAIN_WINDOW_LABEL),
                app.try_state::<ManagedWindowState>(),
            ) {
                if let Some(rect) = capture_window_geometry(&main_window) {
                    window_state.record_geometry(rect);
                }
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

/// Clears only the per-document close-replay suppression marker on main document load start.
///
/// Preserves any active pending close identifier, reason, and work flags so the replacement
/// renderer's initial `host_snapshot` automatically replays the confirmation once.
pub fn handle_main_document_load_start(host: &ManagedHost) {
    let _ = host.with_state(|state| {
        state.clear_pending_close_reemitted_at();
        Ok(())
    });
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
        RunEvent::Exit => {
            if let Some(window_state) = app.try_state::<ManagedWindowState>() {
                window_state.flush_geometry();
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

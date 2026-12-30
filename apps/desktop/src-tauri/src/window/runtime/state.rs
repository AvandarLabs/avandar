//! Managed window runtime state and pure host-event delivery coordination.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use crate::host::{CloseReason, HostError, HostEvent, ManagedHost, MenuAction};

use super::super::bounds::{DEFAULT_GEOMETRY_DEBOUNCE, DebouncedGeometryWriter, Rect};
use super::super::shutdown::{
    CloseAction, DEFAULT_CLEANUP_TIMEOUT, PendingClose, ShutdownCoordinator,
};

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

type CloseTask = Box<dyn FnOnce(Arc<AtomicBool>) -> bool + Send>;

/// Shared shutdown and readiness state retained by the native host.
pub struct ManagedWindowState {
    close_tasks: Mutex<Vec<CloseTask>>,
    cleanup_finished: AtomicBool,
    coordinator: Mutex<ShutdownCoordinator>,
    work_state: Mutex<WindowWorkState>,
    geometry_writer: Option<DebouncedGeometryWriter>,
    pub(super) cleanup_timeout: Duration,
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
            close_tasks: Mutex::new(Vec::new()),
            cleanup_finished: AtomicBool::new(false),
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

    /// Registers bounded native cleanup work before its owning resources close.
    pub fn add_close_task(&self, task: impl FnOnce(Arc<AtomicBool>) -> bool + Send + 'static) {
        if let Ok(mut tasks) = self.close_tasks.lock() {
            tasks.push(Box::new(task));
        }
    }

    /// Finishes approved native work before releasing active part resources.
    pub fn finish_native_close(
        &self,
        host: &ManagedHost,
        signals: &crate::signals::SignalBus,
        reason: CloseReason,
    ) {
        if self.cleanup_finished.swap(true, Ordering::AcqRel) {
            return;
        }
        // Reject launches before subscribers can observe close. Release the
        // host lock before checking each subscriber's lease and draining.
        let _ = host.with_state(|state| {
            state.stop_launches();
            Ok(())
        });
        signals.finish_close(reason == CloseReason::Update);
        let tasks = self
            .close_tasks
            .lock()
            .map(|mut tasks| std::mem::take(&mut *tasks))
            .unwrap_or_default();
        let _ =
            super::super::shutdown::run_bounded_cleanup(self.cleanup_timeout, move |cancelled| {
                let mut completed = true;
                for task in tasks {
                    if cancelled.load(Ordering::Acquire) {
                        return false;
                    }
                    // Failure in one service must not skip the other services.
                    completed &= task(Arc::clone(&cancelled));
                }
                completed
            });
        let _ = host.with_state(crate::host::HostState::close_parts);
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

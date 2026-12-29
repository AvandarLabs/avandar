//! Single-in-flight close and quit confirmation coordinator with bounded cleanup.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::thread;
use std::time::Duration;

use crate::host::{CloseReason, MAX_SAFE_WIRE_INT};

/// Default bounded wait duration for shutdown cleanup before permitting final close.
pub const DEFAULT_CLEANUP_TIMEOUT: Duration = Duration::from_secs(2);

/// Decision returned by [`ShutdownCoordinator`] for close requests and renderer replies.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CloseAction {
    /// Keep the window open and preserve active work untouched.
    Stay,
    /// Ask the renderer for confirmation using `id` and `reason`.
    Ask {
        /// Positive monotonic identifier echoed back by `host_close_reply`.
        id: u64,
        /// Trigger reason for the close request.
        reason: CloseReason,
    },
    /// Proceed with bounded cleanup and permit a single close for `reason`.
    Proceed(CloseReason),
}

/// Active close confirmation waiting for a renderer reply.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct PendingClose {
    /// Positive monotonic identifier echoed back by `host_close_reply`.
    pub id: u64,
    /// Trigger reason for the pending close request.
    pub reason: CloseReason,
}

/// Outcome of running bounded shutdown cleanup before permitting final close.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CleanupOutcome {
    /// Cleanup completed within the timeout budget.
    Completed,
    /// Cleanup reported failure within the timeout budget.
    Failed,
    /// Cleanup exceeded the timeout budget and cancellation was signaled.
    TimedOut,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum ShutdownPhase {
    Idle,
    Pending(PendingClose),
    Closing {
        reason: CloseReason,
        cleanup_started: bool,
        close_permitted: bool,
    },
}

/// Coordinates close, quit, restart, and update requests with one in-flight confirmation.
#[derive(Debug)]
pub struct ShutdownCoordinator {
    next_id: u64,
    phase: ShutdownPhase,
}

impl Default for ShutdownCoordinator {
    fn default() -> Self {
        Self::new()
    }
}

impl ShutdownCoordinator {
    /// Creates an idle shutdown coordinator.
    #[must_use]
    pub const fn new() -> Self {
        Self {
            next_id: 1,
            phase: ShutdownPhase::Idle,
        }
    }

    /// Returns the currently pending confirmation request, if any.
    #[must_use]
    pub const fn pending(&self) -> Option<PendingClose> {
        match self.phase {
            ShutdownPhase::Pending(pending) => Some(pending),
            ShutdownPhase::Idle | ShutdownPhase::Closing { .. } => None,
        }
    }

    /// Returns `true` once shutdown has been approved and entered the closing state.
    #[must_use]
    pub const fn is_closing(&self) -> bool {
        matches!(self.phase, ShutdownPhase::Closing { .. })
    }

    /// Returns `true` after bounded cleanup finished and final close is permitted.
    #[must_use]
    pub const fn is_close_permitted(&self) -> bool {
        matches!(
            self.phase,
            ShutdownPhase::Closing {
                close_permitted: true,
                ..
            }
        )
    }

    /// Evaluates a close, quit, restart, or update request against current work state.
    ///
    /// Enforces a single in-flight confirmation across all close reasons, re-asking
    /// with the active `(id, reason)` when already pending, and never starting a second
    /// close once shutdown has already begun.
    pub const fn request_close(
        &mut self,
        reason: CloseReason,
        dirty: bool,
        importing: bool,
    ) -> CloseAction {
        match self.phase {
            ShutdownPhase::Pending(pending) => CloseAction::Ask {
                id: pending.id,
                reason: pending.reason,
            },
            ShutdownPhase::Closing { .. } => CloseAction::Stay,
            ShutdownPhase::Idle => {
                if !dirty && !importing {
                    self.phase = ShutdownPhase::Closing {
                        reason,
                        cleanup_started: false,
                        close_permitted: false,
                    };
                    return CloseAction::Proceed(reason);
                }
                let id = self.next_id;
                if id == 0 || id > MAX_SAFE_WIRE_INT {
                    return CloseAction::Stay;
                }
                self.next_id = id.saturating_add(1);
                self.phase = ShutdownPhase::Pending(PendingClose { id, reason });
                CloseAction::Ask { id, reason }
            }
        }
    }

    /// Evaluates a renderer confirmation reply for `id`.
    ///
    /// Rejects stale, duplicate, or unknown identifiers without altering an active
    /// request. On Stay (`allow == false`), clears only the pending confirmation.
    pub const fn finish_close(&mut self, id: u64, allow: bool) -> CloseAction {
        match self.phase {
            ShutdownPhase::Pending(pending) if pending.id == id => {
                if allow {
                    self.phase = ShutdownPhase::Closing {
                        reason: pending.reason,
                        cleanup_started: false,
                        close_permitted: false,
                    };
                    CloseAction::Proceed(pending.reason)
                } else {
                    self.phase = ShutdownPhase::Idle;
                    CloseAction::Stay
                }
            }
            ShutdownPhase::Idle | ShutdownPhase::Pending(_) | ShutdownPhase::Closing { .. } => {
                CloseAction::Stay
            }
        }
    }

    /// Rolls back a pending close confirmation if delivering the prompt to the renderer failed.
    pub const fn cancel_pending(&mut self, id: u64) {
        if matches!(self.phase, ShutdownPhase::Pending(pending) if pending.id == id) {
            self.phase = ShutdownPhase::Idle;
        }
    }

    /// Claims the one-shot cleanup slot after shutdown has been approved.
    ///
    /// Returns `Some(reason)` at most once so cleanup never runs twice across
    /// concurrent quit events.
    pub const fn begin_cleanup(&mut self) -> Option<CloseReason> {
        match self.phase {
            ShutdownPhase::Closing {
                reason,
                cleanup_started: false,
                close_permitted: false,
            } => {
                self.phase = ShutdownPhase::Closing {
                    reason,
                    cleanup_started: true,
                    close_permitted: false,
                };
                Some(reason)
            }
            ShutdownPhase::Idle | ShutdownPhase::Pending(_) | ShutdownPhase::Closing { .. } => None,
        }
    }

    /// Claims the one-shot final close permit after bounded cleanup finishes.
    ///
    /// Returns `Some(reason)` at most once so the host permits a single close.
    pub const fn mark_close_permitted(&mut self) -> Option<CloseReason> {
        match self.phase {
            ShutdownPhase::Closing {
                reason,
                cleanup_started: true,
                close_permitted: false,
            } => {
                self.phase = ShutdownPhase::Closing {
                    reason,
                    cleanup_started: true,
                    close_permitted: true,
                };
                Some(reason)
            }
            ShutdownPhase::Idle | ShutdownPhase::Pending(_) | ShutdownPhase::Closing { .. } => None,
        }
    }

    /// Runs bounded cleanup once after approval and returns the single close permit.
    pub fn run_cleanup_and_permit<F>(
        &mut self,
        timeout: Duration,
        cleanup: F,
    ) -> Option<(CloseReason, CleanupOutcome)>
    where
        F: FnOnce(Arc<AtomicBool>) -> bool + Send + 'static,
    {
        let _started_reason = self.begin_cleanup()?;
        let outcome = run_bounded_cleanup(timeout, cleanup);
        let permitted_reason = self.mark_close_permitted()?;
        Some((permitted_reason, outcome))
    }
}

/// Runs `cleanup` with a hard `timeout`, signaling cancellation if unresponsive.
///
/// The cancellation flag turns `true` immediately when the deadline expires so
/// cooperative tasks stop promptly, while an unresponsive task cannot trap shutdown.
pub fn run_bounded_cleanup<F>(timeout: Duration, cleanup: F) -> CleanupOutcome
where
    F: FnOnce(Arc<AtomicBool>) -> bool + Send + 'static,
{
    let cancelled = Arc::new(AtomicBool::new(false));
    let worker_cancelled = Arc::clone(&cancelled);
    let (tx, rx) = mpsc::sync_channel::<bool>(1);

    let Ok(handle) = thread::Builder::new()
        .name("avandar-shutdown-cleanup".to_owned())
        .spawn(move || {
            let ok = cleanup(worker_cancelled);
            let _ = tx.send(ok);
        })
    else {
        return CleanupOutcome::Failed;
    };

    match rx.recv_timeout(timeout) {
        Ok(true) => {
            let _ = handle.join();
            CleanupOutcome::Completed
        }
        Ok(false) | Err(RecvTimeoutError::Disconnected) => {
            let _ = handle.join();
            CleanupOutcome::Failed
        }
        Err(RecvTimeoutError::Timeout) => {
            cancelled.store(true, Ordering::Release);
            CleanupOutcome::TimedOut
        }
    }
}

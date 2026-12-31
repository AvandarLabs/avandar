//! Decides when the host compares its stores with the server.

use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use sync_core::SignalKind;

/// Time between comparisons while the app is in use.
pub const ACTIVE_POLL_INTERVAL_MS: u64 = 60_000;

#[derive(Debug)]
struct Progress {
    is_due: bool,
    is_stopped: bool,
}

/// Wakes the sync loop at start, after each interval and on lifecycle signals.
pub struct Schedule {
    interval: Duration,
    progress: Mutex<Progress>,
    changed: Condvar,
}

impl Schedule {
    /// Creates a schedule whose first sync is due at once. A zero interval
    /// turns scheduling off, so that only explicit requests sync.
    pub(crate) const fn new(poll_interval_ms: u64) -> Self {
        Self {
            interval: Duration::from_millis(poll_interval_ms),
            progress: Mutex::new(Progress {
                is_due: true,
                is_stopped: poll_interval_ms == 0,
            }),
            changed: Condvar::new(),
        }
    }

    /// Makes a sync due when a signal means that the server may have changed
    /// unnoticed. Returns whether the schedule will act on it.
    pub(crate) fn signal(&self, signal: SignalKind) -> bool {
        match signal {
            SignalKind::Start | SignalKind::Foreground | SignalKind::Wake | SignalKind::Network => {
                let mut progress = self.lock();
                progress.is_due = true;
                let is_active = !progress.is_stopped;
                drop(progress);
                self.changed.notify_all();
                is_active
            }
            SignalKind::BeforeClose | SignalKind::BeforeUpdate => false,
        }
    }

    /// Ends the schedule, for shutdown or because the workspace was removed.
    pub(crate) fn stop(&self) {
        self.lock().is_stopped = true;
        self.changed.notify_all();
    }

    /// Waits until a sync is due. Returns `false` once the schedule ends.
    pub(crate) fn wait_until_due(&self) -> bool {
        let (mut progress, _) = self
            .changed
            .wait_timeout_while(self.lock(), self.interval, |progress| {
                !progress.is_due && !progress.is_stopped
            })
            .unwrap_or_else(PoisonError::into_inner);
        progress.is_due = false;
        !progress.is_stopped
    }

    fn lock(&self) -> MutexGuard<'_, Progress> {
        self.progress.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

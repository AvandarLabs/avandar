//! Decides when the host compares its stores with the server.

use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

/// Time between comparisons while the app is in use.
pub const ACTIVE_POLL_INTERVAL_MS: u64 = 60_000;

/// Why a sync is due. A later reason includes the earlier ones.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum DueSync {
    /// Something changed or a time has come. A failed edit keeps waiting.
    Planned,
    /// The server may be reachable again, so a failed edit is sent without
    /// waiting any longer, unless the server asked for that wait.
    Signalled,
}

#[derive(Debug)]
struct Progress {
    /// The sync to start at once. A request during a sync stays here until that
    /// sync is over.
    due: Option<DueSync>,
    is_stopped: bool,
    /// When a failed edit may be sent again, if that ends the wait early.
    send_at: Option<Instant>,
    /// When the last wait ended.
    woken_at: Option<Instant>,
}

/// Wakes the sync loop at start, after each interval, when a failed edit may be
/// sent again, and on request.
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
                due: Some(DueSync::Planned),
                is_stopped: poll_interval_ms == 0,
                send_at: None,
                woken_at: None,
            }),
            changed: Condvar::new(),
        }
    }

    /// Makes a sync due at once. Returns whether the schedule will act on it.
    pub(crate) fn request_sync(&self, due: DueSync) -> bool {
        let mut progress = self.lock();
        progress.due = progress.due.max(Some(due));
        let is_active = !progress.is_stopped;
        drop(progress);
        self.changed.notify_all();
        is_active
    }

    /// Makes a sync due at the first of `send_times`, in place of those of an
    /// earlier call.
    ///
    /// Each time ends at most one wait. A store reports its time until it next
    /// tries to send, so one that was over when the last wait ended is ignored.
    pub(crate) fn plan_sends(&self, send_times: &[Instant]) {
        let mut progress = self.lock();
        let woken_at = progress.woken_at;
        progress.send_at = send_times
            .iter()
            .copied()
            .filter(|send_at| woken_at.is_none_or(|woken_at| *send_at > woken_at))
            .min();
        drop(progress);
        self.changed.notify_all();
    }

    /// Ends the schedule, for shutdown or because the workspace was removed.
    pub(crate) fn stop(&self) {
        self.lock().is_stopped = true;
        self.changed.notify_all();
    }

    /// Waits until a sync is due. Returns `None` once the schedule ends.
    pub(crate) fn wait_until_due(&self) -> Option<DueSync> {
        let started_at = Instant::now();
        let mut progress = self.lock();
        loop {
            let now = Instant::now();
            let interval_left = self.interval.saturating_sub(now - started_at);
            let wait = progress.send_at.map_or(interval_left, |send_at| {
                interval_left.min(send_at.saturating_duration_since(now))
            });
            if progress.is_stopped {
                return None;
            }
            if progress.due.is_some() || wait.is_zero() {
                progress.send_at = progress.send_at.filter(|send_at| *send_at > now);
                progress.woken_at = Some(now);
                return Some(progress.due.take().unwrap_or(DueSync::Planned));
            }
            (progress, _) = self
                .changed
                .wait_timeout(progress, wait)
                .unwrap_or_else(PoisonError::into_inner);
        }
    }

    fn lock(&self) -> MutexGuard<'_, Progress> {
        self.progress.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const INTERVAL_MS: u64 = 400;

    /// Returns how long the schedule waits for the next sync.
    fn wait(schedule: &Schedule) -> Duration {
        let started_at = Instant::now();
        assert_eq!(schedule.wait_until_due(), Some(DueSync::Planned));
        started_at.elapsed()
    }

    /// A schedule whose sync at start is over.
    fn started_schedule() -> Schedule {
        let schedule = Schedule::new(INTERVAL_MS);
        assert!(wait(&schedule) < schedule.interval);
        schedule
    }

    #[test]
    fn the_first_send_time_ends_a_wait_before_the_interval_does() {
        let schedule = started_schedule();
        let now = Instant::now();
        let [first, second] = [50, 3_600_000].map(|ms| now + Duration::from_millis(ms));
        schedule.plan_sends(&[second, first]);
        assert!(wait(&schedule) < schedule.interval);
        assert!(Instant::now() >= first);

        schedule.plan_sends(&[second]);
        assert!(wait(&schedule) >= schedule.interval);
    }

    #[test]
    fn a_send_time_that_is_over_wakes_the_loop_only_once() {
        let schedule = started_schedule();
        let send_at = Instant::now();
        schedule.plan_sends(&[send_at]);
        assert!(wait(&schedule) < schedule.interval);

        // The store still reports the time if it has not tried to send.
        schedule.plan_sends(&[send_at]);
        assert!(wait(&schedule) >= schedule.interval);
    }

    #[test]
    fn a_signal_is_kept_for_exactly_one_sync_whatever_else_makes_that_due() {
        let schedule = started_schedule();
        for due in [DueSync::Planned, DueSync::Signalled, DueSync::Planned] {
            assert!(schedule.request_sync(due));
        }
        assert_eq!(schedule.wait_until_due(), Some(DueSync::Signalled));
        assert!(wait(&schedule) >= schedule.interval);
    }
}

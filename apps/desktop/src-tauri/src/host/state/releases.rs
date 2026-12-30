//! Release of native part guards outside the host lock.

use std::collections::BTreeMap;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Instant;

use super::super::protocol::Part;

/// Counts the retired guards of each part that are not yet fully released.
///
/// The host lock may be held while taking this lock, never the reverse.
#[derive(Default)]
pub(in crate::host) struct GuardReleases {
    unfinished: Mutex<BTreeMap<Part, usize>>,
    finished: Condvar,
}

impl GuardReleases {
    /// Registers `guard` as unfinished until the returned release is dropped.
    pub(super) fn begin(self: &Arc<Self>, part: Part, guard: Box<dyn Send>) -> GuardRelease {
        *self.unfinished().entry(part).or_default() += 1;
        GuardRelease {
            guard,
            ticket: ReleaseTicket {
                part,
                releases: Arc::clone(self),
            },
        }
    }

    /// Blocks until every retired guard of `part` is released.
    pub(in crate::host) fn wait_for_part(&self, part: Part) {
        drop(
            self.finished
                .wait_while(self.unfinished(), |unfinished| {
                    unfinished.contains_key(&part)
                })
                .unwrap_or_else(PoisonError::into_inner),
        );
    }

    /// Blocks until every retired guard is released or `deadline` passes.
    /// Returns whether all of them were released.
    #[must_use]
    pub(in crate::host) fn wait_until(&self, deadline: Instant) -> bool {
        let remaining = deadline.saturating_duration_since(Instant::now());
        let (unfinished, _) = self
            .finished
            .wait_timeout_while(self.unfinished(), remaining, |unfinished| {
                !unfinished.is_empty()
            })
            .unwrap_or_else(PoisonError::into_inner);
        unfinished.is_empty()
    }

    fn unfinished(&self) -> MutexGuard<'_, BTreeMap<Part, usize>> {
        self.unfinished
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

/// One retired guard. Dropping this value releases the guard and may block, so
/// drop it only without the host lock.
///
/// Fields drop in declaration order. The ticket therefore reports after the
/// guard is gone, also when the guard panics.
pub(in crate::host) struct GuardRelease {
    guard: Box<dyn Send>,
    ticket: ReleaseTicket,
}

impl GuardRelease {
    /// Releases the guard and contains its panic. `on_panic` runs before
    /// anyone who waits for this release continues.
    pub(in crate::host) fn finish(self, on_panic: impl FnOnce()) {
        let Self { guard, ticket } = self;
        if catch_unwind(AssertUnwindSafe(|| drop(guard))).is_err() {
            on_panic();
        }
        drop(ticket);
    }
}

struct ReleaseTicket {
    part: Part,
    releases: Arc<GuardReleases>,
}

impl Drop for ReleaseTicket {
    fn drop(&mut self) {
        let mut unfinished = self.releases.unfinished();
        if let Some(count) = unfinished.get_mut(&self.part) {
            *count -= 1;
            if *count == 0 {
                unfinished.remove(&self.part);
            }
        }
        drop(unfinished);
        self.releases.finished.notify_all();
    }
}

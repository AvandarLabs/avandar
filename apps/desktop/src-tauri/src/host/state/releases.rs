//! Release of native part guards outside the host lock, and the wait of a
//! part's next attempt for its running attempt and retired guards.

use std::collections::BTreeMap;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Instant;

use super::super::protocol::Part;

/// What can still own a part's native resource outside the host state.
#[derive(Clone, Copy, Eq, Ord, PartialEq, PartialOrd)]
enum Owner {
    /// An admitted attempt whose launcher or settlement is still running.
    Attempt,
    /// A retired guard whose release has not finished.
    RetiredGuard,
}

type Unfinished = BTreeMap<(Part, Owner), usize>;

/// Counts the running attempts and unreleased retired guards of each part.
/// Either can still own what the part's next attempt opens, so that attempt
/// waits for both.
///
/// The host lock may be held while taking this lock, never the reverse.
#[derive(Default)]
pub(in crate::host) struct GuardReleases {
    unfinished: Mutex<Unfinished>,
    finished: Condvar,
}

impl GuardReleases {
    /// Registers `guard` as unfinished until the returned release is dropped.
    pub(super) fn begin(self: &Arc<Self>, part: Part, guard: Box<dyn Send>) -> GuardRelease {
        GuardRelease {
            guard,
            ticket: self.register(part, Owner::RetiredGuard),
        }
    }

    /// Registers an admitted attempt as unfinished until the ticket is dropped.
    pub(super) fn begin_attempt(self: &Arc<Self>, part: Part) -> OwnerTicket {
        self.register(part, Owner::Attempt)
    }

    fn register(self: &Arc<Self>, part: Part, owner: Owner) -> OwnerTicket {
        let key = (part, owner);
        *self.unfinished().entry(key).or_default() += 1;
        OwnerTicket {
            key,
            releases: Arc::clone(self),
        }
    }

    /// Blocks until the running attempt of `part` has finished and every
    /// retired guard of `part` is released.
    pub(in crate::host) fn wait_for_part(&self, part: Part) {
        drop(
            self.finished
                .wait_while(self.unfinished(), |unfinished| {
                    unfinished.keys().any(|(owned, _)| *owned == part)
                })
                .unwrap_or_else(PoisonError::into_inner),
        );
    }

    /// Blocks until every retired guard is released or `deadline` passes.
    /// Returns whether all of them were released. Running attempts do not
    /// count.
    #[must_use]
    pub(in crate::host) fn wait_until(&self, deadline: Instant) -> bool {
        let remaining = deadline.saturating_duration_since(Instant::now());
        let has_retired_guard = |unfinished: &mut Unfinished| {
            unfinished
                .keys()
                .any(|(_, owner)| *owner == Owner::RetiredGuard)
        };
        let (mut unfinished, _) = self
            .finished
            .wait_timeout_while(self.unfinished(), remaining, has_retired_guard)
            .unwrap_or_else(PoisonError::into_inner);
        !has_retired_guard(&mut unfinished)
    }

    fn unfinished(&self) -> MutexGuard<'_, Unfinished> {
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
    ticket: OwnerTicket,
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

/// Keeps one owner registered as unfinished until it is dropped.
pub(in crate::host) struct OwnerTicket {
    key: (Part, Owner),
    releases: Arc<GuardReleases>,
}

impl Drop for OwnerTicket {
    fn drop(&mut self) {
        let mut unfinished = self.releases.unfinished();
        if let Some(count) = unfinished.get_mut(&self.key) {
            *count -= 1;
            if *count == 0 {
                unfinished.remove(&self.key);
            }
        }
        drop(unfinished);
        self.releases.finished.notify_all();
    }
}

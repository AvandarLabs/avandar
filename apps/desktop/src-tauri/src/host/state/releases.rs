//! Release of native part guards outside the host lock, and the wait of a
//! part's next attempt, or of a quit, for what still runs.

use std::collections::BTreeMap;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Instant;

use super::super::protocol::Part;

/// What still runs for a part outside the host state.
#[derive(Clone, Copy, Eq, Ord, PartialEq, PartialOrd)]
enum Owner {
    /// An admitted attempt whose launcher or settlement is still running.
    Attempt,
    /// A retired guard whose release has not finished.
    RetiredGuard,
    /// Work that would be lost if the app quit before its end. Nothing that an
    /// attempt needs depends on it.
    QuitDelay,
}

impl Owner {
    /// A running attempt has nothing to lose, so a quit does not wait for it.
    const fn delays_quit(self) -> bool {
        match self {
            Self::Attempt => false,
            Self::RetiredGuard | Self::QuitDelay => true,
        }
    }

    /// Whether the part's next attempt needs what this owner holds. A quit delay
    /// can last as long as a server takes to answer, and must not hold up a
    /// retry.
    const fn delays_attempt(self) -> bool {
        match self {
            Self::Attempt | Self::RetiredGuard => true,
            Self::QuitDelay => false,
        }
    }
}

type Unfinished = BTreeMap<(Part, Owner), usize>;

/// What a quit no longer waits for, because its deadline has passed.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(in crate::host) enum Overdue {
    /// A retired guard, and maybe quit delays too.
    Guard,
    /// Quit delays only, such as a server that answers slowly.
    QuitDelay,
}

/// Counts the running attempts, unreleased retired guards and quit delays of
/// each part. The part's next attempt waits for the first two, because it needs
/// what they own. A quit waits for the last two.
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

    /// Registers work that only a quit waits for, until the ticket is dropped.
    pub(in crate::host) fn begin_quit_delay(self: &Arc<Self>, part: Part) -> OwnerTicket {
        self.register(part, Owner::QuitDelay)
    }

    fn register(self: &Arc<Self>, part: Part, owner: Owner) -> OwnerTicket {
        let key = (part, owner);
        *self.unfinished().entry(key).or_default() += 1;
        OwnerTicket {
            key,
            releases: Arc::clone(self),
        }
    }

    /// Blocks until the running attempt of `part` has finished, and every
    /// retired guard of `part` is released. Quit delays do not count.
    pub(in crate::host) fn wait_for_part(&self, part: Part) {
        drop(
            self.finished
                .wait_while(self.unfinished(), |unfinished| {
                    unfinished
                        .keys()
                        .any(|(owned, owner)| *owned == part && owner.delays_attempt())
                })
                .unwrap_or_else(PoisonError::into_inner),
        );
    }

    /// Blocks until every retired guard is released and every quit delay has
    /// ended, or `deadline` passes. Running attempts do not count.
    ///
    /// # Errors
    /// Returns what is left at the deadline.
    pub(in crate::host) fn wait_until(&self, deadline: Instant) -> Result<(), Overdue> {
        let remaining = deadline.saturating_duration_since(Instant::now());
        let (unfinished, _) = self
            .finished
            .wait_timeout_while(self.unfinished(), remaining, |unfinished| {
                unfinished.keys().any(|(_, owner)| owner.delays_quit())
            })
            .unwrap_or_else(PoisonError::into_inner);
        let is_left = |owner| unfinished.keys().any(|(_, left)| *left == owner);
        if is_left(Owner::RetiredGuard) {
            Err(Overdue::Guard)
        } else if is_left(Owner::QuitDelay) {
            Err(Overdue::QuitDelay)
        } else {
            Ok(())
        }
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

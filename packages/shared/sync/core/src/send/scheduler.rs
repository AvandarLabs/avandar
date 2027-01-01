//! When a line of edits may send again after a failure.

use std::collections::{BTreeMap, BTreeSet};
use std::time::{Duration, Instant};

use uuid::Uuid;

use crate::ports::{DeliveryError, PauseReason};
use crate::store::SyncError;

/// Longest wait after failures, unless the server asks for a longer one.
const MAX_RETRY_SECS: u64 = 300;

/// Wait before asking again whether the server accepts this version.
const UPDATE_RETRY: Duration = Duration::from_mins(5);

/// Failures in a row after which an edit counts as a problem.
const MIN_REPEATED_FAILURES: u32 = 5;

/// Progress of one line of edits between two sends. Only memory holds it, so
/// a restart tries again at once. Each `Core` holds one, which claiming and
/// settling an edit update.
#[derive(Debug, Default)]
pub struct SendLine {
    /// The attempt that still waits for its settlement.
    attempt: Option<Uuid>,
    /// Failures in a row of the edit that failed last.
    failures: u32,
    failed_seq: Option<i64>,
    wait_until: Option<Instant>,
    /// The part of the wait that the server asked for.
    server_wait_until: Option<Instant>,
    /// Whether the server said that it does not accept this version.
    needs_update: bool,
    /// Whether the disk had no room for the last progress of a send, and no edit
    /// was recorded since.
    is_disk_full: bool,
}

impl SendLine {
    /// Returns whether an edit may be sent now, and forgets a wait that is over.
    pub fn finish_wait(&mut self, now: Instant) -> bool {
        let is_waiting = self.wait_until.is_some_and(|until| now < until);
        if self.attempt.is_some() || is_waiting {
            return false;
        }
        self.wait_until = None;
        self.server_wait_until = None;
        true
    }

    /// Opens an attempt, which the store has already recorded.
    pub fn start_attempt(&mut self) -> Uuid {
        self.note_free_space();
        *self.attempt.insert(Uuid::new_v4())
    }

    /// Closes an attempt. Returns `false` and changes nothing if another one,
    /// or none, is open.
    pub fn end_attempt(&mut self, id: Uuid) -> bool {
        self.attempt.take_if(|open| *open == id).is_some()
    }

    /// Starts afresh after the server accepted or refused an edit.
    pub fn reset(&mut self) {
        *self = Self::default();
    }

    /// Starts afresh if the edit that failed last was taken out of the line, or if
    /// no edit is left to send. The time that the server asked for remains, because
    /// it applies to any edit. So does the pause for an outdated app with its wait,
    /// while there is an edit to send.
    pub fn forget(&mut self, removed_seqs: &BTreeSet<i64>, has_unsettled: bool) {
        let is_failure_over = self
            .failed_seq
            .is_some_and(|seq| removed_seqs.contains(&seq));
        if !is_failure_over && has_unsettled {
            return;
        }
        let needs_update = self.needs_update && has_unsettled;
        *self = Self {
            attempt: self.attempt,
            wait_until: if needs_update {
                self.wait_until
            } else {
                self.server_wait_until
            },
            server_wait_until: self.server_wait_until,
            needs_update,
            ..Self::default()
        };
    }

    /// Keeps the failures with the edit that failed last, if that has a new place.
    /// The places are given by the old ones.
    pub fn follow_moves(&mut self, new_seqs: &BTreeMap<i64, i64>) {
        let new_seq = self.failed_seq.and_then(|seq| new_seqs.get(&seq));
        self.failed_seq = new_seq.copied().or(self.failed_seq);
    }

    /// Plans the next attempt after `error` kept an edit from being settled. No
    /// error ends the pause for an outdated app: a proxy can answer instead of the
    /// server, and the server can fail before it checks the version.
    pub fn postpone(&mut self, seq: i64, error: &SyncError, now: Instant) {
        let retry_after = match error {
            // Nothing answered, so there is no server to spare. The next save,
            // signal or interval of the host tries again.
            SyncError::Delivery(DeliveryError::NeverSent {
                is_answered: false, ..
            }) => return,
            SyncError::Delivery(
                DeliveryError::NeverSent { retry_after, .. }
                | DeliveryError::Unknown { retry_after, .. },
            ) => *retry_after,
            _ => None,
        };
        if self.failed_seq.replace(seq) != Some(seq) {
            self.failures = 0;
        }
        if matches!(error, SyncError::UpdateRequired) {
            self.needs_update = true;
            self.wait_until = Some(now + UPDATE_RETRY);
            return;
        }
        self.failures = self.failures.saturating_add(1);
        let (_, random) = Uuid::new_v4().as_u64_pair();
        self.server_wait_until = retry_after.and_then(|wait| now.checked_add(wait));
        self.wait_until =
            Some(now + retry_delay(self.failures, random)).max(self.server_wait_until);
    }

    /// Ends the pause for an outdated app, after the server accepted or refused an
    /// edit of this version.
    pub const fn note_accepted_version(&mut self) {
        self.needs_update = false;
    }

    /// Ends the pause for a full disk, after the store recorded something again.
    pub const fn note_free_space(&mut self) {
        self.is_disk_full = false;
    }

    /// Pauses the line if `error` means that the disk is full.
    pub const fn note_full_disk(&mut self, error: &SyncError) {
        if matches!(error, SyncError::StorageFull(_)) {
            self.is_disk_full = true;
        }
    }

    /// Ends the wait, except for the part that the server asked for.
    pub const fn skip_wait(&mut self) {
        self.wait_until = self.server_wait_until;
    }

    /// Returns when the wait after a failure ends.
    pub const fn wait_until(&self) -> Option<Instant> {
        self.wait_until
    }

    /// Returns why nothing is sent. A full disk comes first, because without space
    /// the line cannot even ask whether the server accepts this version.
    pub const fn pause(&self) -> Option<PauseReason> {
        if self.is_disk_full {
            Some(PauseReason::NoSpace)
        } else if self.needs_update {
            Some(PauseReason::UpdateRequired)
        } else {
            None
        }
    }

    /// Returns whether sending this edit keeps failing.
    pub fn has_repeated_failures(&self, seq: i64) -> bool {
        self.failures >= MIN_REPEATED_FAILURES && self.failed_seq == Some(seq)
    }
}

/// Returns a random wait between half and all of a limit that doubles with
/// each failure, from one second up to five minutes.
fn retry_delay(failures: u32, random: u64) -> Duration {
    let limit_secs = 2_u64.saturating_pow(failures).min(MAX_RETRY_SECS);
    let half_ms = limit_secs * 1000 / 2;
    let delay_ms = half_ms + random % (half_ms + 1);
    Duration::from_millis(delay_ms).max(Duration::from_secs(1))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_wait_lies_between_half_and_all_of_a_limit_that_doubles_up_to_five_minutes() {
        for (failures, limit_secs) in [(1, 2), (2, 4), (5, 32), (8, 256), (9, 300), (u32::MAX, 300)]
        {
            let limit = Duration::from_secs(limit_secs);
            // The remainder of a division by one more than half is smallest
            // for zero and largest for that half.
            let half_ms = limit_secs * 500;
            assert_eq!(retry_delay(failures, 0), limit / 2, "{failures} failures");
            assert_eq!(retry_delay(failures, half_ms), limit, "{failures} failures");
            let random = retry_delay(failures, 0x9E37_79B9_7F4A_7C15);
            assert!(
                limit / 2 <= random && random <= limit,
                "{failures} failures: {random:?}"
            );
        }
    }

    #[test]
    fn a_wait_is_never_shorter_than_a_second() {
        for random in [0, 1, 499, u64::MAX] {
            assert_eq!(retry_delay(0, random), Duration::from_secs(1));
        }
    }
}

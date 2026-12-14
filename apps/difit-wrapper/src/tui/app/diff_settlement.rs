//! Tracks signatures long enough for viewed dismissal, including a revert to
//! the diff currently served by difit.

use std::time::Instant;

use super::CODE_CHANGE_SETTLE;

/// Observed and processed signatures are independent of the served diff.
#[derive(Default)]
pub struct DiffSettlement {
    observed: Option<(String, Instant)>,
    dismissed: bool,
    retry_after: Option<Instant>,
}

impl DiffSettlement {
    /// Record a signature and report when it has held steady.
    pub(super) fn observe(&mut self, signature: &str, now: Instant) -> bool {
        if let Some((previous, since)) = &self.observed
            && previous == signature
        {
            return now.saturating_duration_since(*since) >= CODE_CHANGE_SETTLE;
        }
        self.observed = Some((signature.to_owned(), now));
        self.dismissed = false;
        self.retry_after = None;
        false
    }

    /// A settled signature still needs processing, subject to retry pacing.
    pub(super) fn needs_dismissal(&self, now: Instant) -> bool {
        !self.dismissed && self.retry_after.is_none_or(|retry| now >= retry)
    }

    /// Only a successful refresh completes the signature.
    pub(super) fn record_dismissal(&mut self, now: Instant, succeeded: bool) {
        if succeeded {
            self.dismissed = true;
            self.retry_after = None;
        } else {
            self.retry_after = Some(now + CODE_CHANGE_SETTLE);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_served_signature_can_settle_again_after_a_different_signature() {
        let mut settlement = DiffSettlement::default();
        let now = Instant::now();
        let end = now + CODE_CHANGE_SETTLE;
        assert!(!settlement.observe("A", now));
        assert!(settlement.observe("A", end));
        settlement.record_dismissal(end, true);
        assert!(!settlement.observe("B", end));
        assert!(settlement.observe("B", end + CODE_CHANGE_SETTLE));
        settlement.record_dismissal(end + CODE_CHANGE_SETTLE, true);
        assert!(!settlement.observe("A", end + CODE_CHANGE_SETTLE));
        let reverted = end + CODE_CHANGE_SETTLE * 2;
        assert!(settlement.observe("A", reverted));
        assert!(settlement.needs_dismissal(reverted));
    }

    #[test]
    fn failed_dismissal_leaves_a_settled_signature_eligible_to_retry() {
        let mut settlement = DiffSettlement::default();
        let now = Instant::now();
        assert!(!settlement.observe("B", now));
        let settled = now + CODE_CHANGE_SETTLE;
        assert!(settlement.observe("B", settled));
        settlement.record_dismissal(settled, false);
        assert!(!settlement.needs_dismissal(settled));
        let retry = settled + CODE_CHANGE_SETTLE;
        assert!(settlement.needs_dismissal(retry));
        settlement.record_dismissal(retry, true);
        assert!(!settlement.needs_dismissal(retry + CODE_CHANGE_SETTLE));
    }
}

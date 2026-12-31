//! Growing pauses between attempts at work that can fail for a while.

use std::time::Duration;

/// Doubles each pause up to a limit, until an attempt succeeds.
#[derive(Clone, Copy, Debug)]
pub struct Backoff {
    first: Duration,
    limit: Duration,
    next: Duration,
}

impl Backoff {
    pub const fn new(first: Duration, limit: Duration) -> Self {
        Self {
            first,
            limit,
            next: first,
        }
    }

    /// Starts again with the shortest pause.
    pub const fn reset(&mut self) {
        self.next = self.first;
    }

    /// Returns how long to wait before the next attempt.
    pub fn next_delay(&mut self) -> Duration {
        let delay = self.next.min(self.limit);
        self.next = delay.saturating_mul(2);
        delay
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pauses_double_up_to_the_limit_until_a_reset() {
        let mut backoff = Backoff::new(Duration::from_secs(2), Duration::from_secs(5));
        let mut pauses = || std::array::from_fn::<_, 4, _>(|_| backoff.next_delay().as_secs());
        assert_eq!(pauses(), [2, 4, 5, 5]);
        backoff.reset();
        assert_eq!(backoff.next_delay().as_secs(), 2);
    }
}

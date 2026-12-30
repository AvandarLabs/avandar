//! Buffered change notifications served to the browser adapter.

use std::collections::VecDeque;

use sync_core::ChangeEvent;

const MAX_RETAINED_CHANGE_EVENTS: usize = 256;

pub(crate) struct ChangeFeed {
    pub(crate) change_seq: u64,
    evicted_through_seq: u64,
    events: VecDeque<ChangeEvent>,
}

impl ChangeFeed {
    pub(crate) const fn new(initial_seq: u64) -> Self {
        Self {
            change_seq: initial_seq,
            evicted_through_seq: initial_seq,
            events: VecDeque::new(),
        }
    }

    pub(crate) fn push(&mut self, event: ChangeEvent) {
        if self.events.len() >= MAX_RETAINED_CHANGE_EVENTS {
            if let Some(evicted) = self.events.pop_front() {
                self.evicted_through_seq = self.evicted_through_seq.max(evicted.seq);
            }
        }
        self.change_seq = self.change_seq.max(event.seq);
        self.events.push_back(event);
    }

    pub(crate) fn has_events_since(&self, since: u64) -> bool {
        self.has_gap_since(since) || self.events.iter().any(|ev| ev.seq > since)
    }

    const fn has_gap_since(&self, since: u64) -> bool {
        since < self.evicted_through_seq && since < self.change_seq
    }

    pub(crate) fn events_since(&self, since: u64) -> Vec<ChangeEvent> {
        if self.has_gap_since(since) {
            return vec![ChangeEvent {
                seq: self.change_seq,
                tables: ["activity_events", "comments", "individuals"]
                    .map(str::to_owned)
                    .to_vec(),
            }];
        }
        self.events
            .iter()
            .filter(|ev| ev.seq > since)
            .cloned()
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn restarted_change_feed_flags_lagging_cursor_and_stays_quiet_for_current_cursor() {
        let fresh = ChangeFeed::new(0);
        assert!(!fresh.has_events_since(0));
        assert!(fresh.events_since(0).is_empty());

        let mut feed = ChangeFeed::new(5);
        let expected_reload = vec![ChangeEvent {
            seq: 5,
            tables: ["activity_events", "comments", "individuals"]
                .map(str::to_owned)
                .to_vec(),
        }];

        assert!(feed.has_events_since(4));
        assert_eq!(feed.events_since(4), expected_reload);
        assert!(feed.has_events_since(0));
        assert_eq!(feed.events_since(0), expected_reload);
        assert!(!feed.has_events_since(5));
        assert!(feed.events_since(5).is_empty());
        assert!(!feed.has_events_since(6));
        assert!(feed.events_since(6).is_empty());

        feed.push(ChangeEvent {
            seq: 6,
            tables: vec!["comments".to_owned()],
        });
        assert!(feed.has_events_since(5));
        assert_eq!(
            feed.events_since(5),
            vec![ChangeEvent {
                seq: 6,
                tables: vec!["comments".to_owned()],
            }]
        );
        assert_eq!(
            feed.events_since(4),
            vec![ChangeEvent {
                seq: 6,
                tables: ["activity_events", "comments", "individuals"]
                    .map(str::to_owned)
                    .to_vec(),
            }]
        );
    }

    #[test]
    fn stale_change_cursor_invalidates_all_synced_tables() {
        let mut feed = ChangeFeed::new(0);
        feed.push(ChangeEvent {
            seq: 1,
            tables: vec!["comments".to_owned()],
        });
        for seq in 2..=258 {
            feed.push(ChangeEvent {
                seq,
                tables: vec!["individuals".to_owned()],
            });
        }

        assert!(feed.events.len() <= 256);
        assert_eq!(
            feed.events_since(0),
            vec![ChangeEvent {
                seq: feed.change_seq,
                tables: ["activity_events", "comments", "individuals"]
                    .map(str::to_owned)
                    .to_vec(),
            }]
        );
        assert_eq!(feed.events_since(2).len(), 256);
        assert!(feed.events_since(feed.change_seq).is_empty());
    }
}

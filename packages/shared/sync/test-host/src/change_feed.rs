//! Buffered change notifications served to the browser adapter.

use std::collections::VecDeque;

use sync_core::ChangeEvent;

const MAX_RETAINED_CHANGE_EVENTS: usize = 256;

/// One ordered feed for all stores of the host.
///
/// Each store counts its own changes from zero and keeps the count on disk.
/// The feed's sequence is the sum of those counts. It grows while the host runs
/// and continues at the same number after a restart, unless a store was removed
/// in between. That store counts from zero again, so a reader can be ahead of
/// the feed. It then reloads every table, unless the feed passes its number
/// before it asks again: that gap goes unnoticed.
pub struct ChangeFeed {
    pub(crate) change_seq: u64,
    store_seqs: Vec<u64>,
    tables: Vec<String>,
    evicted_through_seq: u64,
    events: VecDeque<ChangeEvent>,
}

impl ChangeFeed {
    /// Starts a feed from the saved sequence of each store. `tables` are the
    /// tables of every store, which a reader with a gap must all reload.
    pub(crate) fn new(store_seqs: Vec<u64>, mut tables: Vec<String>) -> Self {
        tables.sort_unstable();
        let change_seq = store_seqs.iter().sum();
        Self {
            change_seq,
            store_seqs,
            tables,
            evicted_through_seq: change_seq,
            events: VecDeque::new(),
        }
    }

    /// Returns the last sequence that a store has published.
    pub(crate) fn store_seq(&self, store: usize) -> u64 {
        self.store_seqs[store]
    }

    /// Adds the changes a store committed since its last published sequence.
    pub(crate) fn publish(&mut self, store: usize, store_seq: u64, events: Vec<ChangeEvent>) {
        let other_stores = self.change_seq - self.store_seqs[store];
        for event in events {
            self.push(ChangeEvent {
                seq: other_stores + event.seq,
                tables: event.tables,
            });
        }
        self.store_seqs[store] = self.store_seqs[store].max(store_seq);
        self.change_seq = other_stores + self.store_seqs[store];
    }

    fn push(&mut self, event: ChangeEvent) {
        if self.events.len() >= MAX_RETAINED_CHANGE_EVENTS {
            if let Some(evicted) = self.events.pop_front() {
                self.evicted_through_seq = self.evicted_through_seq.max(evicted.seq);
            }
        }
        self.events.push_back(event);
    }

    pub(crate) fn has_events_since(&self, since: u64) -> bool {
        self.has_gap_since(since) || self.events.iter().any(|ev| ev.seq > since)
    }

    /// Whether the feed cannot tell what changed after `since`, because it no
    /// longer keeps those events or never reached that sequence.
    const fn has_gap_since(&self, since: u64) -> bool {
        since < self.evicted_through_seq || since > self.change_seq
    }

    pub(crate) fn events_since(&self, since: u64) -> Vec<ChangeEvent> {
        if self.has_gap_since(since) {
            return vec![ChangeEvent {
                seq: self.change_seq,
                tables: self.tables.clone(),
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

    const WORKSPACE: usize = 0;
    const ACCOUNT: usize = 1;

    fn event(seq: u64, tables: &[&str]) -> ChangeEvent {
        ChangeEvent {
            seq,
            tables: tables.iter().map(|table| (*table).to_owned()).collect(),
        }
    }

    fn feed(store_seqs: &[u64]) -> ChangeFeed {
        let tables = ["workspaces", "comments", "activity_events"];
        ChangeFeed::new(store_seqs.to_vec(), tables.map(str::to_owned).to_vec())
    }

    const ALL: [&str; 3] = ["activity_events", "comments", "workspaces"];

    #[test]
    fn restarted_change_feed_reloads_every_table_unless_the_cursor_is_current() {
        let fresh = feed(&[0, 0]);
        assert!(!fresh.has_events_since(0));
        assert!(fresh.events_since(0).is_empty());

        let mut feed = feed(&[3, 2]);
        // A reader is ahead when a store was removed and counts from zero again.
        for outdated in [0, 4, 6] {
            assert!(feed.has_events_since(outdated));
            assert_eq!(feed.events_since(outdated), [event(5, &ALL)]);
        }
        assert!(!feed.has_events_since(5));
        assert!(feed.events_since(5).is_empty());

        feed.publish(WORKSPACE, 4, vec![event(4, &["comments"])]);
        assert!(feed.has_events_since(5));
        assert_eq!(feed.events_since(5), [event(6, &["comments"])]);
        assert_eq!(feed.events_since(4), [event(6, &ALL)]);
    }

    #[test]
    fn stale_change_cursor_reloads_the_tables_of_every_store() {
        let mut feed = feed(&[0, 0]);
        for seq in 1..=258 {
            feed.publish(WORKSPACE, seq, vec![event(seq, &["comments"])]);
        }
        assert!(feed.events.len() <= 256);
        assert_eq!(feed.events_since(0), [event(258, &ALL)]);
        assert_eq!(feed.events_since(2).len(), 256);
        assert!(feed.events_since(feed.change_seq).is_empty());
    }

    #[test]
    fn changes_of_two_stores_share_one_growing_sequence() {
        let mut feed = feed(&[0, 0]);
        feed.publish(ACCOUNT, 1, vec![event(1, &["workspaces"])]);
        feed.publish(WORKSPACE, 1, vec![event(1, &["comments"])]);
        // This change touched no table, so it has a number but no event.
        feed.publish(ACCOUNT, 2, Vec::new());
        feed.publish(WORKSPACE, 2, vec![event(2, &["activity_events"])]);
        assert_eq!(
            feed.events_since(0),
            [
                event(1, &["workspaces"]),
                event(2, &["comments"]),
                event(4, &["activity_events"])
            ]
        );
        assert_eq!(feed.change_seq, 4);
    }
}

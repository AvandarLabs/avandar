//! Sequence reconciliation and bounded event queue for ordered host events.

use std::collections::VecDeque;

use super::error::HostError;
use super::protocol::{HostEvent, HostEventPayload, HostSnapshot, MAX_SAFE_WIRE_INT};

/// Decision produced when reconciling an incoming event sequence number.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Action {
    /// Event is older than or equal to the latest applied sequence; drop it.
    IgnoreDuplicate,
    /// Event is the exact next sequence; apply it immediately.
    Apply,
    /// Sequence gap detected; request a fresh [`HostSnapshot`] before applying newer state.
    Resnapshot,
}

/// Computes the sequence reconciliation action for `incoming_seq` after `last_seq`.
#[must_use]
pub const fn next_action(last_seq: u64, incoming_seq: u64) -> Action {
    if incoming_seq <= last_seq {
        Action::IgnoreDuplicate
    } else if matches!(last_seq.checked_add(1), Some(expected) if expected == incoming_seq) {
        Action::Apply
    } else {
        Action::Resnapshot
    }
}

/// Stateful event sequence tracker enforcing gap-triggered resnapshot before applying newer events.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct EventReconciler {
    last_seq: u64,
    resnapshot_target_seq: Option<u64>,
}

impl EventReconciler {
    /// Creates a reconciler anchored at `initial_seq`.
    #[must_use]
    pub const fn new(initial_seq: u64) -> Self {
        Self {
            last_seq: initial_seq,
            resnapshot_target_seq: None,
        }
    }

    /// Returns the latest applied sequence number.
    #[must_use]
    pub const fn last_seq(&self) -> u64 {
        self.last_seq
    }

    /// Returns whether a sequence gap is awaiting a fresh snapshot at or above the observed gap.
    #[must_use]
    pub const fn needs_resnapshot(&self) -> bool {
        self.resnapshot_target_seq.is_some()
    }

    /// Returns the minimum snapshot sequence required to clear an active gap, if any.
    #[must_use]
    pub const fn resnapshot_target_seq(&self) -> Option<u64> {
        self.resnapshot_target_seq
    }

    /// Applies a [`HostSnapshot`], advancing `last_seq` and clearing any gap only when
    /// `snapshot.seq` reaches or exceeds the highest observed gap sequence.
    pub const fn apply_snapshot(&mut self, snapshot: &HostSnapshot) {
        if snapshot.seq >= self.last_seq {
            self.last_seq = snapshot.seq;
            if let Some(target_seq) = self.resnapshot_target_seq
                && snapshot.seq >= target_seq
            {
                self.resnapshot_target_seq = None;
            }
        }
    }

    /// Evaluates an incoming [`HostEvent`] against the current sequence state.
    pub const fn on_event(&mut self, event: &HostEvent) -> Action {
        if let Some(target_seq) = self.resnapshot_target_seq {
            if event.seq <= self.last_seq {
                return Action::IgnoreDuplicate;
            }
            if event.seq > target_seq {
                self.resnapshot_target_seq = Some(event.seq);
            }
            return Action::Resnapshot;
        }
        match next_action(self.last_seq, event.seq) {
            Action::IgnoreDuplicate => Action::IgnoreDuplicate,
            Action::Apply => {
                self.last_seq = event.seq;
                Action::Apply
            }
            Action::Resnapshot => {
                self.resnapshot_target_seq = Some(event.seq);
                Action::Resnapshot
            }
        }
    }
}

/// Bounded queue of monotonically sequenced [`HostEvent`] items.
#[derive(Debug)]
pub struct HostEventQueue {
    capacity: usize,
    events: VecDeque<HostEvent>,
    seq: u64,
    dropped_count: u64,
}

impl HostEventQueue {
    /// Creates an empty bounded queue holding at most `capacity` unread events.
    #[must_use]
    pub fn with_capacity(capacity: usize) -> Self {
        Self::with_capacity_and_seq(capacity, 0)
    }

    pub(super) fn with_capacity_and_seq(capacity: usize, initial_seq: u64) -> Self {
        let effective_capacity = capacity.max(1);
        Self {
            capacity: effective_capacity,
            events: VecDeque::with_capacity(effective_capacity),
            seq: initial_seq,
            dropped_count: 0,
        }
    }

    /// Returns the latest emitted sequence number (`0` before any event).
    #[must_use]
    pub const fn current_seq(&self) -> u64 {
        self.seq
    }

    /// Returns the number of currently buffered events.
    #[must_use]
    pub fn len(&self) -> usize {
        self.events.len()
    }

    /// Returns `true` when no events are currently buffered.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.events.is_empty()
    }

    /// Returns the number of oldest events dropped because the queue reached capacity.
    #[must_use]
    pub const fn dropped_count(&self) -> u64 {
        self.dropped_count
    }

    /// Appends a new event with the next monotonic sequence number, dropping the oldest if full.
    ///
    /// # Errors
    ///
    /// Returns [`super::HostErrorCode::InternalError`] if incrementing the sequence would exceed
    /// [`MAX_SAFE_WIRE_INT`].
    pub fn push(&mut self, payload: HostEventPayload) -> Result<HostEvent, HostError> {
        let next_seq = self
            .seq
            .checked_add(1)
            .filter(|value| *value <= MAX_SAFE_WIRE_INT)
            .ok_or_else(HostError::internal)?;
        self.seq = next_seq;
        let event = HostEvent {
            seq: next_seq,
            payload,
        };
        if self.events.len() == self.capacity {
            let _ = self.events.pop_front();
            self.dropped_count = self.dropped_count.saturating_add(1);
        }
        self.events.push_back(event.clone());
        Ok(event)
    }

    /// Removes and returns all currently buffered events in ascending sequence order.
    pub fn drain(&mut self) -> Vec<HostEvent> {
        self.events.drain(..).collect()
    }
}

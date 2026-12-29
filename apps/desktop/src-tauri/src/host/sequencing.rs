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
    needs_resnapshot: bool,
}

impl EventReconciler {
    /// Creates a reconciler anchored at `initial_seq`.
    #[must_use]
    pub const fn new(initial_seq: u64) -> Self {
        Self {
            last_seq: initial_seq,
            needs_resnapshot: false,
        }
    }

    /// Returns the latest applied sequence number.
    #[must_use]
    pub const fn last_seq(&self) -> u64 {
        self.last_seq
    }

    /// Returns whether a sequence gap is awaiting a fresh snapshot.
    #[must_use]
    pub const fn needs_resnapshot(&self) -> bool {
        self.needs_resnapshot
    }

    /// Applies a fresh [`HostSnapshot`], advancing state and clearing any pending gap.
    pub const fn apply_snapshot(&mut self, snapshot: &HostSnapshot) {
        if snapshot.seq >= self.last_seq {
            self.last_seq = snapshot.seq;
            self.needs_resnapshot = false;
        }
    }

    /// Evaluates an incoming [`HostEvent`] against the current sequence state.
    pub const fn on_event(&mut self, event: &HostEvent) -> Action {
        if self.needs_resnapshot {
            if event.seq <= self.last_seq {
                return Action::IgnoreDuplicate;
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
                self.needs_resnapshot = true;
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
        let effective_capacity = capacity.max(1);
        Self {
            capacity: effective_capacity,
            events: VecDeque::with_capacity(effective_capacity),
            seq: 0,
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
        self.events.push_back(event);
        Ok(event)
    }

    /// Removes and returns all currently buffered events in ascending sequence order.
    pub fn drain(&mut self) -> Vec<HostEvent> {
        self.events.drain(..).collect()
    }
}

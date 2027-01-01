//! What the credential store has not confirmed yet.

use super::super::{SessionError, StoredSession};

/// What the store should hold.
#[derive(Clone)]
pub(super) enum Change {
    /// Saves a new session, of which the store has nothing yet.
    FirstSave(StoredSession),
    /// Saves a later state of a session that the store has.
    Save(StoredSession),
    Clear,
}

/// The newest change that the store has not confirmed.
#[derive(Default)]
pub(super) struct Unconfirmed {
    /// Tells a change that arrived during a store call from the one in it.
    pub number: u64,
    pub change: Option<Change>,
    /// Why the store denied the removal in `change`.
    pub denied: Option<SessionError>,
    /// Number of the newest announced sign-out.
    pub announced: u64,
    /// Number of the newest announced sign-out that asked for its removal.
    pub begun: u64,
    /// Number of the newest end of a browser sign-in. A start replaces the
    /// attempt before it, and is no end.
    pub ended_attempts: u64,
    /// Number of the newest such end that no longer matters, because the store
    /// has let go of that attempt or holds a newer one.
    pub settled_attempts: u64,
}

impl Unconfirmed {
    pub fn replace_change(&mut self, change: Change) {
        self.number += 1;
        self.change = Some(change);
        self.denied = None;
    }

    pub const fn deny_change(&mut self, number: u64, error: SessionError) {
        if self.number == number {
            self.denied = Some(error);
        }
    }

    pub fn drop_change(&mut self, number: u64) {
        if self.number == number {
            self.change = None;
        }
    }

    /// Whether a sign-out has yet to ask for its removal. It then replaces
    /// every change before it.
    pub const fn awaits_sign_out(&self) -> bool {
        self.announced > self.begun
    }

    /// Whether the entry still has to go.
    pub const fn needs_removal(&self) -> bool {
        self.awaits_sign_out() || self.has_requested_removal()
    }

    pub const fn has_requested_removal(&self) -> bool {
        matches!(self.change, Some(Change::Clear))
    }

    /// Whether somebody signed in after the last sign-out, and the store has
    /// not confirmed it.
    pub const fn has_later_sign_in(&self) -> bool {
        !self.awaits_sign_out()
            && matches!(self.change, Some(Change::FirstSave(_) | Change::Save(_)))
    }

    pub const fn has_first_save(&self) -> bool {
        matches!(self.change, Some(Change::FirstSave(_)))
    }

    /// Replaces a first save with the removal of the entry. Returns whether
    /// there was one.
    pub fn cancel_first_save(&mut self) -> bool {
        let is_unconfirmed = self.has_first_save();
        if is_unconfirmed {
            self.replace_change(Change::Clear);
        }
        is_unconfirmed
    }

    pub const fn end_attempt(&mut self) {
        self.ended_attempts += 1;
    }

    /// Whether the store can hold an attempt that has ended.
    pub const fn has_ended_attempt(&self) -> bool {
        self.ended_attempts > self.settled_attempts
    }

    /// Forgets the ends up to `number`. A later one still counts.
    pub fn settle_attempts(&mut self, number: u64) {
        self.settled_attempts = self.settled_attempts.max(number);
    }
}

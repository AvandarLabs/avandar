//! A credential store in memory.

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Mutex, MutexGuard};

use avandar_desktop::session::{SessionError, SessionStore, StoredSession};

use super::gate::{Gate, Paused, gate, pass};
use super::lock;

/// A credential store in memory. It can fail, or stop in the middle of a call.
#[derive(Default)]
pub struct FakeStore {
    failure: Mutex<Option<SessionError>>,
    gate: Mutex<Option<Gate>>,
    /// How many calls pass before `gate` stops one.
    calls_before_gate: AtomicUsize,
    pub(super) entry: Mutex<Option<StoredSession>>,
    calls: AtomicUsize,
}

impl FakeStore {
    fn access(&self) -> Result<MutexGuard<'_, Option<StoredSession>>, SessionError> {
        self.calls.fetch_add(1, Ordering::SeqCst);
        let is_gated = self
            .calls_before_gate
            .fetch_update(Ordering::SeqCst, Ordering::SeqCst, |left| {
                left.checked_sub(1)
            })
            .is_err();
        if is_gated {
            pass(&self.gate);
        }
        let failure = *lock(&self.failure);
        failure.map_or_else(|| Ok(lock(&self.entry)), Err)
    }

    pub fn fail_with(&self, failure: Option<SessionError>) {
        *lock(&self.failure) = failure;
    }

    pub fn pause_next_call(&self) -> Paused {
        self.pause_call_after(0)
    }

    /// Lets `skipped` more calls pass, and stops the one after them.
    pub fn pause_call_after(&self, skipped: usize) -> Paused {
        let (gate, paused) = gate();
        self.calls_before_gate.store(skipped, Ordering::SeqCst);
        *lock(&self.gate) = Some(gate);
        paused
    }

    /// How often the app has reached the store, and could have shown a prompt.
    pub fn calls(&self) -> usize {
        self.calls.load(Ordering::SeqCst)
    }

    pub fn entry(&self) -> Option<StoredSession> {
        lock(&self.entry).clone()
    }
}

impl SessionStore for FakeStore {
    fn load(&self) -> Result<Option<StoredSession>, SessionError> {
        Ok(self.access()?.clone())
    }

    fn save(&self, session: &StoredSession) -> Result<(), SessionError> {
        *self.access()? = Some(session.clone());
        Ok(())
    }

    fn clear(&self) -> Result<(), SessionError> {
        *self.access()? = None;
        Ok(())
    }
}

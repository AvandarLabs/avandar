//! The store's second entry: a browser sign-in that waits for its link.
//!
//! An attempt that has ended must never count again, also when the store does
//! not let go of it. Its end is therefore known in memory at once, and recorded
//! on disk for the next start of the app.

use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

use super::super::login::LoginAttempt;
use super::super::record::Records;
use super::super::{SessionError, SessionStore};
use super::unconfirmed::Unconfirmed;
use super::{Vault, at_disk, lock};
use crate::host::HostError;

/// What a call on the attempt needs beside the store.
struct Knowledge {
    unconfirmed: Arc<Mutex<Unconfirmed>>,
    records: Arc<Mutex<Records>>,
    is_at_disk: Arc<AtomicBool>,
}

impl Vault {
    /// Reads the attempt for a start of the session part. One that has ended is
    /// removed instead, and never returned.
    pub(in crate::session) async fn load_attempt(
        &self,
    ) -> Result<Option<LoginAttempt>, SessionError> {
        let knowledge = self.knowledge();
        self.call_unprepared(move |store| {
            if !knowledge.has_ended_attempt() {
                return store.load_attempt();
            }
            // Its record stays until the store lets go of it.
            let _ = knowledge.remove_ended(store);
            Ok(None)
        })
        .await
    }

    /// Saves a new attempt in the place of any other. Returns whether it still
    /// counts, because a sign-out can end it meanwhile.
    ///
    /// # Errors
    /// Returns why the attempt is not safe in the store. The one before it can
    /// still be there.
    pub(in crate::session) async fn save_attempt(
        &self,
        attempt: LoginAttempt,
    ) -> Result<bool, SessionError> {
        let knowledge = self.knowledge();
        let number = lock(&self.unconfirmed).ended_attempts;
        self.call_unprepared(move |store| {
            store.save_attempt(&attempt)?;
            // With the record, the next start would drop the new attempt.
            knowledge
                .settle(number)
                .map_err(|_| SessionError::StoreUnavailable)
        })
        .await
    }

    /// Ends any attempt that the store holds. It never counts again from this
    /// call on. [`Self::record_attempt_end`] and [`Self::remove_attempt`]
    /// follow.
    pub(in crate::session) fn request_attempt_end(&self) {
        lock(&self.unconfirmed).end_attempt();
    }

    /// Records a requested end. Returns whether the next start will know of it.
    pub(in crate::session) async fn record_attempt_end(&self) -> bool {
        self.with_records(record_end).await.is_ok()
    }

    /// Removes an attempt that has ended from the store. A newer one stays.
    pub(in crate::session) async fn remove_attempt(&self) -> Result<(), SessionError> {
        let knowledge = self.knowledge();
        self.call_unprepared(move |store| knowledge.remove_ended(store))
            .await
    }

    fn knowledge(&self) -> Knowledge {
        Knowledge {
            unconfirmed: Arc::clone(&self.unconfirmed),
            records: Arc::clone(&self.records),
            is_at_disk: Arc::clone(&self.is_at_disk),
        }
    }
}

impl Knowledge {
    /// Whether the attempt in the store has ended, in this run or an earlier
    /// one. If the disk cannot tell, it has.
    fn has_ended_attempt(&self) -> bool {
        let is_known = lock(&self.unconfirmed).has_ended_attempt();
        if is_known {
            return true;
        }
        let is_recorded = at_disk(&self.is_at_disk, || {
            lock(&self.records).ended_attempt.exists().unwrap_or(true)
        });
        if is_recorded {
            lock(&self.unconfirmed).end_attempt();
        }
        is_recorded
    }

    fn remove_ended(&self, store: &dyn SessionStore) -> Result<(), SessionError> {
        if let Some(number) = clear_ended(store, &self.unconfirmed)? {
            // The entry is gone. A record that stays costs one more removal.
            let _ = self.settle(number);
        }
        Ok(())
    }

    fn settle(&self, number: u64) -> Result<bool, HostError> {
        at_disk(&self.is_at_disk, || {
            settle(number, &mut lock(&self.records), &self.unconfirmed)
        })
    }
}

/// Lets the store remove an attempt that has ended. Returns the number of its
/// end, or nothing when none has to go.
pub(super) fn clear_ended(
    store: &dyn SessionStore,
    unconfirmed: &Mutex<Unconfirmed>,
) -> Result<Option<u64>, SessionError> {
    let number = {
        let unconfirmed = lock(unconfirmed);
        unconfirmed
            .has_ended_attempt()
            .then_some(unconfirmed.ended_attempts)
    };
    if number.is_some() {
        store.clear_attempt()?;
    }
    Ok(number)
}

/// Writes the record of an attempt that has ended, unless the store has let go
/// of it meanwhile.
pub(super) fn record_end(
    records: &mut Records,
    unconfirmed: &Mutex<Unconfirmed>,
) -> Result<(), HostError> {
    let is_needed = lock(unconfirmed).has_ended_attempt();
    if is_needed {
        records.ended_attempt.write()?;
    }
    Ok(())
}

/// Forgets the ends up to `number`, after the store has changed the entry.
/// Returns whether that was the newest one. A later end writes its record after
/// it is known here, so that record cannot get lost.
pub(super) fn settle(
    number: u64,
    records: &mut Records,
    unconfirmed: &Mutex<Unconfirmed>,
) -> Result<bool, HostError> {
    let is_newest = lock(unconfirmed).ended_attempts == number;
    if is_newest {
        records.ended_attempt.remove()?;
    }
    lock(unconfirmed).settle_attempts(number);
    Ok(is_newest)
}

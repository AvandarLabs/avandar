//! The way of one change through the credential store, and what the records say
//! after it.

use std::sync::Mutex;

use super::super::record::Records;
use super::super::{SessionError, SessionStore};
use super::unconfirmed::{Change, Unconfirmed};
use super::{attempt, lock};

/// A change that the store has accepted.
pub(super) struct Accepted {
    number: u64,
    is_save: bool,
    /// The ends of browser sign-ins that a removal has carried out too.
    ended_attempts: Option<u64>,
}

/// Passes the unconfirmed change to the store. Returns nothing without one.
pub(super) fn finish_in_store(
    store: &dyn SessionStore,
    unconfirmed: &Mutex<Unconfirmed>,
) -> Result<Option<Accepted>, SessionError> {
    let (number, change) = {
        let unconfirmed = lock(unconfirmed);
        if let Some(error) = unconfirmed.denied {
            return Err(error);
        }
        (unconfirmed.number, unconfirmed.change.clone())
    };
    let (is_save, ended_attempts) = match change {
        None => return Ok(None),
        Some(Change::FirstSave(session) | Change::Save(session)) => {
            store.save(&session)?;
            (true, None)
        }
        Some(Change::Clear) => {
            let cleared = store
                .clear()
                .and_then(|()| attempt::clear_ended(store, unconfirmed));
            let ended_attempts = cleared.inspect_err(|error| {
                // Noted here, because nobody may wait for this call any more.
                if matches!(error, SessionError::StoreDenied { .. }) {
                    lock(unconfirmed).deny_change(number, *error);
                }
            })?;
            (false, ended_attempts)
        }
    };
    Ok(Some(Accepted {
        number,
        is_save,
        ended_attempts,
    }))
}

/// Removes the record if the accepted change is the newest one, and forgets the
/// change.
pub(super) fn settle_records(
    accepted: &Accepted,
    unconfirmed: &Mutex<Unconfirmed>,
    records: &Mutex<Records>,
) -> Result<(), SessionError> {
    let Accepted {
        number,
        is_save,
        ended_attempts,
    } = *accepted;
    // A newer sign-out writes its record after it is known here. So it either
    // stops this removal, or waits for the lock and writes the record again.
    let mut records = lock(records);
    if let Some(ended_attempts) = ended_attempts {
        // The entry is gone. A record that stays costs one more removal.
        let _ = attempt::settle(ended_attempts, &mut records, unconfirmed);
    }
    let is_newest = {
        let unconfirmed = lock(unconfirmed);
        unconfirmed.number == number && !unconfirmed.awaits_sign_out()
    };
    // With the record, the next start would end the session that was just
    // saved. After a removal it finds nothing to end.
    if is_newest && records.sign_out.remove().is_err() && is_save {
        return Err(SessionError::StoreUnavailable);
    }
    // A newer change stays, because its own call has not reached the store.
    lock(unconfirmed).drop_change(number);
    drop(records);
    Ok(())
}

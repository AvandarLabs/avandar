//! One order for all calls to the credential store, and for the records of what
//! has ended.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use tokio::task::spawn_blocking;

use self::unconfirmed::{Change, Unconfirmed};
use super::record::Records;
use super::{SessionError, SessionStore, StoredSession, with_store};
use crate::host::HostError;

mod attempt;
mod unconfirmed;

/// Longest wait for the disk while a record is read or written.
const RECORD_LIMIT: Duration = Duration::from_secs(5);

/// A sign-out that the vault knows of, on the way to its removal.
#[derive(Clone, Copy)]
pub(super) struct AnnouncedSignOut {
    number: u64,
    /// Whether the next start will find the record.
    pub is_recorded: bool,
}

/// Runs one store call at a time, and remembers a change that the store did
/// not accept. Every later call finishes that change first.
///
/// All attempts of the session part share one vault. A call that an earlier
/// attempt left behind an open password prompt therefore cannot land after a
/// newer change, and a session that could not be saved survives the retry.
///
/// A denied removal is the exception. Each attempt can show the system's prompt,
/// so only [`Self::load_for_removal`] at a start and a new change reach the
/// store again.
///
/// A removal is also recorded on disk, where it outlives the app. The record
/// goes only when the store has confirmed the newest change.
///
/// The store has a second entry for a browser sign-in that waits for its link.
/// Its calls take the same turns.
pub(super) struct Vault {
    store: Arc<dyn SessionStore>,
    /// Held by a store call until it really ended, also when nobody waits for
    /// its result any more.
    turn: Arc<tokio::sync::Mutex<()>>,
    unconfirmed: Arc<Mutex<Unconfirmed>>,
    /// Locked only off the async threads, and always before `unconfirmed`.
    records: Arc<Mutex<Records>>,
    /// Whether the call whose turn it is waits for the disk and not for the
    /// store.
    is_at_disk: Arc<AtomicBool>,
    limit: Duration,
}

impl Vault {
    /// Waits at most `limit` for one call, including the calls before it.
    pub(super) fn new(store: Arc<dyn SessionStore>, records: Records, limit: Duration) -> Self {
        Self {
            store,
            turn: Arc::default(),
            unconfirmed: Arc::default(),
            records: Arc::new(Mutex::new(records)),
            is_at_disk: Arc::default(),
            limit,
        }
    }

    /// Whether a sign-out, or the end of a rejected session, was left
    /// unfinished. A start must finish it before it does anything else.
    ///
    /// # Errors
    /// Returns a storage failure when nobody can tell.
    pub(super) async fn has_unfinished_removal(&self) -> Result<bool, SessionError> {
        self.with_records(|records, unconfirmed| {
            if lock(unconfirmed).needs_removal() {
                return Ok(true);
            }
            Ok(records.sign_out.exists()? && !lock(unconfirmed).has_later_sign_in())
        })
        .await
    }

    /// Reads the entry for a start of the session part.
    pub(super) async fn load(&self) -> Result<Option<StoredSession>, SessionError> {
        self.call(|store| store.load()).await
    }

    /// Reads the entry as it is, also when it should be gone, so that the
    /// server can hear of its session.
    pub(super) async fn load_for_removal(&self) -> Result<Option<StoredSession>, SessionError> {
        self.call_unprepared(|store| store.load()).await
    }

    /// Lets every later call save a new session first. [`Self::finish_change`]
    /// saves it now.
    pub(super) fn request_first_save(&self, session: StoredSession) {
        lock(&self.unconfirmed).replace_change(Change::FirstSave(session));
    }

    /// Requests a removal instead of a first save that the store has not
    /// confirmed, and records it. Returns whether there was one. This does not
    /// call the store, and does not wait for a save that runs.
    ///
    /// # Errors
    /// Returns a storage failure when the removal could not be recorded.
    pub(super) async fn cancel_first_save(&self) -> Result<bool, SessionError> {
        self.with_records(|records, unconfirmed| {
            if !lock(unconfirmed).has_first_save() {
                return Ok(false);
            }
            records.sign_out.write()?;
            // Confirming the save takes the record as well, so only a newer
            // change can have replaced it meanwhile.
            Ok(lock(unconfirmed).cancel_first_save())
        })
        .await
    }

    /// Saves a later state of a session that the store has.
    pub(super) async fn save(&self, session: StoredSession) -> Result<(), SessionError> {
        lock(&self.unconfirmed).replace_change(Change::Save(session));
        self.finish_change().await
    }

    /// Records a sign-out before anything else of it happens. Until
    /// [`Self::request_sign_out`] the record stays, whatever the store confirms.
    /// A sign-out also ends a browser sign-in that began before it.
    pub(super) async fn announce_sign_out(&self) -> AnnouncedSignOut {
        let number = {
            let mut unconfirmed = lock(&self.unconfirmed);
            unconfirmed.end_attempt();
            unconfirmed.announced += 1;
            unconfirmed.announced
        };
        AnnouncedSignOut {
            number,
            is_recorded: self.record_removal().await,
        }
    }

    /// Requests the removal that belongs to an announced sign-out. It also ends
    /// a browser sign-in that began after the announcement.
    pub(super) fn request_sign_out(&self, announced: AnnouncedSignOut) {
        let mut unconfirmed = lock(&self.unconfirmed);
        unconfirmed.end_attempt();
        unconfirmed.replace_change(Change::Clear);
        unconfirmed.begun = unconfirmed.begun.max(announced.number);
    }

    /// Lets every later call remove the entry first, instead of a session that
    /// was not saved yet. [`Self::finish_change`] removes it now.
    pub(super) fn request_removal(&self) {
        lock(&self.unconfirmed).replace_change(Change::Clear);
    }

    /// Whether the store has yet to confirm a requested removal. A sign-out that
    /// is only announced has not requested one.
    pub(super) fn has_requested_removal(&self) -> bool {
        lock(&self.unconfirmed).has_requested_removal()
    }

    /// Records a requested removal. Returns whether the next start will find
    /// the record.
    pub(super) async fn record_removal(&self) -> bool {
        self.with_records(|records, unconfirmed| {
            let attempt = attempt::record_end(records, unconfirmed);
            // The disk can be so slow that the removal has ended meanwhile.
            let is_needed = lock(unconfirmed).needs_removal();
            if is_needed {
                records.sign_out.write()?;
            }
            attempt.map(|()| is_needed)
        })
        .await
        .unwrap_or(false)
    }

    /// Finishes a change that the store has not accepted yet.
    pub(super) async fn finish_change(&self) -> Result<(), SessionError> {
        self.call(|_| Ok(())).await
    }

    async fn call<T: Send + 'static>(
        &self,
        call: impl FnOnce(&dyn SessionStore) -> Result<T, SessionError> + Send + 'static,
    ) -> Result<T, SessionError> {
        let unconfirmed = Arc::clone(&self.unconfirmed);
        let records = Arc::clone(&self.records);
        let is_at_disk = Arc::clone(&self.is_at_disk);
        self.call_unprepared(move |store| {
            if let Some(accepted) = finish_in_store(store, &unconfirmed)? {
                at_disk(&is_at_disk, || {
                    settle_records(&accepted, &unconfirmed, &records)
                })?;
            }
            call(store)
        })
        .await
    }

    /// Runs a store call in its turn, without finishing a change first.
    async fn call_unprepared<T: Send + 'static>(
        &self,
        call: impl FnOnce(&dyn SessionStore) -> Result<T, SessionError> + Send + 'static,
    ) -> Result<T, SessionError> {
        let answered = async {
            let turn = Arc::clone(&self.turn).lock_owned().await;
            with_store(Arc::clone(&self.store), move |store| {
                let _turn = turn;
                call(store)
            })
            .await
        };
        tokio::time::timeout(self.limit, answered)
            .await
            .unwrap_or_else(|_| {
                Err(if self.is_at_disk.load(Ordering::Relaxed) {
                    SessionError::StoreUnavailable
                } else {
                    // The system's prompt for the store's password is open.
                    SessionError::StoreLocked
                })
            })
    }

    /// Works on the records off the async threads. A disk that does not answer
    /// in time counts as failing.
    async fn with_records<T: Send + 'static>(
        &self,
        work: impl FnOnce(&mut Records, &Mutex<Unconfirmed>) -> Result<T, HostError> + Send + 'static,
    ) -> Result<T, SessionError> {
        let records = Arc::clone(&self.records);
        let unconfirmed = Arc::clone(&self.unconfirmed);
        let working = spawn_blocking(move || work(&mut lock(&records), &unconfirmed));
        match tokio::time::timeout(RECORD_LIMIT, working).await {
            Ok(Ok(Ok(answer))) => Ok(answer),
            Ok(Ok(Err(_)) | Err(_)) | Err(_) => Err(SessionError::StoreUnavailable),
        }
    }
}

#[cfg(test)]
impl Vault {
    /// Lets the disk answer nobody until the returned sender is dropped.
    pub(super) fn pause_record(&self) -> std::sync::mpsc::Sender<()> {
        let (resume, resumed) = std::sync::mpsc::channel();
        let (pausing, paused) = std::sync::mpsc::channel();
        let records = Arc::clone(&self.records);
        std::thread::spawn(move || {
            let _records = lock(&records);
            let _ = pausing.send(());
            let _ = resumed.recv();
        });
        paused.recv().expect("paused disk");
        resume
    }
}

/// A change that the store has accepted.
struct Accepted {
    number: u64,
    is_save: bool,
    /// The ends of browser sign-ins that a removal has carried out too.
    ended_attempts: Option<u64>,
}

/// Passes the unconfirmed change to the store. Returns nothing without one.
fn finish_in_store(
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
fn settle_records(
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

/// Says during `work` that the call whose turn it is waits for the disk.
fn at_disk<T>(is_at_disk: &AtomicBool, work: impl FnOnce() -> T) -> T {
    is_at_disk.store(true, Ordering::Relaxed);
    let done = work();
    is_at_disk.store(false, Ordering::Relaxed);
    done
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests;

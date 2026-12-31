//! One order for all calls to the credential store, and for the record of a
//! sign-out.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use tokio::task::spawn_blocking;

use super::record::SignOutRecord;
use super::{SessionError, SessionStore, StoredSession, with_store};
use crate::host::HostError;

/// Longest wait for the disk while the record is read or written.
const RECORD_LIMIT: Duration = Duration::from_secs(5);

/// What the store should hold.
#[derive(Clone)]
enum Change {
    /// Saves a new session, of which the store has nothing yet.
    FirstSave(StoredSession),
    /// Saves a later state of a session that the store has.
    Save(StoredSession),
    Clear,
}

/// The newest change that the store has not confirmed.
#[derive(Default)]
struct Unconfirmed {
    /// Tells a change that arrived during a store call from the one in it.
    number: u64,
    change: Option<Change>,
    /// Why the store denied the removal in `change`.
    denied: Option<SessionError>,
    /// Number of the newest announced sign-out.
    announced: u64,
    /// Number of the newest announced sign-out that asked for its removal.
    begun: u64,
}

impl Unconfirmed {
    fn replace_change(&mut self, change: Change) {
        self.number += 1;
        self.change = Some(change);
        self.denied = None;
    }

    const fn deny_change(&mut self, number: u64, error: SessionError) {
        if self.number == number {
            self.denied = Some(error);
        }
    }

    fn drop_change(&mut self, number: u64) {
        if self.number == number {
            self.change = None;
        }
    }

    /// Whether a sign-out has yet to ask for its removal. It then replaces
    /// every change before it.
    const fn awaits_sign_out(&self) -> bool {
        self.announced > self.begun
    }

    /// Whether the entry still has to go.
    const fn needs_removal(&self) -> bool {
        self.awaits_sign_out() || matches!(self.change, Some(Change::Clear))
    }

    /// Whether somebody signed in after the last sign-out, and the store has
    /// not confirmed it.
    const fn has_later_sign_in(&self) -> bool {
        !self.awaits_sign_out()
            && matches!(self.change, Some(Change::FirstSave(_) | Change::Save(_)))
    }

    const fn has_first_save(&self) -> bool {
        matches!(self.change, Some(Change::FirstSave(_)))
    }

    /// Replaces a first save with the removal of the entry. Returns whether
    /// there was one.
    fn cancel_first_save(&mut self) -> bool {
        let is_unconfirmed = self.has_first_save();
        if is_unconfirmed {
            self.replace_change(Change::Clear);
        }
        is_unconfirmed
    }
}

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
pub(super) struct Vault {
    store: Arc<dyn SessionStore>,
    /// Held by a store call until it really ended, also when nobody waits for
    /// its result any more.
    turn: Arc<tokio::sync::Mutex<()>>,
    unconfirmed: Arc<Mutex<Unconfirmed>>,
    /// Locked only off the async threads, and always before `unconfirmed`.
    record: Arc<Mutex<SignOutRecord>>,
    /// Whether the call whose turn it is has its answer from the store, and
    /// now waits for the disk.
    is_at_disk: Arc<AtomicBool>,
    limit: Duration,
}

impl Vault {
    /// Waits at most `limit` for one call, including the calls before it.
    pub(super) fn new(
        store: Arc<dyn SessionStore>,
        record: SignOutRecord,
        limit: Duration,
    ) -> Self {
        Self {
            store,
            turn: Arc::default(),
            unconfirmed: Arc::default(),
            record: Arc::new(Mutex::new(record)),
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
        self.with_record(|record, unconfirmed| {
            if lock(unconfirmed).needs_removal() {
                return Ok(true);
            }
            Ok(record.exists()? && !lock(unconfirmed).has_later_sign_in())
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
        self.with_record(|record, unconfirmed| {
            if !lock(unconfirmed).has_first_save() {
                return Ok(false);
            }
            record.write()?;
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
    pub(super) async fn announce_sign_out(&self) -> AnnouncedSignOut {
        let number = {
            let mut unconfirmed = lock(&self.unconfirmed);
            unconfirmed.announced += 1;
            unconfirmed.announced
        };
        AnnouncedSignOut {
            number,
            is_recorded: self.record_removal().await,
        }
    }

    /// Requests the removal that belongs to an announced sign-out.
    pub(super) fn request_sign_out(&self, announced: AnnouncedSignOut) {
        let mut unconfirmed = lock(&self.unconfirmed);
        unconfirmed.replace_change(Change::Clear);
        unconfirmed.begun = unconfirmed.begun.max(announced.number);
    }

    /// Lets every later call remove the entry first, instead of a session that
    /// was not saved yet. [`Self::finish_change`] removes it now.
    pub(super) fn request_removal(&self) {
        lock(&self.unconfirmed).replace_change(Change::Clear);
    }

    /// Records a requested removal. Returns whether the next start will find
    /// the record.
    pub(super) async fn record_removal(&self) -> bool {
        self.with_record(|record, unconfirmed| {
            // The disk can be so slow that the removal has ended meanwhile.
            let is_needed = lock(unconfirmed).needs_removal();
            if is_needed {
                record.write()?;
            }
            Ok(is_needed)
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
        let record = Arc::clone(&self.record);
        let is_at_disk = Arc::clone(&self.is_at_disk);
        self.call_unprepared(move |store| {
            if let Some(accepted) = finish_in_store(store, &unconfirmed)? {
                is_at_disk.store(true, Ordering::Relaxed);
                let settled = settle_record(&accepted, &unconfirmed, &record);
                is_at_disk.store(false, Ordering::Relaxed);
                settled?;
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

    /// Works on the record off the async threads. A disk that does not answer
    /// in time counts as failing.
    async fn with_record<T: Send + 'static>(
        &self,
        work: impl FnOnce(&mut SignOutRecord, &Mutex<Unconfirmed>) -> Result<T, HostError>
        + Send
        + 'static,
    ) -> Result<T, SessionError> {
        let record = Arc::clone(&self.record);
        let unconfirmed = Arc::clone(&self.unconfirmed);
        let working = spawn_blocking(move || work(&mut lock(&record), &unconfirmed));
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
        let record = Arc::clone(&self.record);
        std::thread::spawn(move || {
            let _record = lock(&record);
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
    let is_save = match change {
        None => return Ok(None),
        Some(Change::FirstSave(session) | Change::Save(session)) => {
            store.save(&session)?;
            true
        }
        Some(Change::Clear) => {
            store.clear().inspect_err(|error| {
                // Noted here, because nobody may wait for this call any more.
                if matches!(error, SessionError::StoreDenied { .. }) {
                    lock(unconfirmed).deny_change(number, *error);
                }
            })?;
            false
        }
    };
    Ok(Some(Accepted { number, is_save }))
}

/// Removes the record if the accepted change is the newest one, and forgets the
/// change.
fn settle_record(
    accepted: &Accepted,
    unconfirmed: &Mutex<Unconfirmed>,
    record: &Mutex<SignOutRecord>,
) -> Result<(), SessionError> {
    let Accepted { number, is_save } = *accepted;
    // A newer sign-out writes its record after it is known here. So it either
    // stops this removal, or waits for the lock and writes the record again.
    let mut record = lock(record);
    let is_newest = {
        let unconfirmed = lock(unconfirmed);
        unconfirmed.number == number && !unconfirmed.awaits_sign_out()
    };
    // With the record, the next start would end the session that was just
    // saved. After a removal it finds nothing to end.
    if is_newest && record.remove().is_err() && is_save {
        return Err(SessionError::StoreUnavailable);
    }
    // A newer change stays, because its own call has not reached the store.
    lock(unconfirmed).drop_change(number);
    drop(record);
    Ok(())
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests;

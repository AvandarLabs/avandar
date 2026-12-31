//! One order for all calls to the credential store.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use super::{SessionError, SessionStore, StoredSession, with_store};

/// What the store should hold.
#[derive(Clone)]
enum Change {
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
}

/// Runs one store call at a time, and remembers a change that the store did
/// not accept. Every later call finishes that change first.
///
/// All attempts of the session part share one vault. A call that an earlier
/// attempt left behind an open password prompt therefore cannot land after a
/// newer change, and a session that could not be saved survives the retry.
///
/// A denied removal is the exception. Each attempt can show the system's prompt,
/// so only [`Self::load`] at a start and a new change reach the store again.
pub(super) struct Vault {
    store: Arc<dyn SessionStore>,
    /// Held by a store call until it really ended, also when nobody waits for
    /// its result any more.
    turn: Arc<tokio::sync::Mutex<()>>,
    unconfirmed: Arc<Mutex<Unconfirmed>>,
    limit: Duration,
}

impl Vault {
    /// Waits at most `limit` for one call, including the calls before it.
    pub(super) fn new(store: Arc<dyn SessionStore>, limit: Duration) -> Self {
        Self {
            store,
            turn: Arc::default(),
            unconfirmed: Arc::default(),
            limit,
        }
    }

    /// Reads the entry for a start of the session part.
    pub(super) async fn load(&self) -> Result<Option<StoredSession>, SessionError> {
        lock(&self.unconfirmed).denied = None;
        self.call(|store| store.load()).await
    }

    pub(super) async fn save(&self, session: StoredSession) -> Result<(), SessionError> {
        lock(&self.unconfirmed).replace_change(Change::Save(session));
        self.finish_change().await
    }

    /// Lets every later call remove the entry first, instead of a session that
    /// was not saved yet. [`Self::finish_change`] removes it now.
    pub(super) fn request_removal(&self) {
        lock(&self.unconfirmed).replace_change(Change::Clear);
    }

    /// Finishes a change that the store has not accepted yet.
    pub(super) async fn finish_change(&self) -> Result<(), SessionError> {
        self.call(|_| Ok(())).await
    }

    async fn call<T: Send + 'static>(
        &self,
        call: impl FnOnce(&dyn SessionStore) -> Result<T, SessionError> + Send + 'static,
    ) -> Result<T, SessionError> {
        let answered = async {
            let turn = Arc::clone(&self.turn).lock_owned().await;
            let unconfirmed = Arc::clone(&self.unconfirmed);
            with_store(Arc::clone(&self.store), move |store| {
                let _turn = turn;
                confirm(store, &unconfirmed)?;
                call(store)
            })
            .await
        };
        // The system's prompt for the store's password is still open.
        tokio::time::timeout(self.limit, answered)
            .await
            .unwrap_or(Err(SessionError::StoreLocked))
    }
}

fn confirm(store: &dyn SessionStore, unconfirmed: &Mutex<Unconfirmed>) -> Result<(), SessionError> {
    let (number, change) = {
        let unconfirmed = lock(unconfirmed);
        if let Some(error) = unconfirmed.denied {
            return Err(error);
        }
        (unconfirmed.number, unconfirmed.change.clone())
    };
    match change {
        None => return Ok(()),
        Some(Change::Save(session)) => store.save(&session)?,
        Some(Change::Clear) => store.clear().inspect_err(|error| {
            // Noted here, because nobody may wait for this call any more.
            if matches!(error, SessionError::StoreDenied { .. }) {
                lock(unconfirmed).deny_change(number, *error);
            }
        })?,
    }
    // A newer change stays, because its own call has not reached the store.
    lock(unconfirmed).drop_change(number);
    Ok(())
}

fn lock(unconfirmed: &Mutex<Unconfirmed>) -> MutexGuard<'_, Unconfirmed> {
    unconfirmed.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use std::sync::mpsc::{Receiver, Sender, channel};

    use uuid::Uuid;

    use super::super::{Identity, Token};
    use super::*;

    /// Reports each save and stops in it until the test answers.
    struct PromptingStore {
        entry: Mutex<Option<StoredSession>>,
        saving: Sender<()>,
        answer: Mutex<Receiver<()>>,
    }

    impl SessionStore for PromptingStore {
        fn load(&self) -> Result<Option<StoredSession>, SessionError> {
            Ok(self.entry.lock().expect("entry").clone())
        }

        fn save(&self, session: &StoredSession) -> Result<(), SessionError> {
            self.saving.send(()).expect("observed save");
            self.answer
                .lock()
                .expect("answer")
                .recv_timeout(Duration::from_secs(5))
                .map_err(|_| SessionError::StoreLocked)?;
            *self.entry.lock().expect("entry") = Some(session.clone());
            Ok(())
        }

        fn clear(&self) -> Result<(), SessionError> {
            *self.entry.lock().expect("entry") = None;
            Ok(())
        }
    }

    fn session() -> StoredSession {
        StoredSession {
            refresh_token: Token::new("refresh-1"),
            identity: Identity {
                project: Uuid::from_u128(1),
                person: Uuid::from_u128(2),
                name: "Test Person".to_owned(),
                last_check: 1,
            },
        }
    }

    #[tokio::test]
    async fn a_save_that_nobody_awaits_cannot_land_after_a_later_removal() {
        let (saving, saves) = channel();
        let (answer, answered) = channel();
        let store = Arc::new(PromptingStore {
            entry: Mutex::default(),
            saving,
            answer: Mutex::new(answered),
        });
        let vault = Vault::new(store.clone(), Duration::from_millis(50));
        assert_eq!(vault.save(session()).await, Err(SessionError::StoreLocked));
        saves.try_recv().expect("the save still runs");
        vault.request_removal();
        assert_eq!(vault.finish_change().await, Err(SessionError::StoreLocked));

        answer.send(()).expect("answered prompt");
        let vault = Vault {
            limit: Duration::from_secs(5),
            ..vault
        };
        assert_eq!(vault.load().await, Ok(None));
        assert_eq!(store.load(), Ok(None));
        assert!(saves.try_recv().is_err(), "the replaced save ran again");
    }
}

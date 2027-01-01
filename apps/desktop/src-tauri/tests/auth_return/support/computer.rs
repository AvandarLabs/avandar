//! What the computer keeps while the app is closed, and its clock.

use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use avandar_desktop::session::{
    Identity, LoginAttempt, ReturnLinks, SessionError, SessionStore, StoredSession, Token,
};
use tempfile::TempDir;
use url::Url;
use uuid::Uuid;

use super::{
    App, EARLIER_PERSON, Gate, Paused, RETURN_ADDRESS, SignInServer, lock, pass, pause, until,
};

/// A credential store in memory. It can refuse every call, or stop in the middle
/// of a save.
#[derive(Default)]
pub struct FakeStore {
    failure: Mutex<Option<SessionError>>,
    /// Stops the next save of a session.
    save_gate: Mutex<Option<Gate>>,
    session: Mutex<Option<StoredSession>>,
    attempt: Mutex<Option<LoginAttempt>>,
    /// How often the app has asked for the removal of the session.
    removals: AtomicUsize,
}

impl FakeStore {
    pub fn fail_with(&self, failure: Option<SessionError>) {
        *lock(&self.failure) = failure;
    }

    pub fn pause_next_save(&self) -> Paused {
        pause(&self.save_gate)
    }

    pub fn person(&self) -> Option<Uuid> {
        let session = lock(&self.session);
        session.as_ref().map(|session| session.identity.person)
    }

    pub fn removals(&self) -> usize {
        self.removals.load(Ordering::SeqCst)
    }

    pub fn has_attempt(&self) -> bool {
        lock(&self.attempt).is_some()
    }

    /// Waits for a removal of which the app does not report the end.
    pub async fn wait_until_attempt_is_gone(&self) {
        until("the attempt is removed", || !self.has_attempt()).await;
    }

    fn check(&self) -> Result<(), SessionError> {
        lock(&self.failure).map_or(Ok(()), Err)
    }
}

impl SessionStore for FakeStore {
    fn load(&self) -> Result<Option<StoredSession>, SessionError> {
        self.check()?;
        Ok(lock(&self.session).clone())
    }

    fn save(&self, session: &StoredSession) -> Result<(), SessionError> {
        pass(&self.save_gate);
        self.check()?;
        *lock(&self.session) = Some(session.clone());
        Ok(())
    }

    fn clear(&self) -> Result<(), SessionError> {
        self.removals.fetch_add(1, Ordering::SeqCst);
        self.check()?;
        *lock(&self.session) = None;
        Ok(())
    }

    fn load_attempt(&self) -> Result<Option<LoginAttempt>, SessionError> {
        self.check()?;
        Ok(lock(&self.attempt).clone())
    }

    fn save_attempt(&self, attempt: &LoginAttempt) -> Result<(), SessionError> {
        self.check()?;
        *lock(&self.attempt) = Some(attempt.clone());
        Ok(())
    }

    fn clear_attempt(&self) -> Result<(), SessionError> {
        self.check()?;
        *lock(&self.attempt) = None;
        Ok(())
    }
}

/// What survives a restart of the app.
pub struct Computer {
    folder: TempDir,
    pub store: Arc<FakeStore>,
    pub(super) now: Arc<Mutex<SystemTime>>,
}

impl Computer {
    pub fn new() -> Self {
        Self {
            folder: TempDir::new().expect("computer"),
            store: Arc::default(),
            now: Arc::new(Mutex::new(UNIX_EPOCH + Duration::from_secs(1_800_000_000))),
        }
    }

    /// Moves only the computer's clock, as sleep does.
    pub fn pass_time(&self, time: Duration) {
        *lock(&self.now) += time;
    }

    pub fn set_clock_back(&self, time: Duration) {
        *lock(&self.now) -= time;
    }

    /// Leaves the session of [`EARLIER_PERSON`] in the store.
    pub fn keep_earlier_session(&self, server: &SignInServer) {
        let session = StoredSession {
            refresh_token: Token::new("refresh-of-the-earlier-person"),
            identity: Identity {
                project: server.settings().project(),
                person: EARLIER_PERSON,
                name: "Earlier Person".to_owned(),
                last_check: 1,
            },
        };
        self.store.save(&session).expect("earlier session");
    }

    /// Lets no store call that still runs change what the next app finds, as
    /// when the process of that call has ended.
    pub fn abandon_store_calls(&mut self) {
        let abandoned = std::mem::take(&mut self.store);
        abandoned.fail_with(Some(SessionError::StoreLocked));
        (*lock(&self.store.session)).clone_from(&lock(&abandoned.session));
    }

    pub fn profiles(&self) -> PathBuf {
        let folder = self.folder.path().canonicalize().expect("folder");
        folder.join("profiles")
    }

    /// Lets nothing be written where a running app keeps its records.
    pub fn block_records(&self) {
        std::fs::write(self.profiles(), "no folder").expect("blocked folder");
    }

    pub fn start(&self, server: &SignInServer) -> App {
        self.start_with_links(server, &[])
    }

    /// Starts the app after the system has handed over `links`.
    pub fn start_with_links(&self, server: &SignInServer, links: &[Url]) -> App {
        let received = ReturnLinks::new(Some(RETURN_ADDRESS));
        for link in links {
            received.accept_return(link).expect("a well-formed link");
        }
        App::start(self, server, received)
    }
}

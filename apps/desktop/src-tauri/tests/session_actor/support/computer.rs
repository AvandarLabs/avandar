//! One computer, on which the app can quit and start again.

use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, SystemTime};

use avandar_desktop::host::{HostError, PartState};
use avandar_desktop::profile::{Lease, Profile};
use avandar_desktop::session::{
    AuthServer, ReturnLinks, SessionError, SessionLimits, SessionResources, SessionState,
    SessionStatus, SessionStore,
};
use avandar_desktop::signals::SignalBus;
use tempfile::TempDir;

use super::{App, FakeStore, PATIENCE, PERSON, SignInServer, lock};

/// What survives a restart of the app.
pub struct Computer {
    folder: TempDir,
    pub store: Arc<FakeStore>,
    pub limits: SessionLimits,
    /// How long the app waits for one reply of the server.
    pub request_limit: Duration,
}

impl Computer {
    pub fn new() -> Self {
        Self {
            folder: TempDir::new().expect("computer"),
            store: Arc::default(),
            limits: SessionLimits {
                store_wait: PATIENCE,
                // No repeat unless a test asks for one.
                first_retry: Duration::from_secs(3600),
                longest_sign_out_pause: Duration::from_secs(3600),
            },
            request_limit: Duration::from_millis(700),
        }
    }

    /// A computer on which the person signed in earlier.
    pub fn with_session(server: &SignInServer) -> Self {
        let computer = Self::new();
        computer
            .store
            .save(&server.earlier_session())
            .expect("earlier session");
        computer
    }

    pub fn folder(&self) -> PathBuf {
        self.folder.path().canonicalize().expect("folder")
    }

    pub fn profiles(&self) -> PathBuf {
        self.folder().join("profiles")
    }

    /// Where the app remembers a sign-out that may not have ended.
    pub fn sign_out_record(&self) -> PathBuf {
        self.profiles().join(".signed-out")
    }

    /// Lets no store call that still runs change what the next app finds, as
    /// when the process of that call has ended.
    pub fn abandon_store_calls(&mut self) {
        let abandoned = std::mem::take(&mut self.store);
        abandoned.fail_with(Some(SessionError::StoreLocked));
        *lock(&self.store.entry) = abandoned.entry();
    }

    /// Opens the person's profile as another process would.
    pub fn open_profile(&self, server: &SignInServer) -> Result<Lease, HostError> {
        Profile::open(&self.profiles(), server.project(), PERSON)
    }

    pub fn start(&self, server: &SignInServer) -> App {
        let signals = Arc::new(SignalBus::default());
        let server = AuthServer::with_timeout(
            &server.settings(),
            "avandar-test://auth",
            self.request_limit,
        )
        .expect("local client");
        App::start(
            Ok(SessionResources {
                server,
                store: Arc::clone(&self.store) as Arc<dyn SessionStore>,
                profiles: Ok(self.profiles()),
                signals: Arc::clone(&signals),
                links: ReturnLinks::new(None),
                open_browser: Arc::new(|_| Ok(())),
                clock: Arc::new(SystemTime::now),
                limits: self.limits,
            }),
            signals,
        )
    }

    /// Starts the app and waits for the outcome of its first renewal.
    pub async fn start_settled(&self, server: &SignInServer) -> App {
        let app = self.start(server);
        app.wait_until_settled().await;
        app
    }
}

/// Starts the app again. It must finish the sign-out before anything else.
///
/// Another process holds the person's profile meanwhile, so the session part
/// would fail if it opened that profile.
pub async fn assert_restart_ends_signed_out(computer: &Computer, server: &SignInServer) {
    let record = computer.sign_out_record();
    let recorded_bytes = fs::metadata(&record).map(|file| file.len()).ok();
    let other = computer.open_profile(server).expect("closed profile");
    let restarted = computer.start_settled(server).await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    assert_eq!(restarted.part(), PartState::Ready);
    let shown = restarted.shown_states();
    assert!(
        shown.iter().all(|state| *state == SessionState::SignedOut),
        "the person was reported: {shown:?}"
    );
    assert_eq!(computer.store.entry(), None);
    assert_eq!(recorded_bytes, Some(0), "the record is an empty file");
    assert!(!record.exists(), "the record outlived the entry");
    restarted.quit();
    other.close();
}

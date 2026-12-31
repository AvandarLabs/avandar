//! One computer, on which the app can quit and start again.

use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use avandar_desktop::host::HostError;
use avandar_desktop::profile::{Lease, Profile};
use avandar_desktop::session::{
    AuthServer, SessionError, SessionLimits, SessionResources, SessionStore,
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
                limits: self.limits,
            }),
            signals,
        )
    }

    /// Starts the app and waits for the outcome of its first renewal.
    pub async fn start_settled(&self, server: &SignInServer) -> App {
        let app = self.start(server);
        app.settled().await;
        app
    }
}

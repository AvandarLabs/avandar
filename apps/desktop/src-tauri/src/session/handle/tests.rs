//! A sign-out whose app quits before the sign-out has ended.

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::time::Duration;

use tempfile::TempDir;
use uuid::Uuid;

use super::super::config::BuildValues;
use super::super::{
    AuthServer, NativeSettings, SessionLimits, SessionPartLauncher, SessionResources, SessionStore,
    StoredSession, Token,
};
use super::*;
use crate::host::{CloseReason, ManagedHost, PartState, TrustedOriginPolicy};
use crate::profile::Profile;
use crate::signals::SignalBus;
use crate::window::{ManagedWindowState, build_host_state};

const PERSON: Uuid = Uuid::from_u128(7);

/// Keeps one entry in memory. It can refuse to give it up, or take its time.
struct MemoryStore {
    entry: Mutex<Option<StoredSession>>,
    refuses_removal: AtomicBool,
    /// The next removal lasts until the sender is dropped.
    paused_removal: Mutex<Option<Receiver<()>>>,
}

impl MemoryStore {
    fn with_session() -> Arc<Self> {
        let identity = Identity {
            project: settings().project(),
            person: PERSON,
            name: "Test Person".to_owned(),
            last_check: 1,
        };
        Arc::new(Self {
            entry: Mutex::new(Some(StoredSession {
                refresh_token: Token::new("refresh-1"),
                identity,
            })),
            refuses_removal: AtomicBool::new(false),
            paused_removal: Mutex::default(),
        })
    }

    fn pause_removal(&self) -> Sender<()> {
        let (resume, resumed) = channel();
        *self.paused_removal.lock().expect("pause") = Some(resumed);
        resume
    }

    fn entry(&self) -> MutexGuard<'_, Option<StoredSession>> {
        self.entry.lock().expect("entry")
    }
}

impl SessionStore for MemoryStore {
    fn load(&self) -> Result<Option<StoredSession>, SessionError> {
        Ok(self.entry().clone())
    }

    fn save(&self, session: &StoredSession) -> Result<(), SessionError> {
        *self.entry() = Some(session.clone());
        Ok(())
    }

    fn clear(&self) -> Result<(), SessionError> {
        let paused = self.paused_removal.lock().expect("pause").take();
        if let Some(resumed) = paused {
            let _ = resumed.recv();
        }
        if self.refuses_removal.load(Ordering::SeqCst) {
            return Err(SessionError::StoreLocked);
        }
        *self.entry() = None;
        Ok(())
    }
}

/// Nothing listens at these addresses, so the app stays offline.
fn settings() -> NativeSettings {
    NativeSettings::from_values(&BuildValues {
        supabase_api_url: Some("http://127.0.0.1:1"),
        supabase_anon_key: Some("public-key"),
        app_url: Some("http://127.0.0.1:1"),
        oauth_client_id: Some("11111111-1111-4111-8111-111111111111"),
    })
    .expect("local settings")
}

struct App {
    host: ManagedHost,
    session: Session,
    signals: Arc<SignalBus>,
}

impl App {
    /// Starts the app and waits for the outcome of its first renewal.
    async fn start_settled(profiles: &Path, store: &Arc<MemoryStore>) -> Self {
        let signals = Arc::new(SignalBus::default());
        let launcher = Arc::new(SessionPartLauncher::new(Ok(SessionResources {
            server: AuthServer::new(&settings(), "avandar-test://auth").expect("local client"),
            store: Arc::clone(store) as Arc<dyn SessionStore>,
            profiles: Ok(profiles.to_path_buf()),
            signals: Arc::clone(&signals),
            limits: SessionLimits {
                store_wait: Duration::from_secs(5),
                // No repeat during a test.
                first_retry: Duration::from_secs(3600),
            },
        })));
        let session = launcher.session();
        let mut state = build_host_state(
            launcher,
            TrustedOriginPolicy::for_runtime(None, false, false),
        );
        let shown = session.clone();
        state.set_session_source(move || shown.state());
        let host = ManagedHost::with_event_sink(state, |_| Ok(()));
        host.follow_session(&session);
        let app = Self {
            host,
            session,
            signals,
        };
        let settling = async {
            while app.part() == PartState::Starting
                || app.session.state().state == SessionState::Refreshing
            {
                tokio::time::sleep(Duration::from_millis(5)).await;
            }
        };
        tokio::time::timeout(Duration::from_secs(5), settling)
            .await
            .expect("settled app");
        app
    }

    fn part(&self) -> PartState {
        self.host
            .with_state(|state| Ok(state.snapshot().parts.session))
            .expect("snapshot")
    }

    fn quit(&self) {
        ManagedWindowState::new(None).finish_native_close(
            &self.host,
            &self.signals,
            CloseReason::Quit,
        );
    }

    /// Quits, and lets go of `pause` a little later. Returns whether quitting
    /// has waited for that.
    fn quit_during(&self, pause: Sender<()>) -> bool {
        std::thread::scope(|scope| {
            let quitting = scope.spawn(|| self.quit());
            std::thread::sleep(Duration::from_millis(100));
            let has_waited = !quitting.is_finished();
            drop(pause);
            quitting.join().expect("quit");
            has_waited
        })
    }
}

#[tokio::test]
async fn quitting_waits_until_a_sign_out_is_recorded() {
    for is_profile_in_use in [false, true] {
        let folder = TempDir::new().expect("folder");
        let profiles = folder.path().canonicalize().expect("path").join("profiles");
        let other = Profile::open(&profiles, settings().project(), PERSON).expect("profile");
        let other = is_profile_in_use.then_some(other);
        let store = MemoryStore::with_session();
        let app = App::start_settled(&profiles, &store).await;
        let expected = if is_profile_in_use {
            PartState::Failed
        } else {
            PartState::Ready
        };
        assert_eq!(app.part(), expected);

        store.refuses_removal.store(true, Ordering::SeqCst);
        let service = app.session.shared().service.clone().expect("service");
        let disk = service.vault.pause_record();
        let signing_out = app.session.sign_out();
        tokio::pin!(signing_out);
        let first_poll = tokio::time::timeout(Duration::ZERO, &mut signing_out).await;
        assert!(first_poll.is_err(), "the disk has not answered");
        let record = profiles.join(".signed-out");
        assert!(app.quit_during(disk), "in use: {is_profile_in_use}");
        assert!(record.exists());
        assert_eq!(signing_out.await, Err(SessionError::StoreLocked));
        drop(other);

        // The next process finds the entry that the refusal left.
        let store = MemoryStore::with_session();
        let restarted = App::start_settled(&profiles, &store).await;
        assert_eq!(restarted.session.state(), SessionStatus::default());
        assert_eq!(restarted.part(), PartState::Ready);
        assert_eq!(*store.entry(), None);
        assert!(!record.exists());
        restarted.quit();
    }
}

#[tokio::test]
async fn quitting_waits_for_the_removal_of_a_sign_out_that_cannot_be_recorded() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    // With the profile in use no actor runs, so only the sign-out delays a quit.
    let _other = Profile::open(&profiles, settings().project(), PERSON).expect("profile");
    let store = MemoryStore::with_session();
    let app = App::start_settled(&profiles, &store).await;
    assert_eq!(app.part(), PartState::Failed);

    std::fs::create_dir(profiles.join(".signed-out")).expect("something that is no record");
    let removal = store.pause_removal();
    let signing_out = app.session.sign_out();
    tokio::pin!(signing_out);
    let first_poll = tokio::time::timeout(Duration::ZERO, &mut signing_out).await;
    assert!(first_poll.is_err(), "the store has not answered");
    assert!(app.quit_during(removal));
    assert_eq!(*store.entry(), None);
    assert_eq!(signing_out.await, Ok(()));
}

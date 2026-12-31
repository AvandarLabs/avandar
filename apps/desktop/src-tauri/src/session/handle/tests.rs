//! Sessions that end while the app quits, or while nobody waits for them.

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::time::{Duration, Instant};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use futures_util::FutureExt as _;
use serde_json::json;
use tempfile::TempDir;
use uuid::Uuid;
use wiremock::matchers::{any, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

use super::super::config::BuildValues;
use super::super::person::Exchange;
use super::super::{
    AuthServer, NativeSettings, SessionLimits, SessionPartLauncher, SessionResources, SessionStore,
    StoredSession, Token,
};
use super::*;
use crate::host::{CallerContext, CloseReason, ManagedHost, PartState, TrustedOriginPolicy};
use crate::profile::Profile;
use crate::signals::SignalBus;
use crate::window::{DEFAULT_CLEANUP_TIMEOUT, ManagedWindowState, build_host_state};

const PERSON: Uuid = Uuid::from_u128(7);
const SIGN_OUT_PATH: &str = "/auth/v1/logout";

/// Keeps one entry in memory. It can refuse to give it up, or take its time.
#[derive(Default)]
struct MemoryStore {
    entry: Mutex<Option<StoredSession>>,
    refuses_removal: AtomicBool,
    /// The next removal lasts until the sender is dropped.
    paused_removal: Mutex<Option<Receiver<()>>>,
    /// The next save lasts until the sender is dropped.
    paused_save: Mutex<Option<Receiver<()>>>,
}

impl MemoryStore {
    fn with_session() -> Arc<Self> {
        Self::with_session_of(&settings())
    }

    fn with_session_of(settings: &NativeSettings) -> Arc<Self> {
        let identity = Identity {
            project: settings.project(),
            person: PERSON,
            name: "Test Person".to_owned(),
            last_check: 1,
        };
        Arc::new(Self {
            entry: Mutex::new(Some(StoredSession {
                refresh_token: Token::new("refresh-1"),
                identity,
            })),
            ..Self::default()
        })
    }

    fn pause_removal(&self) -> Sender<()> {
        let (resume, resumed) = channel();
        *self.paused_removal.lock().expect("pause") = Some(resumed);
        resume
    }

    fn pause_save(&self) -> Sender<()> {
        let (resume, resumed) = channel();
        *self.paused_save.lock().expect("pause") = Some(resumed);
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
        let paused = self.paused_save.lock().expect("pause").take();
        if let Some(resumed) = paused {
            let _ = resumed.recv();
        }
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
    settings_of("http://127.0.0.1:1")
}

fn settings_of(server_address: &str) -> NativeSettings {
    NativeSettings::from_values(&BuildValues {
        supabase_api_url: Some(server_address),
        supabase_anon_key: Some("public-key"),
        app_url: Some("http://127.0.0.1:1"),
        oauth_client_id: Some("11111111-1111-4111-8111-111111111111"),
    })
    .expect("local settings")
}

/// Waits for a condition that another thread brings about.
async fn until(what: &str, mut is_met: impl FnMut() -> bool) {
    let waiting = async {
        while !is_met() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    };
    tokio::time::timeout(Duration::from_secs(5), waiting)
        .await
        .unwrap_or_else(|_| panic!("never happened: {what}"));
}

struct App {
    host: ManagedHost,
    session: Session,
    signals: Arc<SignalBus>,
}

impl App {
    /// Starts the app and waits for the outcome of its first renewal.
    async fn start_settled(profiles: &Path, store: &Arc<MemoryStore>) -> Self {
        Self::start_settled_with(&settings(), profiles, store).await
    }

    async fn start_settled_with(
        settings: &NativeSettings,
        profiles: &Path,
        store: &Arc<MemoryStore>,
    ) -> Self {
        Self::start_settled_within(Duration::from_secs(5), settings, profiles, store).await
    }

    /// Lets the app wait for one store call for at most `store_wait`.
    async fn start_settled_within(
        store_wait: Duration,
        settings: &NativeSettings,
        profiles: &Path,
        store: &Arc<MemoryStore>,
    ) -> Self {
        let signals = Arc::new(SignalBus::default());
        let launcher = Arc::new(SessionPartLauncher::new(Ok(SessionResources {
            server: AuthServer::new(settings, "avandar-test://auth").expect("local client"),
            store: Arc::clone(store) as Arc<dyn SessionStore>,
            profiles: Ok(profiles.to_path_buf()),
            signals: Arc::clone(&signals),
            limits: SessionLimits {
                store_wait,
                // No repeat during a test.
                first_retry: Duration::from_secs(3600),
                longest_sign_out_pause: Duration::from_secs(3600),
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
        app.settled().await;
        app
    }

    fn service(&self) -> Arc<Service> {
        self.session.shared().service.clone().expect("service")
    }

    fn part(&self) -> PartState {
        self.host
            .with_state(|state| Ok(state.snapshot().parts.session))
            .expect("snapshot")
    }

    /// Asks for a retry as the window does, and waits for its outcome.
    async fn retry(&self) {
        let caller = CallerContext {
            window_label: "main".into(),
            webview_label: "main".into(),
            origin_url: if cfg!(windows) {
                "https://tauri.localhost/"
            } else {
                "tauri://localhost/"
            }
            .into(),
            is_main_frame: true,
        };
        let body = tauri::ipc::InvokeBody::Json(json!({ "part": "session" }));
        self.host.retry(&caller, &body).await.expect("retry");
        self.settled().await;
    }

    async fn settled(&self) {
        until("the app settles", || {
            self.part() != PartState::Starting
                && self.session.state().state != SessionState::Refreshing
        })
        .await;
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
        let disk = app.service().vault.pause_record();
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

/// A server that fails the first request and then rejects every session.
async fn rejecting_server() -> MockServer {
    // A plain `start` would hand out a pooled server that never closes.
    let server = MockServer::builder().start().await;
    Mock::given(any())
        .respond_with(ResponseTemplate::new(503))
        .up_to_n_times(1)
        .mount(&server)
        .await;
    let rejection = json!({ "error": "invalid_grant" });
    Mock::given(any())
        .respond_with(ResponseTemplate::new(400).set_body_json(rejection))
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn a_quit_while_a_rejected_profile_closes_still_ends_signed_out() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    let server = rejecting_server().await;
    let settings = settings_of(&server.uri());
    let store = MemoryStore::with_session_of(&settings);
    let app = App::start_settled_with(&settings, &profiles, &store).await;
    assert_eq!(app.session.state().state, SessionState::OfflineKnown);

    let closing = app.service().pause_profile_release();
    tokio::select! {
        _ = app.session.refresh(RefreshReason::Work) => panic!("the profile has not closed"),
        () = until("the server rejects the session", || {
            app.session.state().state == SessionState::Rejected
        }) => {}
    }
    let started = Instant::now();
    app.quit();
    let record = profiles.join(".signed-out");
    assert!(record.exists(), "nothing remembers the rejection");
    assert!(started.elapsed() < DEFAULT_CLEANUP_TIMEOUT + Duration::from_millis(500));

    // The profile is still in use, so the part would fail if it opened that.
    drop(server);
    let restarted = App::start_settled_with(&settings, &profiles, &store).await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    assert_eq!(restarted.part(), PartState::Ready);
    assert_eq!(*store.entry(), None);
    assert!(!record.exists());
    restarted.quit();
    drop(closing);
}

/// A server that issues a session for every code.
async fn issuing_server() -> MockServer {
    // A plain `start` would hand out a pooled server that never closes.
    let server = MockServer::builder().start().await;
    let claims = URL_SAFE_NO_PAD.encode(json!({ "sub": PERSON }).to_string());
    let session = json!({
        "access_token": format!("header.{claims}.signature"),
        "expires_in": 3600,
        "refresh_token": "refresh-1",
    });
    Mock::given(path("/auth/v1/oauth/token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(session))
        .mount(&server)
        .await;
    Mock::given(path(SIGN_OUT_PATH))
        .respond_with(ResponseTemplate::new(204))
        .mount(&server)
        .await;
    server
}

async fn is_signed_out(server: &MockServer) -> bool {
    let requests = server.received_requests().await.expect("requests");
    requests
        .iter()
        .any(|request| request.url.path() == SIGN_OUT_PATH)
}

#[tokio::test]
async fn a_session_that_nobody_takes_ends_on_the_server() {
    let folder = TempDir::new().expect("folder");
    let server = issuing_server().await;
    let store = Arc::new(MemoryStore::default());
    let app = App::start_settled_with(&settings_of(&server.uri()), folder.path(), &store).await;
    let exchange = Exchange::start(&app.service(), "code".to_owned(), "verifier".to_owned());
    until("the session arrives", || !exchange.outcome.is_empty()).await;
    drop(exchange);
    until("the server hears of it", || {
        is_signed_out(&server).now_or_never() == Some(true)
    })
    .await;
}

#[tokio::test]
async fn quitting_keeps_a_new_session_that_was_saved_late() {
    for has_retried in [false, true] {
        let folder = TempDir::new().expect("folder");
        let profiles = folder.path().canonicalize().expect("path").join("profiles");
        let server = issuing_server().await;
        let settings = settings_of(&server.uri());
        let store = Arc::new(MemoryStore::default());
        let store_wait = Duration::from_millis(200);
        let app = App::start_settled_within(store_wait, &settings, &profiles, &store).await;
        let saving = store.pause_save();
        assert_eq!(
            app.session.sign_in("code", "verifier").await,
            Err(SessionError::StoreLocked)
        );
        until("the part fails", || app.part() == PartState::Failed).await;
        drop(saving);
        // Its turn comes after the late save.
        assert_eq!(app.service().vault.finish_change().await, Ok(()));
        if has_retried {
            app.retry().await;
            assert_eq!(app.part(), PartState::Ready);
        }
        app.quit();
        assert!(!is_signed_out(&server).await, "retried: {has_retried}");
        assert!(!profiles.join(".signed-out").exists());

        drop(server);
        let restarted = App::start_settled_with(&settings, &profiles, &store).await;
        let status = restarted.session.state();
        assert_eq!(status.state, SessionState::OfflineKnown);
        assert_eq!(status.identity.expect("the new person").person, PERSON);
        restarted.quit();
    }
}

#[tokio::test]
async fn a_session_that_arrives_during_the_quit_is_cancelled_too() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    let server = issuing_server().await;
    let settings = settings_of(&server.uri());
    let store = Arc::new(MemoryStore::default());
    let app = App::start_settled_with(&settings, &profiles, &store).await;
    app.signals.finish_close(false);
    let saving = store.pause_save();
    let (_, ()) = tokio::join!(app.session.sign_in("code", "verifier"), async {
        until("the server hears of it", || {
            is_signed_out(&server).now_or_never() == Some(true)
        })
        .await;
        drop(saving);
    });
    app.quit();
    let restarted = App::start_settled_with(&settings, &profiles, &store).await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    restarted.quit();
}

//! A credential store and a server for the tests, and the app that uses them.

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, SystemTime};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde_json::json;
use uuid::Uuid;
use wiremock::matchers::{any, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

use super::super::super::config::BuildValues;
use super::super::super::service::Service;
use super::super::super::{
    AuthServer, Identity, LoginAttempt, NativeSettings, ReturnLinks, SessionError, SessionLimits,
    SessionPartLauncher, SessionResources, SessionStore, StoredSession, Token,
};
use super::super::{Session, SessionState};
use crate::host::{CallerContext, CloseReason, ManagedHost, PartState, TrustedOriginPolicy};
use crate::signals::SignalBus;
use crate::window::{ManagedWindowState, build_host_state};

pub(super) const PERSON: Uuid = Uuid::from_u128(7);
pub(super) const RETURN_ADDRESS: &str = "avandar-test://auth";
const SIGN_OUT_PATH: &str = "/auth/v1/logout";

/// Keeps both entries in memory. It can refuse a change, or take its time.
#[derive(Default)]
pub(super) struct MemoryStore {
    entry: Mutex<Option<StoredSession>>,
    attempt: Mutex<Option<LoginAttempt>>,
    pub(super) refuses_removal: AtomicBool,
    pub(super) refuses_save: AtomicBool,
    /// The next removal lasts until the sender is dropped.
    paused_removal: Mutex<Option<Receiver<()>>>,
    /// The next save lasts until the sender is dropped.
    paused_save: Mutex<Option<Receiver<()>>>,
}

impl MemoryStore {
    pub(super) fn with_session() -> Arc<Self> {
        Self::with_session_of(&settings())
    }

    pub(super) fn with_session_of(settings: &NativeSettings) -> Arc<Self> {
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

    pub(super) fn pause_removal(&self) -> Sender<()> {
        let (resume, resumed) = channel();
        *self.paused_removal.lock().expect("pause") = Some(resumed);
        resume
    }

    pub(super) fn pause_save(&self) -> Sender<()> {
        let (resume, resumed) = channel();
        *self.paused_save.lock().expect("pause") = Some(resumed);
        resume
    }

    /// Whether a save has begun since [`Self::pause_save`].
    pub(super) fn has_begun_save(&self) -> bool {
        self.paused_save.lock().expect("pause").is_none()
    }

    pub(super) fn entry(&self) -> MutexGuard<'_, Option<StoredSession>> {
        self.entry.lock().expect("entry")
    }

    pub(super) fn attempt(&self) -> MutexGuard<'_, Option<LoginAttempt>> {
        self.attempt.lock().expect("attempt")
    }

    /// Waits for a paused removal, and says whether it may happen.
    fn allow_removal(&self) -> Result<(), SessionError> {
        let paused = self.paused_removal.lock().expect("pause").take();
        if let Some(resumed) = paused {
            let _ = resumed.recv();
        }
        if self.refuses_removal.load(Ordering::SeqCst) {
            return Err(SessionError::StoreLocked);
        }
        Ok(())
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
        if self.refuses_save.load(Ordering::SeqCst) {
            return Err(SessionError::StoreLocked);
        }
        *self.entry() = Some(session.clone());
        Ok(())
    }

    fn clear(&self) -> Result<(), SessionError> {
        self.allow_removal()?;
        *self.entry() = None;
        Ok(())
    }

    fn load_attempt(&self) -> Result<Option<LoginAttempt>, SessionError> {
        Ok(self.attempt().clone())
    }

    fn save_attempt(&self, attempt: &LoginAttempt) -> Result<(), SessionError> {
        *self.attempt() = Some(attempt.clone());
        Ok(())
    }

    fn clear_attempt(&self) -> Result<(), SessionError> {
        self.allow_removal()?;
        *self.attempt() = None;
        Ok(())
    }
}

/// Nothing listens at these addresses, so the app stays offline.
pub(super) fn settings() -> NativeSettings {
    settings_of("http://127.0.0.1:1")
}

pub(super) fn settings_of(server_address: &str) -> NativeSettings {
    NativeSettings::from_values(&BuildValues {
        supabase_api_url: Some(server_address),
        supabase_anon_key: Some("public-key"),
        app_url: Some("http://127.0.0.1:1"),
        oauth_client_id: Some("11111111-1111-4111-8111-111111111111"),
    })
    .expect("local settings")
}

/// Waits for a condition that another thread brings about.
pub(super) async fn until(what: &str, mut is_met: impl FnMut() -> bool) {
    let waiting = async {
        while !is_met() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    };
    tokio::time::timeout(Duration::from_secs(5), waiting)
        .await
        .unwrap_or_else(|_| panic!("never happened: {what}"));
}

/// Prepares the session part and starts nothing.
pub(super) fn launcher(
    store_wait: Duration,
    settings: &NativeSettings,
    profiles: &Path,
    store: &Arc<MemoryStore>,
    signals: &Arc<SignalBus>,
) -> SessionPartLauncher {
    SessionPartLauncher::new(Ok(SessionResources {
        server: AuthServer::new(settings, RETURN_ADDRESS).expect("local client"),
        store: Arc::clone(store) as Arc<dyn SessionStore>,
        profiles: Ok(profiles.to_path_buf()),
        signals: Arc::clone(signals),
        links: ReturnLinks::new(Some(RETURN_ADDRESS)),
        open_browser: Arc::new(|_| Ok(())),
        clock: Arc::new(SystemTime::now),
        limits: SessionLimits {
            store_wait,
            // No repeat during a test.
            first_retry: Duration::from_secs(3600),
            longest_sign_out_pause: Duration::from_secs(3600),
        },
    }))
}

pub(super) struct App {
    host: ManagedHost,
    pub(super) session: Session,
    pub(super) signals: Arc<SignalBus>,
}

impl App {
    /// Starts the app and waits for the outcome of its first renewal.
    pub(super) async fn start_settled(profiles: &Path, store: &Arc<MemoryStore>) -> Self {
        Self::start_settled_with(&settings(), profiles, store).await
    }

    pub(super) async fn start_settled_with(
        settings: &NativeSettings,
        profiles: &Path,
        store: &Arc<MemoryStore>,
    ) -> Self {
        Self::start_settled_within(Duration::from_secs(5), settings, profiles, store).await
    }

    /// Lets the app wait for one store call for at most `store_wait`.
    pub(super) async fn start_settled_within(
        store_wait: Duration,
        settings: &NativeSettings,
        profiles: &Path,
        store: &Arc<MemoryStore>,
    ) -> Self {
        let signals = Arc::new(SignalBus::default());
        let launcher = Arc::new(launcher(store_wait, settings, profiles, store, &signals));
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

    pub(super) fn service(&self) -> Arc<Service> {
        self.session.shared().service.clone().expect("service")
    }

    pub(super) fn part(&self) -> PartState {
        self.host
            .with_state(|state| Ok(state.snapshot().parts.session))
            .expect("snapshot")
    }

    /// Asks for a retry as the window does, and waits for its outcome.
    pub(super) async fn retry(&self) {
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

    pub(super) fn quit(&self) {
        ManagedWindowState::new(None).finish_native_close(
            &self.host,
            &self.signals,
            CloseReason::Quit,
        );
    }

    /// Quits, and lets go of `pause` a little later. Returns whether quitting
    /// has waited for that.
    pub(super) fn quit_during(&self, pause: Sender<()>) -> bool {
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

/// A server that fails the first request and then rejects every session.
pub(super) async fn rejecting_server() -> MockServer {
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

/// A server that issues a session for every code.
pub(super) async fn issuing_server() -> MockServer {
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

pub(super) async fn is_signed_out(server: &MockServer) -> bool {
    let requests = server.received_requests().await.expect("requests");
    requests
        .iter()
        .any(|request| request.url.path() == SIGN_OUT_PATH)
}

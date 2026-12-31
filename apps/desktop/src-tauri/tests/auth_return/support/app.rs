//! One start of the app, and the browser that it opens.

use std::io;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use avandar_desktop::host::{
    CallerContext, CloseReason, HostEvent, HostEventPayload, ManagedHost, PartState,
    TrustedOriginPolicy,
};
use avandar_desktop::session::{
    AuthServer, LoginStatus, ReturnLinks, Session, SessionLimits, SessionPartLauncher,
    SessionResources, SessionState, SessionStore,
};
use avandar_desktop::signals::SignalBus;
use avandar_desktop::window::{ManagedWindowState, build_host_state};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde_json::json;
use sha2::{Digest, Sha256};
use url::Url;
use uuid::Uuid;

use super::{CODE, Computer, PATIENCE, Paused, RETURN_ADDRESS, SignInServer, lock, until};

/// The page that the app opened, as the browser sees it.
#[derive(Clone)]
pub struct OpenedPage(Url);

impl OpenedPage {
    pub fn value(&self, name: &str) -> String {
        let mut values = self.0.query_pairs().filter(|(key, _)| key == name);
        let value = values.next().expect("a value").1.into_owned();
        assert!(values.next().is_none(), "{name} comes twice");
        value
    }

    /// The link with which the browser returns after an approval.
    pub fn answer(&self) -> Url {
        link(&[("code", CODE), ("state", &self.value("state"))])
    }

    /// Whether only the owner of this verifier could have opened the page.
    pub fn belongs_to(&self, verifier: &str) -> bool {
        self.value("code_challenge") == URL_SAFE_NO_PAD.encode(Sha256::digest(verifier))
    }
}

/// A link to this app with these values.
pub fn link(values: &[(&str, &str)]) -> Url {
    Url::parse_with_params(RETURN_ADDRESS, values).expect("a link")
}

/// The started app as the person, the system and the window see it.
pub struct App {
    host: ManagedHost,
    pub session: Session,
    pub signals: Arc<SignalBus>,
    pub links: ReturnLinks,
    opened: Arc<Mutex<Vec<OpenedPage>>>,
    has_browser: Arc<Mutex<bool>>,
    events: Arc<Mutex<Vec<HostEvent>>>,
}

impl App {
    pub(super) fn start(computer: &Computer, server: &SignInServer, links: ReturnLinks) -> Self {
        let signals = Arc::new(SignalBus::default());
        let opened = Arc::new(Mutex::new(Vec::new()));
        let has_browser = Arc::new(Mutex::new(true));
        let (pages, is_usable) = (Arc::clone(&opened), Arc::clone(&has_browser));
        let clock = Arc::clone(&computer.now);
        let resources = SessionResources {
            server: AuthServer::new(&server.settings(), RETURN_ADDRESS).expect("local client"),
            store: Arc::clone(&computer.store) as Arc<dyn SessionStore>,
            profiles: Ok(computer.profiles()),
            signals: Arc::clone(&signals),
            links: links.clone(),
            open_browser: Arc::new(move |address| {
                if !*lock(&is_usable) {
                    return Err(io::ErrorKind::NotFound.into());
                }
                lock(&pages).push(OpenedPage(address.clone()));
                Ok(())
            }),
            clock: Arc::new(move || *lock(&clock)),
            limits: SessionLimits {
                store_wait: PATIENCE,
                // No repeat during a test.
                first_retry: Duration::from_secs(3600),
                longest_sign_out_pause: Duration::from_secs(3600),
            },
        };
        let launcher = Arc::new(SessionPartLauncher::new(Ok(resources)));
        let session = launcher.session();
        let mut state = build_host_state(
            launcher,
            TrustedOriginPolicy::for_runtime(None, false, false),
        );
        let shown = session.clone();
        state.set_session_source(move || shown.state());
        let events = Arc::new(Mutex::new(Vec::new()));
        let recorded = Arc::clone(&events);
        let host = ManagedHost::with_event_sink(state, move |event| {
            lock(&recorded).push(event.clone());
            Ok(())
        });
        host.follow_session(&session);
        Self {
            host,
            session,
            signals,
            links,
            opened,
            has_browser,
            events,
        }
    }

    pub fn remove_browser(&self) {
        *lock(&self.has_browser) = false;
    }

    pub fn state(&self) -> SessionState {
        self.session.state().state
    }

    /// How the browser sign-in stands, as the window reads it.
    pub fn login_status(&self) -> Option<LoginStatus> {
        let snapshot = self
            .host
            .with_state(|state| Ok(state.session_snapshot()))
            .expect("session snapshot");
        snapshot.login.map(|login| login.status)
    }

    pub fn part(&self) -> PartState {
        self.host
            .with_state(|state| Ok(state.snapshot().parts.session))
            .expect("snapshot")
    }

    pub async fn started(&self) {
        until("the session part starts", || {
            self.part() != PartState::Starting
        })
        .await;
    }

    /// Starts a browser sign-in, and returns the page that opened for it.
    pub async fn open_page(&self) -> OpenedPage {
        self.started().await;
        let before = self.opened_pages();
        self.session.start_login().await.expect("started sign-in");
        until("the page opens", || self.opened_pages() > before).await;
        lock(&self.opened).last().expect("a page").clone()
    }

    pub fn opened_pages(&self) -> usize {
        lock(&self.opened).len()
    }

    /// Waits for the outcome of the links that the app has.
    pub async fn shows(&self, status: LoginStatus) {
        until(&format!("the sign-in is {status:?}"), || {
            self.login_status() == Some(status)
        })
        .await;
    }

    pub async fn is_online(&self) {
        until("the person is signed in", || {
            self.state() == SessionState::Online
        })
        .await;
    }

    /// Waits until the app has looked at every link and every signal so far.
    pub async fn is_idle(&self) {
        // Asking for this changes nothing, and the app answers in order. The
        // pause lets it reach what came before the second question.
        let unknown = serde_json::from_value(json!(Uuid::nil())).expect("an ID");
        for _ in 0..2 {
            let _ = self.session.cancel_login(unknown).await;
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    }

    /// Asks for a retry as the window does, and waits for its outcome.
    pub async fn retry(&self) {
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
        self.started().await;
    }

    pub fn quit(&self) {
        ManagedWindowState::new(None).finish_native_close(
            &self.host,
            &self.signals,
            CloseReason::Quit,
        );
    }

    /// Quits, and lets `paused` go on once the app has stopped its session part.
    /// Returns whether quitting has waited for that.
    pub fn quit_during(&self, paused: Paused) -> bool {
        std::thread::scope(|scope| {
            let quitting = scope.spawn(|| self.quit());
            std::thread::sleep(Duration::from_millis(100));
            let has_waited = !quitting.is_finished();
            drop(paused);
            quitting.join().expect("quit");
            has_waited
        })
    }

    /// The states of all session events, oldest first.
    pub fn shown_states(&self) -> Vec<SessionState> {
        lock(&self.events)
            .iter()
            .filter_map(|event| match &event.payload {
                HostEventPayload::Session(session) => Some(session.state),
                _ => None,
            })
            .collect()
    }

    /// Everything that the window and the diagnostics received.
    pub fn visible_text(&self) -> String {
        let events = serde_json::to_string(&*lock(&self.events)).expect("events");
        let rest = self
            .host
            .with_state(|state| {
                Ok([
                    serde_json::to_string(&state.snapshot()).expect("snapshot"),
                    serde_json::to_string(&state.session_snapshot()).expect("session"),
                    format!("{:?}", state.diagnostics()),
                ])
            })
            .expect("state");
        format!("{events}\n{}", rest.join("\n"))
    }
}

//! One start of the app, and the browser that it opens.

use std::io;
use std::ops::Deref;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use avandar_desktop::session::{
    AuthServer, LoginFailure, LoginStatus, ReturnLinks, SessionLimits, SessionResources,
    SessionState, SessionStore,
};
use avandar_desktop::signals::SignalBus;
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde_json::json;
use sha2::{Digest, Sha256};
use url::Url;
use uuid::Uuid;

use super::super::session_support::App as RunningApp;
use super::{CODE, Computer, PATIENCE, Paused, RETURN_ADDRESS, SignInServer, lock, until};

/// The page that the app opened, as the browser sees it.
#[derive(Clone)]
pub struct OpenedPage {
    address: Url,
    was_saved_first: bool,
}

impl OpenedPage {
    pub fn value(&self, name: &str) -> String {
        let mut values = self.address.query_pairs().filter(|(key, _)| key == name);
        let value = values.next().expect("a value").1.into_owned();
        assert!(values.next().is_none(), "{name} comes twice");
        value
    }

    /// Whether the store already held the attempt when the page opened.
    pub const fn was_saved_first(&self) -> bool {
        self.was_saved_first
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

/// The started app, the links that the system hands to it, and the browser that
/// it opens.
pub struct App {
    running: RunningApp,
    pub links: ReturnLinks,
    opened: Arc<Mutex<Vec<OpenedPage>>>,
    has_browser: Arc<Mutex<bool>>,
}

/// Everything that a test can ask of any started app.
impl Deref for App {
    type Target = RunningApp;

    fn deref(&self) -> &RunningApp {
        &self.running
    }
}

impl App {
    pub(super) fn start(computer: &Computer, server: &SignInServer, links: ReturnLinks) -> Self {
        let signals = Arc::new(SignalBus::default());
        let opened = Arc::new(Mutex::new(Vec::new()));
        let has_browser = Arc::new(Mutex::new(true));
        let (pages, is_usable) = (Arc::clone(&opened), Arc::clone(&has_browser));
        let clock = Arc::clone(&computer.now);
        let store = Arc::clone(&computer.store);
        let resources = SessionResources {
            server: AuthServer::new(&server.settings(), RETURN_ADDRESS).expect("local client"),
            store: Arc::clone(&computer.store) as Arc<dyn SessionStore>,
            profiles: Ok(computer.profiles()),
            signals: Arc::clone(&signals),
            links: links.clone(),
            open_browser: Arc::new(move |address| {
                if !*lock(&is_usable) {
                    // The system's own message can repeat the address.
                    return Err(io::Error::new(io::ErrorKind::NotFound, address.as_str()));
                }
                lock(&pages).push(OpenedPage {
                    address: address.clone(),
                    was_saved_first: store.has_attempt(),
                });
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
        Self {
            running: RunningApp::start(Ok(resources), signals),
            links,
            opened,
            has_browser,
        }
    }

    pub fn remove_browser(&self) {
        *lock(&self.has_browser) = false;
    }

    /// How the browser sign-in stands, as the window reads it.
    pub fn login_status(&self) -> Option<LoginStatus> {
        self.shown().login.map(|login| login.status)
    }

    /// Why browser sign-ins have failed, as the diagnostics tell it.
    pub fn login_failures(&self) -> Vec<LoginFailure> {
        self.host
            .with_state(|state| Ok(state.diagnostics()))
            .expect("diagnostics")
            .into_iter()
            .filter_map(|entry| entry.login_failure)
            .collect()
    }

    /// Starts a browser sign-in, and returns the page that opened for it.
    pub async fn open_page(&self) -> OpenedPage {
        self.wait_until_part_settled().await;
        let before = self.opened_pages();
        self.session.start_login().await.expect("started sign-in");
        until("the page opens", || self.opened_pages() > before).await;
        lock(&self.opened).last().expect("a page").clone()
    }

    pub fn opened_pages(&self) -> usize {
        lock(&self.opened).len()
    }

    /// Waits for the outcome of the links that the app has.
    pub async fn wait_for_login(&self, status: LoginStatus) {
        until(&format!("the sign-in is {status:?}"), || {
            self.login_status() == Some(status)
        })
        .await;
    }

    pub async fn wait_until_online(&self) {
        until("the person is signed in", || {
            self.state() == SessionState::Online
        })
        .await;
    }

    /// Waits until the app has dealt with every request and every link so far.
    pub async fn wait_until_idle(&self) {
        until("the app takes every link", || {
            !self.links.has_waiting_link()
        })
        .await;
        // The app does one thing at a time, so its answer comes after what the
        // last link has brought about. Asking for this changes nothing.
        let unknown = serde_json::from_value(json!(Uuid::nil())).expect("an ID");
        let _ = self.session.cancel_login(unknown).await;
    }

    /// Quits, and lets `paused` go on once the app has stopped its session part.
    /// Returns whether quitting has waited for that.
    pub fn quit_during_call(&self, paused: &Paused) -> bool {
        let (has_waited, _) = self.quit_during(Duration::from_millis(100), || paused.resume());
        has_waited
    }

    /// Everything that the window and the diagnostics received, also what the
    /// window read.
    pub fn all_visible_text(&self) -> String {
        let shown = serde_json::to_string(&self.shown()).expect("session snapshot");
        format!("{}\n{shown}", self.visible_text())
    }
}

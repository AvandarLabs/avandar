//! A sign-in server on this computer, a credential store, and one app that can
//! quit and start again on the same computer.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use avandar_desktop::host::{
    CallerContext, CloseReason, HostError, HostEvent, HostEventPayload, HostSnapshot, ManagedHost,
    Part, PartState, SessionSnapshot, TrustedOriginPolicy,
};
use avandar_desktop::profile::{Lease, Profile};
use avandar_desktop::session::config::BuildValues;
use avandar_desktop::session::{
    AuthServer, Identity, NativeSettings, Session, SessionError, SessionLimits,
    SessionPartLauncher, SessionResources, SessionState, SessionStore, StoredSession, Token,
};
use avandar_desktop::signals::SignalBus;
use avandar_desktop::window::{ManagedWindowState, build_host_state};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use crossbeam_channel::{Receiver, Sender, unbounded};
use serde_json::json;
use sha2::{Digest, Sha256};
use tempfile::TempDir;
use url::form_urlencoded;
use uuid::Uuid;
use wiremock::matchers::any;
use wiremock::{Mock, MockServer, Request, Respond, ResponseTemplate};

pub const PERSON: Uuid = Uuid::from_u128(7);
pub const PERSON_NAME: &str = "Zoë Marker Person";
pub const EMAIL: &str = "seed@example.test";
pub const PASSWORD: &str = "seed-password";
pub const CODE: &str = "one-time-code";
pub const VERIFIER: &str = "a-verifier-that-is-long-enough-for-the-pkce-rules";
const PATIENCE: Duration = Duration::from_secs(5);

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().expect("test state")
}

/// Waits for a condition that another thread brings about.
pub async fn until(what: &str, mut is_met: impl FnMut() -> bool) {
    let waiting = async {
        while !is_met() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    };
    tokio::time::timeout(PATIENCE, waiting)
        .await
        .unwrap_or_else(|_| panic!("never happened: {what}"));
}

/// Stops one call in the middle until the test lets it go on.
struct Gate {
    entered: Sender<()>,
    resume: Receiver<()>,
}

/// The test's side of a [`Gate`].
pub struct Paused {
    entered: Receiver<()>,
    resume: Sender<()>,
}

impl Paused {
    pub async fn entered(&self) {
        until("the paused call", || self.entered.try_recv().is_ok()).await;
    }

    pub fn resume(&self) {
        let _ = self.resume.send(());
    }
}

fn gate() -> (Gate, Paused) {
    let (entered, was_entered) = unbounded();
    let (resume, resumed) = unbounded();
    (
        Gate {
            entered,
            resume: resumed,
        },
        Paused {
            entered: was_entered,
            resume,
        },
    )
}

fn pass(gate: &Mutex<Option<Gate>>) {
    let gate = lock(gate).take();
    if let Some(gate) = gate {
        let _ = gate.entered.send(());
        let _ = gate.resume.recv_timeout(PATIENCE);
    }
}

/// Number of the newest refresh token, who it belongs to, and what was asked.
struct Issued {
    newest: u32,
    person: Uuid,
    reply: Option<ResponseTemplate>,
    /// Refresh tokens of all renewal requests, oldest first.
    renewals: Vec<String>,
    /// Query and bearer of all sign-out requests.
    logouts: Vec<(String, String)>,
    /// Answers sign-out requests without ending the session.
    logout_reply: Option<ResponseTemplate>,
    /// Number of the first token of the newest session.
    first: u32,
    /// A sign-out ends the newest session with all its refresh tokens.
    has_ended: bool,
    /// PKCE challenge of the newest approved request.
    challenge: Option<String>,
    remembers_consent: bool,
    /// Seconds for which a new access token works.
    token_lifetime: u64,
    /// Whether the person approved a request on the page.
    was_approved: bool,
}

struct Rules {
    issued: Mutex<Issued>,
    gate: Mutex<Option<Gate>>,
}

fn refresh_token(number: u32) -> String {
    format!("MARKER-refresh-{number}")
}

fn access_token(person: Uuid, number: u32) -> String {
    let claims = json!({ "sub": person, "user_metadata": { "full_name": PERSON_NAME } });
    format!(
        "MARKER.{}.access-{number}",
        URL_SAFE_NO_PAD.encode(claims.to_string())
    )
}

impl Rules {
    fn issue(issued: &mut Issued) -> ResponseTemplate {
        issued.newest += 1;
        Self::send_newest(issued)
    }

    fn start_session(issued: &mut Issued) -> ResponseTemplate {
        issued.first = issued.newest + 1;
        issued.has_ended = false;
        Self::issue(issued)
    }

    fn end_session(issued: &mut Issued, query: String, bearer: String) -> ResponseTemplate {
        if let Some(reply) = issued.logout_reply.clone() {
            return reply;
        }
        issued.has_ended |= (issued.first..=issued.newest)
            .any(|number| bearer == format!("Bearer {}", access_token(issued.person, number)));
        issued.logouts.push((query, bearer));
        ResponseTemplate::new(204)
    }

    fn send_newest(issued: &Issued) -> ResponseTemplate {
        ResponseTemplate::new(200).set_body_json(json!({
            "access_token": access_token(issued.person, issued.newest),
            "expires_in": issued.token_lifetime,
            "refresh_token": refresh_token(issued.newest),
        }))
    }

    /// Replaces the newest refresh token. For its direct predecessor it sends
    /// the newest one again, as the real server does.
    fn renew(issued: &mut Issued, token: &str) -> ResponseTemplate {
        issued.renewals.push(token.to_owned());
        if let Some(reply) = issued.reply.clone() {
            return reply;
        }
        if issued.has_ended {
            refused()
        } else if token == refresh_token(issued.newest) {
            Self::issue(issued)
        } else if token == refresh_token(issued.newest.saturating_sub(1)) {
            Self::send_newest(issued)
        } else {
            refused()
        }
    }

    /// The pages of the browser, where the person approves the app's request.
    fn browse(
        issued: &mut Issued,
        request: &Request,
        path: &str,
        bearer: Option<&str>,
    ) -> ResponseTemplate {
        let reply = ResponseTemplate::new(200);
        let returned = json!({ "redirect_url": format!("avandar-test://auth?code={CODE}") });
        match (path, bearer) {
            ("/auth/v1/token", _) => {
                let sent: serde_json::Value = request.body_json().expect("credentials");
                assert_eq!(sent, json!({ "email": EMAIL, "password": PASSWORD }));
                reply.set_body_json(json!({ "access_token": "browser" }))
            }
            ("/auth/v1/oauth/authorize", _) => {
                let query: HashMap<_, _> = request.url.query_pairs().into_owned().collect();
                issued.challenge = Some(query["code_challenge"].clone());
                let page = "http://127.0.0.1:1/desktop-authorize?authorization_id=request-1";
                ResponseTemplate::new(302).insert_header("location", page)
            }
            ("/auth/v1/oauth/authorizations/request-1", Some("Bearer browser")) => reply
                .set_body_json(if issued.remembers_consent {
                    returned
                } else {
                    json!({ "authorization_id": "request-1" })
                }),
            ("/auth/v1/oauth/authorizations/request-1/consent", Some("Bearer browser")) => {
                issued.was_approved = true;
                reply.set_body_json(returned)
            }
            _ => ResponseTemplate::new(404),
        }
    }
}

/// The server's answer to a session that it ended.
pub fn refused() -> ResponseTemplate {
    ResponseTemplate::new(400).set_body_json(json!({ "error": "invalid_grant" }))
}

struct Endpoint(Arc<Rules>);

impl Respond for Endpoint {
    fn respond(&self, request: &Request) -> ResponseTemplate {
        pass(&self.0.gate);
        let mut issued = lock(&self.0.issued);
        let bearer = request
            .headers
            .get("authorization")
            .map(|value| value.to_str().expect("bearer").to_owned());
        match request.url.path() {
            "/auth/v1/logout" => {
                let query = request.url.query().unwrap_or_default().to_owned();
                return Rules::end_session(&mut issued, query, bearer.expect("bearer"));
            }
            "/auth/v1/oauth/token" => {}
            path => return Rules::browse(&mut issued, request, path, bearer.as_deref()),
        }
        let form: HashMap<_, _> = form_urlencoded::parse(&request.body).into_owned().collect();
        match form.get("grant_type").map(String::as_str) {
            Some("refresh_token") => Rules::renew(&mut issued, &form["refresh_token"]),
            Some("authorization_code")
                if form["code"] == CODE
                    && issued.challenge.as_ref().is_none_or(|challenge| {
                        *challenge == URL_SAFE_NO_PAD.encode(Sha256::digest(&form["code_verifier"]))
                    }) =>
            {
                Rules::start_session(&mut issued)
            }
            _ => refused(),
        }
    }
}

pub struct SignInServer {
    mock: Option<MockServer>,
    address: String,
    rules: Arc<Rules>,
}

impl SignInServer {
    pub async fn start() -> Self {
        let rules = Arc::new(Rules {
            issued: Mutex::new(Issued {
                newest: 1,
                person: PERSON,
                reply: None,
                renewals: Vec::new(),
                logouts: Vec::new(),
                logout_reply: None,
                first: 1,
                has_ended: false,
                challenge: None,
                remembers_consent: false,
                token_lifetime: 3600,
                was_approved: false,
            }),
            gate: Mutex::new(None),
        });
        // A plain `start` would hand out a pooled server that never closes.
        let mock = MockServer::builder().start().await;
        Mock::given(any())
            .respond_with(Endpoint(Arc::clone(&rules)))
            .mount(&mock)
            .await;
        Self {
            address: mock.uri(),
            mock: Some(mock),
            rules,
        }
    }

    /// Closes the server, as when the connection is lost.
    pub async fn disconnect(&mut self) {
        let address = self.address.replace("http://", "");
        self.mock = None;
        until("the server closes", || {
            std::net::TcpStream::connect(&address).is_err()
        })
        .await;
    }

    /// Answers every later renewal with `reply`, or by the rules again.
    pub fn answer_renewals(&self, reply: Option<ResponseTemplate>) {
        lock(&self.rules.issued).reply = reply;
    }

    /// Answers every later sign-out with `reply`, or ends the session again.
    pub fn answer_logouts(&self, reply: Option<ResponseTemplate>) {
        lock(&self.rules.issued).logout_reply = reply;
    }

    pub fn issue_to(&self, person: Uuid) {
        lock(&self.rules.issued).person = person;
    }

    pub fn pause_next_request(&self) -> Paused {
        let (gate, paused) = gate();
        *lock(&self.rules.gate) = Some(gate);
        paused
    }

    pub fn renewals(&self) -> Vec<String> {
        lock(&self.rules.issued).renewals.clone()
    }

    pub fn logouts(&self) -> Vec<(String, String)> {
        lock(&self.rules.issued).logouts.clone()
    }

    pub fn newest_refresh_token(&self) -> String {
        refresh_token(lock(&self.rules.issued).newest)
    }

    pub fn newest_access_token(&self) -> String {
        let issued = lock(&self.rules.issued);
        access_token(issued.person, issued.newest)
    }

    pub fn set_token_lifetime(&self, seconds: u64) {
        lock(&self.rules.issued).token_lifetime = seconds;
    }

    /// Lets the server send a code without asking the person again.
    pub fn remember_consent(&self) {
        lock(&self.rules.issued).remembers_consent = true;
    }

    pub fn was_approved(&self) -> bool {
        lock(&self.rules.issued).was_approved
    }

    pub fn settings(&self) -> NativeSettings {
        NativeSettings::from_values(&BuildValues {
            supabase_api_url: Some(&self.address),
            supabase_anon_key: Some("public-key"),
            app_url: Some("http://127.0.0.1:1"),
            oauth_client_id: Some("11111111-1111-4111-8111-111111111111"),
        })
        .expect("local settings")
    }

    pub fn project(&self) -> Uuid {
        self.settings().project()
    }

    /// The session that an earlier sign-in left in the credential store.
    pub fn earlier_session(&self) -> StoredSession {
        StoredSession {
            refresh_token: Token::new(refresh_token(1)),
            identity: Identity {
                project: self.project(),
                person: PERSON,
                name: PERSON_NAME.to_owned(),
                last_check: 1_800_000_000_000,
            },
        }
    }
}

/// A credential store in memory. It can fail, or stop in the middle of a call.
#[derive(Default)]
pub struct FakeStore {
    failure: Mutex<Option<SessionError>>,
    gate: Mutex<Option<Gate>>,
    entry: Mutex<Option<StoredSession>>,
    calls: AtomicUsize,
}

impl FakeStore {
    fn access(&self) -> Result<MutexGuard<'_, Option<StoredSession>>, SessionError> {
        self.calls.fetch_add(1, Ordering::SeqCst);
        pass(&self.gate);
        let failure = *lock(&self.failure);
        failure.map_or_else(|| Ok(lock(&self.entry)), Err)
    }

    pub fn fail_with(&self, failure: Option<SessionError>) {
        *lock(&self.failure) = failure;
    }

    pub fn pause_next_call(&self) -> Paused {
        let (gate, paused) = gate();
        *lock(&self.gate) = Some(gate);
        paused
    }

    /// How often the app has reached the store, and could have shown a prompt.
    pub fn calls(&self) -> usize {
        self.calls.load(Ordering::SeqCst)
    }

    pub fn entry(&self) -> Option<StoredSession> {
        lock(&self.entry).clone()
    }
}

impl SessionStore for FakeStore {
    fn load(&self) -> Result<Option<StoredSession>, SessionError> {
        Ok(self.access()?.clone())
    }

    fn save(&self, session: &StoredSession) -> Result<(), SessionError> {
        *self.access()? = Some(session.clone());
        Ok(())
    }

    fn clear(&self) -> Result<(), SessionError> {
        *self.access()? = None;
        Ok(())
    }
}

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

pub struct App {
    pub host: ManagedHost,
    pub session: Session,
    pub signals: Arc<SignalBus>,
    events: Arc<Mutex<Vec<HostEvent>>>,
}

pub fn caller() -> CallerContext {
    CallerContext {
        window_label: "main".into(),
        webview_label: "main".into(),
        origin_url: if cfg!(windows) {
            "https://tauri.localhost/"
        } else {
            "tauri://localhost/"
        }
        .into(),
        is_main_frame: true,
    }
}

impl App {
    pub fn start(
        resources: Result<SessionResources, SessionError>,
        signals: Arc<SignalBus>,
    ) -> Self {
        let launcher = Arc::new(SessionPartLauncher::new(resources));
        let session = launcher.session();
        let events = Arc::new(Mutex::new(Vec::new()));
        let recorded = Arc::clone(&events);
        let mut state = build_host_state(
            launcher,
            TrustedOriginPolicy::for_runtime(None, false, false),
        );
        let shown = session.clone();
        state.set_session_source(move || shown.state());
        let host = ManagedHost::with_event_sink(state, move |event| {
            lock(&recorded).push(event.clone());
            Ok(())
        });
        host.follow_session(&session);
        Self {
            host,
            session,
            signals,
            events,
        }
    }

    pub fn snapshot(&self) -> HostSnapshot {
        self.host
            .with_state(|state| Ok(state.snapshot()))
            .expect("snapshot")
    }

    /// The session as the window reads it.
    pub fn shown(&self) -> SessionSnapshot {
        self.host
            .with_state(|state| Ok(state.session_snapshot()))
            .expect("session snapshot")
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

    /// The last failure of the session part directly follows its state.
    pub fn assert_failure_was_shown_with(&self, state: SessionState) {
        let events = lock(&self.events).clone();
        let failed = events
            .iter()
            .rposition(|event| {
                matches!(&event.payload, HostEventPayload::Parts(parts)
                    if parts.part_errors.contains_key(&Part::Session))
            })
            .expect("a failure event");
        let before = events[..failed]
            .iter()
            .rfind(|event| event.seq + 1 == events[failed].seq)
            .expect("an event directly before the failure");
        assert!(
            matches!(&before.payload, HostEventPayload::Session(shown) if shown.state == state),
            "the failure came without its state"
        );
    }

    /// The last start of the session part directly follows the session's state,
    /// so the window never shows that state with an earlier failure.
    pub fn assert_start_was_shown_with(&self, state: SessionState) {
        let events = lock(&self.events).clone();
        let started = events
            .iter()
            .rposition(|event| {
                matches!(&event.payload, HostEventPayload::Parts(parts)
                    if parts.parts().session == PartState::Starting)
            })
            .expect("a start event");
        let before = started.checked_sub(1).map(|index| &events[index]);
        assert!(
            before.is_some_and(|event| event.seq + 1 == events[started].seq
                && matches!(&event.payload, HostEventPayload::Session(shown)
                    if shown.state == state)),
            "the start came without its state"
        );
    }

    pub fn part(&self) -> PartState {
        self.snapshot().parts.session
    }

    /// Why the session part failed.
    pub fn part_error(&self) -> HostError {
        let snapshot = self.snapshot();
        assert_eq!(snapshot.parts.session, PartState::Failed);
        snapshot.part_errors[&avandar_desktop::host::Part::Session].clone()
    }

    pub fn state(&self) -> SessionState {
        self.session.state().state
    }

    pub async fn part_settled(&self) {
        until("the session part starts", || {
            self.part() != PartState::Starting
        })
        .await;
    }

    pub async fn settled(&self) {
        self.part_settled().await;
        until("the renewal ends", || {
            self.state() != SessionState::Refreshing
        })
        .await;
    }

    pub async fn failed(&self) -> HostError {
        until("the session part fails", || {
            self.part() == PartState::Failed
        })
        .await;
        self.part_error()
    }

    /// Asks for a retry as the window does, and waits for its outcome.
    pub async fn retry(&self) {
        self.host
            .retry(
                &caller(),
                &tauri::ipc::InvokeBody::Json(json!({ "part": "session" })),
            )
            .await
            .expect("accepted retry");
        assert_ne!(
            self.part(),
            PartState::Starting,
            "the retry was acknowledged before its outcome"
        );
        self.settled().await;
    }

    pub fn quit(&self) {
        ManagedWindowState::new(None).finish_native_close(
            &self.host,
            &self.signals,
            CloseReason::Quit,
        );
    }

    /// Everything that the window and the diagnostics received.
    pub fn visible_text(&self) -> String {
        let events = serde_json::to_string(&*lock(&self.events)).expect("events");
        let snapshot = serde_json::to_string(&self.snapshot()).expect("snapshot");
        let diagnostics = self
            .host
            .with_state(|state| Ok(format!("{:?}", state.diagnostics())))
            .expect("diagnostics");
        [events, snapshot, diagnostics].join("\n")
    }
}

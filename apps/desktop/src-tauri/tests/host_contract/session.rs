//! What the window learns about the session, and in which order.

use std::sync::{Arc, Mutex, mpsc};
use std::time::Duration;

use avandar_desktop::host::{
    HostError, HostErrorCode, HostEventPayload, HostResponse, HostSessionPayload, HostState,
    MAX_PAYLOAD_BYTES, ManagedHost, MenuAction, Part, PartReporter, PartState, PartTransition,
    SessionSnapshot,
};
use avandar_desktop::session::{
    Identity, Login, LoginStatus, SessionError, SessionState, SessionStatus,
};
use avandar_desktop::window::startup::LaunchedPart;
use tauri::ipc::InvokeBody;
use uuid::Uuid;

use super::support::{main_frame, subframe};

const NAME: &str = "MARKER Person";

fn person(name: &str, last_check: u64) -> Identity {
    Identity {
        project: Uuid::from_u128(1),
        person: Uuid::from_u128(2),
        name: name.to_owned(),
        last_check,
    }
}

fn status(state: SessionState, name: &str) -> SessionStatus {
    SessionStatus {
        state,
        identity: Some(person(name, 1)),
        ..SessionStatus::default()
    }
}

/// A host that follows a session which the test changes.
struct Followed {
    host: HostState,
    session: Arc<Mutex<SessionStatus>>,
}

impl Followed {
    fn new() -> Self {
        let session = Arc::new(Mutex::new(SessionStatus::default()));
        let shown = Arc::clone(&session);
        let mut host = HostState::default();
        host.set_session_source(move || shown.lock().expect("status").clone());
        Self { host, session }
    }

    fn change(&mut self, status: SessionStatus) {
        *self.session.lock().expect("status") = status;
        self.host.sync_session().expect("sync");
    }

    fn read(&mut self) -> SessionSnapshot {
        let body = InvokeBody::Json(serde_json::json!({}));
        let response = self
            .host
            .dispatch_invoke_body(&main_frame(), "session_snapshot", &body)
            .expect("session snapshot");
        let HostResponse::Session(snapshot) = response else {
            panic!("another response");
        };
        snapshot
    }
}

#[test]
fn a_session_snapshot_carries_the_sequence_number_at_which_it_was_read() {
    let mut followed = Followed::new();
    let signed_out = followed.read();
    assert_eq!(
        (signed_out.seq, signed_out.state),
        (0, SessionState::SignedOut)
    );
    assert!(signed_out.identity.is_none());

    followed.change(status(SessionState::Online, NAME));
    followed
        .host
        .enqueue_menu_action(MenuAction::About)
        .expect("menu event");
    let online = followed.read();
    assert_eq!((online.seq, online.state), (2, SessionState::Online));
    let shown = online.identity.expect("the person");
    assert_eq!(shown.person, Uuid::from_u128(2));
    assert_eq!((shown.name.as_str(), shown.last_check), (NAME, 1));
    assert_eq!(followed.host.snapshot().seq, 2, "a read is no event");
}

#[test]
fn every_change_of_the_session_is_one_event_without_the_person() {
    let mut followed = Followed::new();
    followed.change(SessionStatus::default());
    followed.change(status(SessionState::Online, NAME));
    followed.change(status(SessionState::Online, NAME));
    followed.change(status(SessionState::Online, "MARKER Renamed"));
    followed.change(status(SessionState::OfflineKnown, "MARKER Renamed"));

    let events = followed.host.drain_events();
    let states: Vec<_> = events
        .iter()
        .map(|event| match &event.payload {
            HostEventPayload::Session(HostSessionPayload { state }) => (event.seq, *state),
            other => panic!("another event: {other:?}"),
        })
        .collect();
    assert_eq!(
        states,
        [
            (1, SessionState::Online),
            (2, SessionState::Online),
            (3, SessionState::OfflineKnown),
        ]
    );
    let _ = followed.read();
    let visible = [
        serde_json::to_string(&events).expect("events"),
        serde_json::to_string(&followed.host.snapshot()).expect("host snapshot"),
        format!("{:?}", followed.host.diagnostics()),
        format!("{:?}", followed.read()),
    ]
    .join("\n");
    assert!(!visible.contains("MARKER"), "the name is visible");
}

#[test]
fn only_a_failed_part_takes_over_why_a_sign_out_did_not_finish() {
    for (part, expected) in [
        (
            PartState::Failed,
            Some(HostErrorCode::CredentialStoreLocked),
        ),
        (PartState::Starting, None),
    ] {
        let mut followed = Followed::new();
        followed
            .host
            .set_part_state(Part::Session, part)
            .expect("part state");
        followed.change(refused_sign_out());
        let snapshot = followed.host.snapshot();
        assert_eq!(snapshot.parts.session, part);
        let shown = snapshot.part_errors.get(&Part::Session);
        assert_eq!(shown.map(|error| error.code), expected);
    }
}

/// The person's sign-out beside the part that the store refused.
fn refused_sign_out() -> SessionStatus {
    SessionStatus {
        sign_out_error: Some(SessionError::StoreLocked),
        ..status(SessionState::StoreLocked, NAME)
    }
}

/// A host with one attempt of the session part, which the test ends.
struct Attempt {
    host: ManagedHost,
    session: Arc<Mutex<SessionStatus>>,
    outcome: mpsc::Sender<PartTransition>,
    reporter: mpsc::Receiver<PartReporter>,
    /// The code of each failure of the session part.
    failures: mpsc::Receiver<HostErrorCode>,
}

impl Attempt {
    fn start() -> Self {
        let mut followed = Followed::new();
        let (outcome, outcomes) = mpsc::channel::<PartTransition>();
        let outcomes = Mutex::new(outcomes);
        let (accepted, reporter) = mpsc::channel();
        followed.host.set_background_launcher(move |part, _| {
            if part != Part::Session {
                return LaunchedPart::new(PartTransition::from_state(PartState::Inactive));
            }
            let outcome = outcomes
                .lock()
                .expect("outcomes")
                .recv_timeout(Duration::from_secs(5))
                .expect("outcome");
            let accepted = accepted.clone();
            LaunchedPart::new(outcome).on_accepted(move |reporter| {
                let _ = accepted.send(reporter);
            })
        });
        followed.host.start_parts();
        let (failed, failures) = mpsc::channel();
        let host = ManagedHost::with_event_sink(followed.host, move |event| {
            if let HostEventPayload::Parts(parts) = &event.payload
                && let Some(error) = parts.part_errors.get(&Part::Session)
            {
                let _ = failed.send(error.code);
            }
            Ok(())
        });
        Self {
            host,
            session: followed.session,
            outcome,
            reporter,
            failures,
        }
    }

    fn change(&self, status: SessionStatus) {
        *self.session.lock().expect("status") = status;
        self.host
            .with_state(HostState::sync_session)
            .expect("followed session");
    }

    fn failure(&self) -> HostErrorCode {
        self.failures
            .recv_timeout(Duration::from_secs(5))
            .expect("a failure")
    }
}

const fn profile_in_use() -> HostError {
    HostError::simple(HostErrorCode::ProfileInUse, true)
}

#[test]
fn a_refused_sign_out_outranks_why_a_start_beside_it_failed() {
    let attempt = Attempt::start();
    attempt.change(refused_sign_out());
    attempt
        .outcome
        .send(PartTransition::failed(profile_in_use()))
        .expect("running start");
    assert_eq!(attempt.failure(), HostErrorCode::CredentialStoreLocked);
}

#[test]
fn a_refused_sign_out_outranks_why_a_running_part_failed() {
    let attempt = Attempt::start();
    attempt
        .outcome
        .send(PartTransition::from_state(PartState::Ready))
        .expect("running start");
    let reporter = attempt
        .reporter
        .recv_timeout(Duration::from_secs(5))
        .expect("accepted attempt");
    attempt.change(refused_sign_out());
    reporter.fail(profile_in_use());
    assert_eq!(attempt.failure(), HostErrorCode::CredentialStoreLocked);
}

#[test]
fn a_very_long_name_still_reaches_the_window() {
    let mut followed = Followed::new();
    followed.change(status(
        SessionState::Online,
        &"\u{e9}".repeat(MAX_PAYLOAD_BYTES),
    ));
    let sent = serde_json::to_string(&followed.read()).expect("snapshot");
    assert!(sent.len() < MAX_PAYLOAD_BYTES);
}

#[test]
fn every_session_command_checks_the_caller_and_the_payload() {
    let nothing = serde_json::json!({});
    let login = serde_json::json!({ "id": Uuid::from_u128(3) });
    for (command, accepted) in [
        ("session_snapshot", &nothing),
        ("session_sign_out", &nothing),
        ("session_start_login", &nothing),
        ("session_cancel_login", &login),
    ] {
        let mut host = HostState::default();
        let body = InvokeBody::Json(accepted.clone());
        assert!(
            host.dispatch_invoke_body(&main_frame(), command, &body)
                .is_ok()
        );
        let denied = host
            .dispatch_invoke_body(&subframe(), command, &body)
            .expect_err("a frame inside the page");
        assert_eq!(denied.code, HostErrorCode::SubframeDenied);
        let mut extra = accepted.clone();
        extra["person"] = serde_json::json!("somebody");
        let rejected = host
            .dispatch_invoke_body(&main_frame(), command, &InvokeBody::Json(extra))
            .expect_err("an extra field");
        assert_eq!(rejected.code, HostErrorCode::InvalidPayload);
    }
}

fn login(status: LoginStatus) -> Login {
    let id = serde_json::json!(Uuid::from_u128(3));
    Login {
        id: serde_json::from_value(id).expect("an ID"),
        expires_at: 1_800_000_600_000,
        status,
    }
}

#[test]
fn every_change_of_a_browser_sign_in_is_one_event_without_its_id() {
    let mut followed = Followed::new();
    for status in [
        LoginStatus::Waiting,
        LoginStatus::Waiting,
        LoginStatus::Finishing,
        LoginStatus::ConnectionFailed,
    ] {
        followed.change(SessionStatus {
            login: Some(login(status)),
            ..SessionStatus::default()
        });
    }
    let shown = followed.read();
    assert_eq!((shown.seq, shown.state), (3, SessionState::SignedOut));
    let shown = shown.login.expect("the browser sign-in");
    assert_eq!(shown.status, LoginStatus::ConnectionFailed);
    assert_eq!(shown.expires_at, 1_800_000_600_000);
    let events = serde_json::to_string(&followed.host.drain_events()).expect("events");
    assert!(!events.contains(&Uuid::from_u128(3).to_string()));
}

#[test]
fn only_a_session_without_a_person_shows_a_browser_sign_in() {
    for (state, is_shown) in [
        (SessionState::SignedOut, true),
        (SessionState::Rejected, true),
        (SessionState::Refreshing, false),
        (SessionState::Online, false),
        (SessionState::OfflineKnown, false),
        (SessionState::StoreLocked, false),
    ] {
        let mut followed = Followed::new();
        followed.change(SessionStatus {
            login: Some(login(LoginStatus::Waiting)),
            ..status(state, NAME)
        });
        assert_eq!(followed.read().login.is_some(), is_shown, "{state:?}");
    }
}

#[test]
fn a_signed_out_status_never_shows_a_person() {
    let mut followed = Followed::new();
    followed.change(status(SessionState::SignedOut, NAME));
    assert!(followed.read().identity.is_none());
    let host = ManagedHost::new(followed.host);
    assert!(
        host.with_state(|state| Ok(state.session_snapshot().identity.is_none()))
            .expect("state")
    );
}

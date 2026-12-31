//! One session that renews, survives failures, and ends for good.

use std::path::Path;
use std::process::Command;
use std::sync::Arc;
use std::time::{Duration, Instant};

use avandar_desktop::host::{HostErrorCode, PartState};
use avandar_desktop::profile::Profile;
use avandar_desktop::session::{
    self, RefreshReason, SessionError, SessionLimits, SessionState, SessionStatus, StoredSession,
};
use avandar_desktop::signals::{SignalBus, SignalKind};
use avandar_desktop::window::DEFAULT_CLEANUP_TIMEOUT;
use futures_util::future::join_all;
use uuid::Uuid;
use wiremock::ResponseTemplate;

#[path = "session_actor/event_order.rs"]
mod event_order;
#[path = "session_actor/quitting.rs"]
mod quitting;
#[path = "session_actor/recorded_sign_out.rs"]
mod recorded_sign_out;
#[path = "session_actor/rejected_session.rs"]
mod rejected_session;
#[path = "session_actor/renewal.rs"]
mod renewal;
#[path = "session_support/mod.rs"]
mod session_support;
#[path = "session_actor/sign_in.rs"]
mod sign_in;
#[path = "session_actor/sign_out.rs"]
mod sign_out;
#[path = "session_actor/store_failures.rs"]
mod store_failures;
#[path = "session_actor/support/mod.rs"]
mod support;

use support::{
    App, CODE, Computer, EMAIL, PASSWORD, PERSON, PERSON_NAME, SignInServer, VERIFIER, refused,
    until,
};

// The driver build embeds the same file.
include!("../../scripts/driver/fixtures/session_sign_in.rs");

type State = SessionState;

async fn renew_twice_with_a_locked_store(computer: &Computer, server: &SignInServer) -> App {
    let app = computer.start_settled(server).await;
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(State::Online)
    );
    assert_eq!(app.part(), PartState::Ready);
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Err(SessionError::StoreLocked)
    );
    assert_eq!(
        server.renewals().len(),
        2,
        "the stored token lost its last successor"
    );
    assert!(app.failed().await.retryable);
    let status = app.session.state();
    assert_eq!(status.state, State::StoreLocked);
    assert_eq!(status.identity.expect("known person").person, PERSON);
    app
}

fn sign_in_page() -> ResponseTemplate {
    ResponseTemplate::new(200).set_body_string("<html>Sign in to this network</html>")
}

fn assert_no_marker_on_disk(folder: &Path) {
    for entry in std::fs::read_dir(folder).expect("folder") {
        let entry = entry.expect("entry");
        let name = entry.file_name().to_string_lossy().into_owned();
        assert!(!name.contains("MARKER") && !name.contains("Marker"));
        if entry.file_type().expect("type").is_dir() {
            assert_no_marker_on_disk(&entry.path());
        } else {
            let bytes = std::fs::read(entry.path()).expect("file");
            let text = String::from_utf8_lossy(&bytes);
            assert!(!text.contains("MARKER") && !text.contains("Marker"));
        }
    }
}

#[tokio::test]
async fn no_token_or_name_reaches_the_window_the_diagnostics_or_the_disk() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start_settled(&server).await;
    app.session
        .sign_in(CODE, VERIFIER)
        .await
        .expect("signed in");
    app.session
        .refresh(RefreshReason::Work)
        .await
        .expect("renewed");
    let shown = format!("{:?}", app.session.state());
    assert!(!shown.contains("MARKER") && !shown.contains("Marker"));
    assert_no_marker_on_disk(&computer.folder());
    app.session.sign_out().await.expect("signed out");
    assert_no_marker_on_disk(&computer.folder());
    let visible = app.visible_text();
    assert!(!visible.contains("MARKER") && !visible.contains("Marker"));
    assert!(!visible.contains(&PERSON.to_string()));
}

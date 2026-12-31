//! The order in which the window hears of the session and of its part, also
//! when the host does something else in between.

use std::thread::sleep;
use std::time::{Duration, Instant};

use avandar_desktop::host::{HostState, Part, PartState};
use avandar_desktop::session::{RefreshReason, SessionError, SessionState as State};

use super::support::{App, Computer, SignInServer};

/// Runs `release` while the test holds the host, so that the session part
/// cannot report the failure that follows. Then does what any other change of
/// the session makes the host do, and has another part report its state.
fn fail_while_the_host_is_busy(app: &App, release: impl FnOnce()) {
    app.host
        .with_state(|state: &mut HostState| {
            release();
            let deadline = Instant::now() + Duration::from_secs(5);
            while app.session.state().state != State::StoreLocked {
                assert!(Instant::now() < deadline, "the store never locked");
                sleep(Duration::from_millis(5));
            }
            state.sync_session()?;
            state.set_part_state(Part::Database, PartState::Ready)?;
            Ok(())
        })
        .expect("host");
}

#[tokio::test]
async fn a_failed_start_keeps_its_state_until_the_part_reports_it() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    computer.store.fail_with(Some(SessionError::StoreLocked));
    let paused = computer.store.pause_next_call();
    let app = computer.start(&server);
    paused.entered().await;

    fail_while_the_host_is_busy(&app, || paused.resume());

    app.failed().await;
    app.assert_failure_was_shown_with(State::StoreLocked);
}

#[tokio::test]
async fn a_later_failure_keeps_its_state_until_the_part_reports_it() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    // This renewal cannot be saved, so the next one saves it first.
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(State::Online)
    );
    let paused = computer.store.pause_next_call();
    let session = app.session.clone();
    let renewal = tokio::spawn(async move { session.refresh(RefreshReason::Work).await });
    paused.entered().await;

    fail_while_the_host_is_busy(&app, || paused.resume());

    assert_eq!(
        renewal.await.expect("renewal"),
        Err(SessionError::StoreLocked)
    );
    app.failed().await;
    app.assert_failure_was_shown_with(State::StoreLocked);
}

#[tokio::test]
async fn another_part_may_report_after_the_session_part_failed() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    computer.store.fail_with(Some(SessionError::StoreLocked));
    let app = computer.start_settled(&server).await;

    app.host
        .with_state(|state| state.set_part_state(Part::Database, PartState::Ready))
        .expect("host");
    // Sends what is queued to the window.
    app.host.follow_session(&app.session);
    app.assert_failure_was_shown_with(State::StoreLocked);
}

//! Renewing a session: one renewal at a time, offline and after signals.

use super::*;

struct Burst {
    refreshes: usize,
}

/// Lets `count` callers ask for a renewal while the first one runs.
async fn burst(count: usize) -> Burst {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let running = server.pause_next_request();
    let app = computer.start(&server);
    app.wait_until_part_settled().await;
    let callers = join_all((0..count).map(|_| app.session.refresh(RefreshReason::Work)));
    // Each caller has asked before the paused reply arrives.
    let (results, ()) = tokio::join!(callers, async { running.resume() });
    let refreshes = server.renewals().len();
    if refreshes == 1 {
        assert!(results.iter().all(|result| *result == Ok(State::Online)));
    }
    app.quit();
    Burst { refreshes }
}

#[tokio::test]
async fn twenty_waiters_cause_one_renewal() {
    assert_eq!(burst(20).await.refreshes, 1);
}

async fn proxy_failure() -> (SessionStatus, StoredSession) {
    let server = SignInServer::start().await;
    server.answer_renewals(Some(sign_in_page()));
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let status = app.session.state();
    app.quit();
    (status, server.earlier_session())
}

#[tokio::test]
async fn a_proxy_failure_preserves_the_offline_identity() {
    let (status, stored) = proxy_failure().await;
    assert_eq!(status.state, State::OfflineKnown);
    assert_eq!(status.identity, Some(stored.identity));
}

#[tokio::test]
async fn a_connection_failure_keeps_the_person_and_the_token() {
    let slow = ResponseTemplate::new(200).set_delay(Duration::from_secs(2));
    let failing = ResponseTemplate::new(500)
        .set_body_json(serde_json::json!({ "error_code": "unexpected_failure" }));
    for (reply, expected) in [
        (Some(sign_in_page()), SessionError::Proxy),
        (Some(ResponseTemplate::new(502)), SessionError::Server),
        (Some(failing), SessionError::Server),
        (Some(slow), SessionError::Timeout),
        (None, SessionError::Network),
    ] {
        let mut server = SignInServer::start().await;
        let computer = Computer::with_session(&server);
        let app = computer.start_settled(&server).await;
        let saved = computer.store.entry().expect("renewed session");
        if reply.is_some() {
            server.answer_renewals(reply);
        } else {
            server.disconnect().await;
        }
        assert_eq!(
            app.session.refresh(RefreshReason::Work).await,
            Err(expected)
        );
        let status = app.session.state();
        assert_eq!(status.state, State::OfflineKnown, "{expected}");
        assert_eq!(status.identity.as_ref(), Some(&saved.identity));
        assert_eq!(computer.store.entry(), Some(saved));
        assert_eq!(app.part(), PartState::Ready);
        app.quit();
    }
}

#[tokio::test]
async fn an_unfinished_renewal_repeats_itself_with_the_same_token() {
    let server = SignInServer::start().await;
    server.answer_renewals(Some(ResponseTemplate::new(503)));
    let mut computer = Computer::with_session(&server);
    computer.limits.first_retry = Duration::from_millis(1);
    let app = computer.start(&server);
    until("two repeats", || server.renewals().len() > 2).await;
    server.answer_renewals(None);
    until("the session is back", || app.state() == State::Online).await;
    let renewals = server.renewals();
    assert!(renewals.iter().all(|token| *token == renewals[0]));
}

#[tokio::test]
async fn wake_and_reconnect_renew_the_session() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    for (count, kind) in [(2, SignalKind::Wake), (3, SignalKind::Network)] {
        app.signals.record_now(kind);
        until("a renewal", || server.renewals().len() == count).await;
        // A signal during a renewal would share it instead of starting one.
        app.wait_until_settled().await;
    }
}

#[tokio::test]
async fn every_renewal_shows_that_it_runs_and_when_it_ended() {
    let mut server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let first = app.shown().identity.expect("the person").last_check;
    assert_ne!(first, server.earlier_session().identity.last_check);
    tokio::time::sleep(Duration::from_millis(5)).await;
    app.session
        .refresh(RefreshReason::Work)
        .await
        .expect("renewed");
    assert!(app.shown().identity.expect("the person").last_check > first);
    server.disconnect().await;
    app.session
        .refresh(RefreshReason::Work)
        .await
        .expect_err("no connection");
    assert_eq!(app.shown().state, State::OfflineKnown);
    assert_eq!(
        app.shown_states(),
        [
            State::Refreshing,
            State::Online,
            State::Refreshing,
            State::Online,
            State::Refreshing,
            State::OfflineKnown,
        ]
    );
    app.session.sign_out().await.expect("signed out");
    assert_eq!(app.shown().state, State::SignedOut);
    assert!(app.shown().identity.is_none());
}

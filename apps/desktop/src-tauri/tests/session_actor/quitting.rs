//! Quitting while a session ends on this computer or on the server.

use super::*;

#[tokio::test]
async fn quitting_waits_for_the_removal_of_a_shown_sign_out() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let removal = computer.store.pause_next_call();
    let (signed_out, ()) = tokio::join!(app.session.sign_out(), async {
        removal.entered().await;
        assert_eq!(app.session.state(), SessionStatus::default());
        let (has_waited, _) = app.quit_during(Duration::from_millis(100), || removal.resume());
        assert!(has_waited, "the app quit before the removal ended");
        assert_eq!(computer.store.entry(), None);
    });
    assert_eq!(signed_out, Ok(()));
    let restarted = computer.start_settled(&server).await;
    assert_eq!(restarted.state(), State::SignedOut);
}

#[tokio::test]
async fn quitting_waits_for_a_sign_out_request_that_is_on_its_way() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    // Longer than the pause, so that no time limit can end the wait for it.
    computer.request_limit = Duration::from_secs(60);
    let app = computer.start_settled(&server).await;
    let logout = server.pause_next_request();
    app.session.sign_out().await.expect("signed out");
    logout.entered().await;
    let (has_waited, _) = app.quit_during(Duration::from_millis(100), || logout.resume());
    assert!(has_waited, "the app quit before the server answered");
    assert_eq!(server.logouts().len(), 1);
}

#[tokio::test]
async fn quitting_does_not_wait_between_two_sign_out_requests() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.request_limit = Duration::from_secs(60);
    let app = computer.start_settled(&server).await;
    server.answer_logouts(Some(ResponseTemplate::new(503)));
    let logout = server.pause_next_request();
    app.session.sign_out().await.expect("signed out");
    logout.entered().await;
    let (_, elapsed) = app.quit_during(Duration::from_millis(100), || logout.resume());
    assert!(
        elapsed < DEFAULT_CLEANUP_TIMEOUT,
        "quitting waited for another request"
    );
}

#[tokio::test]
async fn quitting_ends_at_its_limit_when_the_server_never_answers_a_sign_out() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.request_limit = Duration::from_secs(60);
    let app = computer.start_settled(&server).await;
    let logout = server.pause_next_request();
    app.session.sign_out().await.expect("signed out");
    logout.entered().await;
    let started = Instant::now();
    app.quit();
    let elapsed = started.elapsed();
    assert!(elapsed >= DEFAULT_CLEANUP_TIMEOUT, "quitting did not wait");
    assert!(elapsed < DEFAULT_CLEANUP_TIMEOUT + Duration::from_millis(500));
    logout.resume();
}

#[tokio::test]
async fn quitting_waits_for_a_cancelled_code_exchange() {
    let server = SignInServer::start().await;
    let mut computer = Computer::new();
    // Longer than the pause, so that no time limit can end the wait for it.
    computer.request_limit = Duration::from_secs(60);
    let app = computer.start_settled(&server).await;
    let running = server.pause_next_request();
    let (_, ()) = tokio::join!(app.session.sign_in(CODE, VERIFIER), async {
        running.entered().await;
        app.session.sign_out().await.expect("signed out");
    });
    let (has_waited, _) = app.quit_during(Duration::from_millis(500), || running.resume());
    assert!(has_waited, "the app quit before the server answered");
    let bearer = format!("Bearer {}", server.newest_access_token());
    assert_eq!(server.logouts(), [("scope=local".to_owned(), bearer)]);
    assert_eq!(computer.store.entry(), None);
}

//! Signing out, on this computer and on the server.

use super::*;

/// Signs out while a renewal waits for its reply, and then lets it arrive.
async fn sign_out_race() -> State {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let running = server.pause_next_request();
    let (renewed, ()) = tokio::join!(app.session.refresh(RefreshReason::Work), async {
        running.entered().await;
        app.session.sign_out().await.expect("signed out");
        running.resume();
    });
    assert_eq!(renewed, Ok(State::SignedOut));
    until("the late reply", || server.renewals().len() == 2).await;
    // The answer to this request follows everything that came before it.
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(State::SignedOut)
    );
    assert_eq!(computer.store.entry(), None);
    assert_eq!(app.session.state().identity, None);
    app.state()
}

#[tokio::test]
async fn late_refresh_cannot_resurrect_a_signed_out_user() {
    assert_eq!(sign_out_race().await, State::SignedOut);
}

#[tokio::test]
async fn sign_out_waits_for_a_running_save() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let saving = computer.store.pause_next_call();
    let (_, signed_out) = tokio::join!(app.session.refresh(RefreshReason::Work), async {
        // The first store call of a renewal is the save of its result.
        saving.entered().await;
        let sign_out = app.session.sign_out();
        tokio::pin!(sign_out);
        assert!(
            tokio::time::timeout(Duration::from_millis(100), &mut sign_out)
                .await
                .is_err(),
            "the entry was removed beside a running save"
        );
        saving.resume();
        sign_out.await
    });
    assert_eq!(signed_out, Ok(()));
    assert_eq!(computer.store.entry(), None);
    assert_eq!(app.state(), State::SignedOut);
}

#[tokio::test]
async fn sign_out_ends_only_this_apps_session_on_the_server() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    // Longer than the pause, so that no time limit can end the wait for it.
    computer.request_limit = Duration::from_secs(60);
    let app = computer.start_settled(&server).await;
    let bearer = format!("Bearer {}", server.newest_access_token());
    let logout = server.pause_next_request();
    let removal = computer.store.pause_next_call();
    let (signed_out, ()) = tokio::join!(app.session.sign_out(), async {
        logout.entered().await;
        assert!(computer.sign_out_record().exists(), "the server came first");
        computer
            .open_profile(&server)
            .expect("closed profile")
            .close();
        removal.resume();
    });
    assert_eq!(signed_out, Ok(()));
    assert_eq!(computer.store.entry(), None);
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(server.logouts(), [], "sign-out waited for the server");
    logout.resume();
    until("the server hears of it", || !server.logouts().is_empty()).await;
    assert_eq!(server.logouts(), [("scope=local".to_owned(), bearer)]);
}

#[tokio::test]
async fn sign_out_without_a_working_access_token_renews_only_on_the_server() {
    for has_expired in [true, false] {
        let server = SignInServer::start().await;
        let mut computer = Computer::with_session(&server);
        computer.request_limit = Duration::from_secs(60);
        if has_expired {
            server.set_token_lifetime(0);
        } else {
            server.answer_renewals(Some(ResponseTemplate::new(503)));
        }
        let app = computer.start_settled(&server).await;
        server.set_token_lifetime(3600);
        server.answer_renewals(None);

        let request = server.pause_next_request();
        app.session.sign_out().await.expect("signed out");
        assert_eq!(computer.store.entry(), None);
        request.entered().await;
        request.resume();
        until("the server hears of it", || !server.logouts().is_empty()).await;
        let bearer = format!("Bearer {}", server.newest_access_token());
        assert_eq!(server.logouts(), [("scope=local".to_owned(), bearer)]);
        assert_eq!(server.renewals().len(), 2, "expired: {has_expired}");
        assert_eq!(computer.store.entry(), None);
    }
}

#[tokio::test]
async fn sign_out_needs_no_connection() {
    let mut server = SignInServer::start().await;
    server.disconnect().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    assert_eq!(app.state(), State::OfflineKnown);
    app.session.sign_out().await.expect("signed out");
    assert_eq!(computer.store.entry(), None);
    assert_eq!(app.session.state(), SessionStatus::default());
    app.quit();
    let restarted = computer.start_settled(&server).await;
    assert_eq!(restarted.state(), State::SignedOut);
}

#[tokio::test]
async fn a_sign_out_that_the_store_refuses_is_finished_by_the_retry() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(app.session.sign_out().await, Err(SessionError::StoreLocked));
    assert_eq!(
        app.failed().await.code,
        HostErrorCode::CredentialStoreLocked
    );
    assert_eq!(app.state(), State::StoreLocked);
    app.assert_failure_was_shown_with(State::StoreLocked);
    computer.store.fail_with(None);
    app.retry().await;
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(app.shown().state, State::SignedOut);
    assert_eq!(computer.store.entry(), None);
}

#[tokio::test]
async fn a_session_that_the_store_keeps_cannot_return_after_sign_out() {
    for refusal in [
        SessionError::StoreLocked,
        SessionError::StoreDenied {
            can_ask_again: false,
        },
    ] {
        let server = SignInServer::start().await;
        let computer = Computer::with_session(&server);
        let app = computer.start_settled(&server).await;
        computer.store.fail_with(Some(refusal));
        assert_eq!(app.session.sign_out().await, Err(refusal));
        until("the server hears of it", || !server.logouts().is_empty()).await;
        app.quit();

        computer.store.fail_with(None);
        assert!(computer.store.entry().is_some());
        let restarted = computer.start_settled(&server).await;
        assert_eq!(restarted.state(), State::SignedOut);
        assert_eq!(computer.store.entry(), None);
    }
}

#[tokio::test]
async fn a_sign_out_reaches_the_server_even_after_the_retry() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.limits.first_retry = Duration::from_millis(1);
    let app = computer.start_settled(&server).await;
    server.answer_logouts(Some(ResponseTemplate::new(503)));
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(app.session.sign_out().await, Err(SessionError::StoreLocked));
    app.failed().await;
    computer.store.fail_with(None);
    app.retry().await;
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(computer.store.entry(), None);
    server.answer_logouts(None);
    until("the server hears of it", || !server.logouts().is_empty()).await;
}

#[tokio::test]
async fn sign_out_while_the_profile_cannot_be_opened_makes_the_part_ready_again() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let other = computer.open_profile(&server).expect("other process");
    let app = computer.start_settled(&server).await;
    assert_eq!(app.part_error().code, HostErrorCode::ProfileInUse);
    assert_eq!(app.session.sign_out().await, Ok(()));
    app.assert_start_was_shown_with(State::SignedOut);
    app.part_settled().await;
    assert_eq!(app.part(), PartState::Ready);
    assert!(app.snapshot().part_errors.is_empty());
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(computer.store.entry(), None);
    until("the server hears of it", || !server.logouts().is_empty()).await;

    server.issue_to(Uuid::from_u128(8));
    assert_eq!(app.session.sign_in(CODE, VERIFIER).await, Ok(State::Online));
    other.close();
}

#[tokio::test]
async fn a_refused_sign_out_replaces_the_reason_why_the_part_failed() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let other = computer.open_profile(&server).expect("other process");
    let app = computer.start_settled(&server).await;
    assert_eq!(app.part_error().code, HostErrorCode::ProfileInUse);
    for (refusal, code, is_retryable) in [
        (
            SessionError::StoreDenied {
                can_ask_again: false,
            },
            HostErrorCode::CredentialAccessDenied,
            false,
        ),
        (
            SessionError::StoreLocked,
            HostErrorCode::CredentialStoreLocked,
            true,
        ),
    ] {
        computer.store.fail_with(Some(refusal));
        assert_eq!(app.session.sign_out().await, Err(refusal));
        let error = app.part_error();
        assert_eq!((error.code, error.retryable), (code, is_retryable));
        assert_eq!(app.shown().state, State::StoreLocked);
        app.assert_failure_was_shown_with(State::StoreLocked);
    }

    other.close();
    computer.store.fail_with(None);
    app.retry().await;
    assert_eq!(app.part(), PartState::Ready);
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(computer.store.entry(), None);
}

#[tokio::test]
async fn sign_out_after_a_store_failure_outlasts_the_retry() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = renew_twice_with_a_locked_store(&computer, &server).await;
    assert_eq!(app.session.sign_out().await, Err(SessionError::StoreLocked));
    let status = app.session.state();
    assert_eq!(status.state, State::StoreLocked);
    assert_eq!(status.identity.expect("known person").person, PERSON);
    until("the server hears of it", || !server.logouts().is_empty()).await;
    computer.store.fail_with(None);
    app.retry().await;
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(computer.store.entry(), None);
}

#[tokio::test]
async fn sign_out_cancels_a_sign_in_that_cannot_be_saved() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start_settled(&server).await;
    let saving = computer.store.pause_next_call();
    let (signed_in, signed_out) = tokio::join!(app.session.sign_in(CODE, VERIFIER), async {
        saving.entered().await;
        let (signed_out, ()) = tokio::join!(app.session.sign_out(), async {
            computer.store.fail_with(Some(SessionError::StoreLocked));
            saving.resume();
        });
        signed_out
    });
    assert_eq!(signed_in, Err(SessionError::StoreLocked));
    assert_eq!(signed_out, Err(SessionError::StoreLocked));
    until("the server hears of it", || !server.logouts().is_empty()).await;
    app.failed().await;
    computer.store.fail_with(None);
    app.retry().await;
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(computer.store.entry(), None);
}

#[tokio::test]
async fn quitting_waits_for_the_removal_of_a_shown_sign_out() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let removal = computer.store.pause_next_call();
    let (signed_out, ()) = tokio::join!(app.session.sign_out(), async {
        removal.entered().await;
        assert_eq!(app.session.state(), SessionStatus::default());
        std::thread::scope(|scope| {
            let quitting = scope.spawn(|| app.quit());
            std::thread::sleep(Duration::from_millis(100));
            let has_waited = !quitting.is_finished();
            removal.resume();
            quitting.join().expect("quit");
            assert!(has_waited, "the app quit before the removal ended");
            assert_eq!(computer.store.entry(), None);
        });
    });
    assert_eq!(signed_out, Ok(()));
    let restarted = computer.start_settled(&server).await;
    assert_eq!(restarted.state(), State::SignedOut);
}

#[tokio::test]
async fn an_open_password_prompt_does_not_delay_the_signed_out_state() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let prompt = computer.store.pause_next_call();
    let (signed_out, ()) = tokio::join!(app.session.sign_out(), async {
        prompt.entered().await;
        assert_eq!(app.session.state(), SessionStatus::default());
        computer
            .open_profile(&server)
            .expect("closed profile")
            .close();
        computer.store.fail_with(Some(SessionError::StoreLocked));
        prompt.resume();
    });
    assert_eq!(signed_out, Err(SessionError::StoreLocked));
    app.failed().await;
    assert_eq!(app.state(), State::StoreLocked);
}

/// Quits the app, and calls `resume` after `pause`. Returns whether quitting has
/// waited until then, and how long it took.
pub fn quit_during(app: &App, pause: Duration, resume: impl FnOnce()) -> (bool, Duration) {
    std::thread::scope(|scope| {
        let started = Instant::now();
        let quitting = scope.spawn(|| app.quit());
        std::thread::sleep(pause);
        let has_waited = !quitting.is_finished();
        resume();
        quitting.join().expect("quit");
        (has_waited, started.elapsed())
    })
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
    let (has_waited, _) = quit_during(&app, Duration::from_millis(100), || logout.resume());
    assert!(has_waited, "the app quit before the server answered");
    assert_eq!(server.logouts().len(), 1);
}

#[tokio::test]
async fn a_retry_does_not_wait_for_the_servers_answer_to_a_sign_out() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.request_limit = Duration::from_secs(60);
    let app = computer.start_settled(&server).await;
    let logout = server.pause_next_request();
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(app.session.sign_out().await, Err(SessionError::StoreLocked));
    logout.entered().await;
    app.failed().await;
    computer.store.fail_with(None);
    app.retry().await;
    assert_eq!(server.logouts(), [], "the retry waited for the server");
    assert_eq!(app.part(), PartState::Ready);
    assert_eq!(app.session.state(), SessionStatus::default());
    logout.resume();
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
    let (_, elapsed) = quit_during(&app, Duration::from_millis(100), || logout.resume());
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
async fn a_start_after_a_sign_out_opens_nobody() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.request_limit = Duration::from_secs(60);
    let app = computer.start_settled(&server).await;
    server.answer_logouts(Some(ResponseTemplate::new(503)));
    let logout = server.pause_next_request();
    app.session.sign_out().await.expect("signed out");
    logout.entered().await;
    logout.resume();
    app.quit();

    server.answer_logouts(None);
    let renewals = server.renewals();
    let restarted = computer.start_settled(&server).await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    assert_eq!(restarted.part(), PartState::Ready);
    // The answer to this request follows everything that came before it.
    assert_eq!(
        restarted.session.refresh(RefreshReason::Work).await,
        Ok(State::SignedOut)
    );
    assert_eq!(server.renewals(), renewals);
    assert_eq!(server.logouts(), []);
}

#[tokio::test]
async fn sign_out_requests_are_at_most_thirty_seconds_apart() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.request_limit = Duration::from_secs(60);
    let app = computer.start_settled(&server).await;
    server.answer_logouts(Some(ResponseTemplate::new(503)));
    let first = server.pause_next_request();
    app.session.sign_out().await.expect("signed out");
    first.entered().await;
    let second = server.pause_next_request();
    first.resume();
    // The first pause of these tests is an hour, so the app now makes its
    // longest one. The wait for the second request adds a few seconds.
    tokio::time::sleep(Duration::from_secs(28)).await;
    second.entered().await;
    second.resume();
}

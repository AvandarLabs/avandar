//! A credential store or a profile that the app cannot use.

use super::*;

#[tokio::test]
async fn a_store_that_cannot_be_read_never_looks_signed_out() {
    for (failure, code, is_retryable) in [
        (
            SessionError::StoreLocked,
            HostErrorCode::CredentialStoreLocked,
            true,
        ),
        (
            SessionError::StoreUnavailable,
            HostErrorCode::StorageUnavailable,
            true,
        ),
        (
            SessionError::StoreDenied {
                can_ask_again: true,
            },
            HostErrorCode::CredentialAccessDenied,
            true,
        ),
        (
            SessionError::StoreDenied {
                can_ask_again: false,
            },
            HostErrorCode::CredentialAccessDenied,
            false,
        ),
    ] {
        let server = SignInServer::start().await;
        let computer = Computer::with_session(&server);
        computer.store.fail_with(Some(failure));
        let app = computer.start_settled(&server).await;
        assert_eq!(app.part_error().code, code, "{failure:?}");
        assert_eq!(app.part_error().retryable, is_retryable, "{failure:?}");
        assert_eq!(app.state(), State::StoreLocked, "{failure:?}");
        assert_eq!(app.shown().state, State::StoreLocked, "{failure:?}");
        app.assert_failure_was_shown_with(State::StoreLocked);
        assert_eq!(
            app.session.refresh(RefreshReason::Work).await,
            Err(SessionError::NotRunning)
        );
        assert!(server.renewals().is_empty());
        if is_retryable {
            computer.store.fail_with(None);
            app.retry().await;
            assert_eq!(app.part(), PartState::Ready);
            assert_eq!(app.state(), State::Online);
            let shown = app.shown();
            assert_eq!(shown.state, State::Online);
            let identity = shown.identity.expect("the same person");
            assert_eq!(
                (identity.person, identity.name.as_str()),
                (PERSON, PERSON_NAME)
            );
        }
    }
}

#[tokio::test]
async fn a_store_that_cannot_be_opened_never_looks_signed_out() {
    let app = App::start(
        Err(SessionError::StoreUnavailable),
        Arc::new(SignalBus::default()),
    );
    app.wait_until_part_settled().await;
    assert_eq!(app.part_error().code, HostErrorCode::StorageUnavailable);
    assert_eq!(app.shown().state, State::StoreLocked);
    assert_eq!(
        app.session.sign_out().await,
        Err(SessionError::StoreUnavailable)
    );
}

#[tokio::test]
async fn an_open_password_prompt_blocks_neither_the_host_nor_quit() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let prompt = computer.store.pause_next_call();
    let app = computer.start(&server);
    prompt.entered().await;
    until("the other parts settle", || {
        let parts = app.snapshot().parts;
        parts.database == PartState::Inactive && parts.query == PartState::Inactive
    })
    .await;
    assert_eq!(app.part(), PartState::Starting);
    let started = Instant::now();
    app.quit();
    assert!(started.elapsed() < DEFAULT_CLEANUP_TIMEOUT + Duration::from_millis(500));
    assert_eq!(app.part(), PartState::Inactive);
    prompt.resume();
}

#[tokio::test]
async fn an_unanswered_password_prompt_fails_the_part_and_can_be_retried() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.limits.store_wait = Duration::from_millis(100);
    let prompt = computer.store.pause_next_call();
    let app = computer.start_settled(&server).await;
    assert!(app.part_error().retryable);
    assert_eq!(app.state(), State::StoreLocked);
    // A retry beside the open prompt must not touch the store.
    app.retry().await;
    assert_eq!(app.state(), State::StoreLocked);
    prompt.resume();
    app.retry().await;
    assert_eq!(app.state(), State::Online);
}

#[tokio::test]
async fn an_unsaved_renewal_is_saved_after_the_pause_without_another_renewal() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.limits.first_retry = Duration::from_millis(1);
    let app = computer.start_settled(&server).await;
    computer.store.fail_with(Some(SessionError::StoreLocked));
    let second_save = computer.store.pause_call_after(1);
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(State::Online)
    );
    second_save.entered().await;
    let is_saved = || {
        let stored = computer.store.entry().expect("stored session");
        stored.refresh_token.expose() == server.newest_refresh_token()
    };
    assert!(!is_saved(), "the store has refused it");
    computer.store.fail_with(None);
    second_save.resume();
    until("the renewed session is saved", is_saved).await;
    assert_eq!(server.renewals().len(), 2, "the session was renewed again");
    assert_eq!(
        app.shown_states(),
        [
            State::Refreshing,
            State::Online,
            State::Refreshing,
            State::Online,
        ]
    );
    assert_eq!(app.part(), PartState::Ready);
}

#[tokio::test]
async fn an_unsaved_renewal_that_the_store_refuses_again_fails_the_part() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.limits.first_retry = Duration::from_millis(1);
    let app = computer.start_settled(&server).await;
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(State::Online)
    );
    let error = app.failed().await;
    assert_eq!(error.code, HostErrorCode::CredentialStoreLocked);
    assert!(error.retryable);
    let status = app.session.state();
    assert_eq!(status.state, State::StoreLocked);
    assert_eq!(status.identity.expect("known person").person, PERSON);
    app.assert_failure_was_shown_with(State::StoreLocked);
    assert_eq!(server.renewals().len(), 2, "the session was renewed again");

    computer.store.fail_with(None);
    app.retry().await;
    assert_eq!(app.state(), State::Online);
}

#[tokio::test]
async fn a_wish_for_renewal_does_not_wait_until_an_earlier_renewal_is_saved() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.limits.first_retry = Duration::from_millis(1);
    let app = computer.start_settled(&server).await;
    computer.store.fail_with(Some(SessionError::StoreLocked));
    let second_save = computer.store.pause_call_after(1);
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(State::Online)
    );
    second_save.entered().await;
    computer.store.fail_with(None);
    assert_eq!(app.state(), State::Online);
    let (renewed, ()) = tokio::join!(app.session.refresh(RefreshReason::Work), async {
        until("the renewal begins", || app.state() == State::Refreshing).await;
        second_save.resume();
    });
    assert_eq!(renewed, Ok(State::Online));
    assert_eq!(server.renewals().len(), 3);
}

/// Tries to open the person's profile in a second process.
fn opens_in_another_process(computer: &Computer, server: &SignInServer) -> bool {
    let child = Command::new(std::env::current_exe().expect("test executable"))
        .args([
            "--ignored",
            "--exact",
            "store_failures::second_process",
            "--nocapture",
        ])
        .env("AVANDAR_TEST_PROFILES", computer.profiles())
        .env("AVANDAR_TEST_PROJECT", server.project().to_string())
        .output()
        .expect("second process");
    assert!(child.status.success(), "the second process must run");
    let output = String::from_utf8_lossy(&child.stdout).into_owned();
    assert!(output.contains("opened") != output.contains("ProfileInUse"));
    output.contains("opened")
}

#[test]
#[ignore = "subprocess fixture"]
fn second_process() {
    let profiles = std::env::var_os("AVANDAR_TEST_PROFILES").expect("profiles");
    let project = std::env::var("AVANDAR_TEST_PROJECT").expect("project");
    let project = project.parse().expect("project ID");
    match Profile::open(Path::new(&profiles), project, PERSON) {
        Ok(_) => println!("opened"),
        Err(error) => println!("{:?}", error.code),
    }
}

#[tokio::test]
async fn one_process_holds_the_profile_until_sign_out() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let other = computer.open_profile(&server).expect("other process");
    let app = computer.start_settled(&server).await;
    let error = app.part_error();
    assert_eq!(error.code, HostErrorCode::ProfileInUse);
    assert!(error.retryable);
    let status = app.session.state();
    assert_eq!(status.state, State::OfflineKnown);
    assert_eq!(status.identity.expect("known person").person, PERSON);
    assert!(server.renewals().is_empty());

    other.close();
    app.retry().await;
    assert_eq!(app.state(), State::Online);
    assert!(!opens_in_another_process(&computer, &server));

    app.session.sign_out().await.expect("signed out");
    assert!(opens_in_another_process(&computer, &server));
    assert_eq!(app.part(), PartState::Ready);
}

#[tokio::test]
async fn a_build_without_settings_offers_no_retry() {
    let app = App::start(
        Err(SessionError::SessionNotConfigured),
        Arc::new(SignalBus::default()),
    );
    app.wait_until_settled().await;
    assert_eq!(app.part_error().code, HostErrorCode::SessionNotConfigured);
    assert!(!app.part_error().retryable);
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(app.shown().state, State::SignedOut);
    assert_eq!(
        app.session.sign_in(CODE, VERIFIER).await,
        Err(SessionError::NotRunning)
    );
}

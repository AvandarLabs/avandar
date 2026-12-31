//! Sessions that the server rejects or that cannot be saved.

use super::*;

#[tokio::test]
async fn a_rejected_session_leads_to_sign_in_also_after_a_restart() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    server.answer_renewals(Some(refused()));
    for _ in 0..2 {
        assert_eq!(
            app.session.refresh(RefreshReason::Work).await,
            Err(SessionError::Rejected)
        );
    }
    let status = app.session.state();
    assert_eq!(status.state, State::Rejected);
    assert_eq!(status.identity.expect("known person").person, PERSON);
    assert_eq!(app.part(), PartState::Ready);
    assert_eq!(computer.store.entry(), None);
    computer
        .open_profile(&server)
        .expect("closed profile")
        .close();
    assert_eq!(server.renewals().len(), 2, "an ended session was renewed");

    app.quit();
    let restarted = computer.start_settled(&server).await;
    assert_eq!(restarted.state(), State::SignedOut);
}

#[tokio::test]
async fn a_rejected_session_that_the_store_keeps_is_removed_later() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.limits.first_retry = Duration::from_millis(1);
    let app = computer.start_settled(&server).await;
    server.answer_renewals(Some(refused()));
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Err(SessionError::Rejected)
    );
    assert!(computer.store.entry().is_some());
    computer.store.fail_with(None);
    until("the entry is removed", || computer.store.entry().is_none()).await;
    assert_eq!(app.state(), State::Rejected);
    assert_eq!(app.part(), PartState::Ready);
}

#[tokio::test]
async fn a_denied_removal_is_left_to_the_person() {
    for can_ask_again in [true, false] {
        let server = SignInServer::start().await;
        let mut computer = Computer::with_session(&server);
        computer.limits.first_retry = Duration::from_millis(1);
        let app = computer.start_settled(&server).await;
        server.answer_renewals(Some(refused()));
        computer
            .store
            .fail_with(Some(SessionError::StoreDenied { can_ask_again }));
        let ask = || app.session.refresh(RefreshReason::Work);
        assert_eq!(ask().await, Err(SessionError::Rejected));
        let calls = computer.store.calls();
        assert_eq!(ask().await, Err(SessionError::Rejected));
        // Many times the pause before a repeat.
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert_eq!(ask().await, Err(SessionError::Rejected));
        assert_eq!(computer.store.calls(), calls, "{can_ask_again}");

        computer.store.fail_with(None);
        app.session.sign_out().await.expect("signed out");
        assert_eq!(computer.store.entry(), None);
    }
}

#[tokio::test]
async fn a_password_prompt_that_is_cancelled_late_does_not_come_back() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    computer.limits.first_retry = Duration::from_millis(1);
    computer.limits.store_wait = Duration::from_millis(200);
    let app = computer.start_settled(&server).await;
    server.answer_renewals(Some(refused()));
    let prompt = computer.store.pause_next_call();
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Err(SessionError::Rejected)
    );
    prompt.entered().await;
    let calls = computer.store.calls();
    computer.store.fail_with(Some(SessionError::StoreDenied {
        can_ask_again: true,
    }));
    prompt.resume();
    tokio::time::sleep(Duration::from_millis(100)).await;
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Err(SessionError::Rejected)
    );
    assert_eq!(computer.store.calls(), calls);
    assert!(computer.store.entry().is_some());
}

#[tokio::test]
async fn a_session_of_somebody_else_is_never_saved() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    server.issue_to(Uuid::from_u128(8));
    let app = computer.start_settled(&server).await;
    let status = app.session.state();
    assert_eq!(status.state, State::OfflineKnown);
    assert_eq!(status.identity.expect("known person").person, PERSON);
    assert_eq!(computer.store.entry(), Some(server.earlier_session()));
}

#[tokio::test]
async fn an_identity_of_another_project_counts_as_signed_out() {
    let server = SignInServer::start().await;
    let other = SignInServer::start().await;
    let computer = Computer::with_session(&other);
    let app = computer.start_settled(&server).await;
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(app.part(), PartState::Ready);
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(State::SignedOut)
    );
    assert!(server.renewals().is_empty() && other.renewals().is_empty());
    assert!(!computer.profiles().exists(), "a profile was opened");
}

/// Renews twice while the credential store stays locked.

#[tokio::test]
async fn an_unsaved_session_is_saved_before_the_next_renewal() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = renew_twice_with_a_locked_store(&computer, &server).await;
    let unsaved = server.newest_refresh_token();
    computer.store.fail_with(None);
    app.retry().await;
    assert_eq!(app.state(), State::Online);
    assert_eq!(server.renewals().last(), Some(&unsaved));
    let stored = computer.store.entry().expect("stored session");
    assert_eq!(stored.refresh_token.expose(), server.newest_refresh_token());
}

#[tokio::test]
async fn a_restart_after_an_unsaved_session_still_renews() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = renew_twice_with_a_locked_store(&computer, &server).await;
    app.quit();
    assert_eq!(server.logouts(), []);
    computer.store.fail_with(None);
    let restarted = computer.start_settled(&server).await;
    assert_eq!(restarted.state(), State::Online);
}

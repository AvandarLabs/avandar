//! A sign-out that this computer remembers until the stored session is gone.

use std::fs;
use std::time::Duration;

use avandar_desktop::host::{HostErrorCode, PartState};
use avandar_desktop::session::{RefreshReason, SessionError, SessionState, SessionStatus};

use super::support::{
    App, CODE, Computer, PERSON, PERSON_NAME, SignInServer, VERIFIER, refused, until,
};

type State = SessionState;

/// Starts the app again. It must finish the sign-out before anything else.
///
/// Another process holds the person's profile meanwhile, so the session part
/// would fail if it opened that profile.
pub async fn assert_restart_ends_signed_out(computer: &Computer, server: &SignInServer) {
    let record = computer.sign_out_record();
    let recorded_bytes = fs::metadata(&record).map(|file| file.len()).ok();
    let other = computer.open_profile(server).expect("closed profile");
    let restarted = computer.start_settled(server).await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    assert_eq!(restarted.part(), PartState::Ready);
    let shown = restarted.shown_states();
    assert!(
        shown.iter().all(|state| *state == State::SignedOut),
        "the person was reported: {shown:?}"
    );
    assert_eq!(computer.store.entry(), None);
    assert_eq!(recorded_bytes, Some(0), "the record is an empty file");
    assert!(!record.exists(), "the record outlived the entry");
    restarted.quit();
    other.close();
}

#[tokio::test]
async fn a_sign_out_that_the_store_refuses_ends_after_a_restart() {
    for is_online in [true, false] {
        let mut server = SignInServer::start().await;
        let computer = Computer::with_session(&server);
        let app = computer.start_settled(&server).await;
        if !is_online {
            server.disconnect().await;
        }
        computer.store.fail_with(Some(SessionError::StoreLocked));
        assert_eq!(app.session.sign_out().await, Err(SessionError::StoreLocked));
        app.failed().await;
        app.quit();
        computer.store.fail_with(None);
        assert_restart_ends_signed_out(&computer, &server).await;
    }
}

#[tokio::test]
async fn a_sign_out_that_the_store_never_answers_ends_after_a_restart() {
    for is_online in [true, false] {
        let mut server = SignInServer::start().await;
        let mut computer = Computer::with_session(&server);
        let app = computer.start_settled(&server).await;
        if !is_online {
            server.disconnect().await;
        }
        let prompt = computer.store.pause_next_call();
        let signing_out = app.session.sign_out();
        tokio::pin!(signing_out);
        tokio::select! {
            _ = &mut signing_out => panic!("the store has not answered"),
            () = prompt.entered() => {}
        }
        app.quit();
        computer.abandon_store_calls();
        prompt.resume();
        assert_eq!(signing_out.await, Err(SessionError::StoreLocked));
        assert_restart_ends_signed_out(&computer, &server).await;
    }
}

#[tokio::test]
async fn a_sign_out_during_the_start_ends_after_a_restart() {
    for is_online in [true, false] {
        let mut server = SignInServer::start().await;
        let mut computer = Computer::with_session(&server);
        if !is_online {
            server.disconnect().await;
        }
        let prompt = computer.store.pause_next_call();
        let app = computer.start(&server);
        prompt.entered().await;
        assert_eq!(app.part(), PartState::Starting);
        let record = computer.sign_out_record();
        let signing_out = app.session.sign_out();
        tokio::pin!(signing_out);
        tokio::select! {
            _ = &mut signing_out => panic!("the part has not started"),
            () = until("the sign-out is recorded", || record.exists()) => {}
        }
        app.quit();
        computer.abandon_store_calls();
        prompt.resume();
        assert_eq!(signing_out.await, Err(SessionError::StoreLocked));
        assert_restart_ends_signed_out(&computer, &server).await;
    }
}

#[tokio::test]
async fn a_sign_out_without_an_actor_ends_after_a_restart() {
    for is_online in [true, false] {
        let mut server = SignInServer::start().await;
        let computer = Computer::with_session(&server);
        if !is_online {
            server.disconnect().await;
        }
        let other = computer.open_profile(&server).expect("other process");
        let app = computer.start_settled(&server).await;
        assert_eq!(app.part_error().code, HostErrorCode::ProfileInUse);
        computer.store.fail_with(Some(SessionError::StoreLocked));
        assert_eq!(app.session.sign_out().await, Err(SessionError::StoreLocked));
        app.quit();
        other.close();
        computer.store.fail_with(None);
        assert_restart_ends_signed_out(&computer, &server).await;
    }
}

#[tokio::test]
async fn a_sign_out_from_a_locked_store_ends_when_the_store_is_unlocked() {
    for has_restarted in [true, false] {
        let server = SignInServer::start().await;
        let computer = Computer::with_session(&server);
        computer.store.fail_with(Some(SessionError::StoreLocked));
        let mut app = computer.start_settled(&server).await;
        assert_eq!(app.session.sign_out().await, Err(SessionError::StoreLocked));
        if has_restarted {
            app.quit();
            app = computer.start_settled(&server).await;
        }
        let error = app.part_error();
        assert_eq!(error.code, HostErrorCode::CredentialStoreLocked);
        assert!(error.retryable);
        let status = app.session.state();
        assert_eq!((status.state, status.identity), (State::StoreLocked, None));
        assert!(computer.sign_out_record().exists());
        assert!(server.renewals().is_empty() && server.logouts().is_empty());

        computer.store.fail_with(None);
        app.retry().await;
        assert_eq!(app.part(), PartState::Ready);
        assert_eq!(app.session.state(), SessionStatus::default());
        assert_eq!(computer.store.entry(), None);
        assert!(!computer.sign_out_record().exists());
        until("the server hears of it", || !server.logouts().is_empty()).await;
        let bearer = format!("Bearer {}", server.newest_access_token());
        assert_eq!(server.logouts(), [("scope=local".to_owned(), bearer)]);
    }
}

/// Lets the server end the session while the store keeps the entry.
async fn reject_with_a_locked_store(computer: &Computer, server: &SignInServer) -> App {
    let app = computer.start_settled(server).await;
    server.answer_renewals(Some(refused()));
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Err(SessionError::Rejected)
    );
    assert_eq!(app.part(), PartState::Ready);
    server.answer_renewals(None);
    app
}

#[tokio::test]
async fn a_later_sign_in_removes_the_record_and_survives_an_offline_restart() {
    let mut server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = reject_with_a_locked_store(&computer, &server).await;
    assert!(computer.sign_out_record().exists());
    computer.store.fail_with(None);
    assert_eq!(app.session.sign_in(CODE, VERIFIER).await, Ok(State::Online));
    assert!(!computer.sign_out_record().exists());
    app.quit();

    server.disconnect().await;
    let restarted = computer.start_settled(&server).await;
    let status = restarted.session.state();
    assert_eq!(status.state, State::OfflineKnown);
    let identity = status.identity.expect("the new person");
    assert_eq!((identity.person, &*identity.name), (PERSON, PERSON_NAME));
}

#[tokio::test]
async fn a_sign_in_after_a_sign_out_survives_an_offline_restart() {
    let mut server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    assert_eq!(app.session.sign_out().await, Ok(()));
    assert_eq!(app.session.sign_in(CODE, VERIFIER).await, Ok(State::Online));
    assert!(!computer.sign_out_record().exists());
    app.quit();

    server.disconnect().await;
    let restarted = computer.start_settled(&server).await;
    let status = restarted.session.state();
    assert_eq!(status.state, State::OfflineKnown);
    assert_eq!(status.identity.expect("the new person").person, PERSON);
}

#[tokio::test]
async fn a_sign_out_ends_although_its_caller_stopped_waiting() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let abandoned = tokio::time::timeout(Duration::ZERO, app.session.sign_out()).await;
    assert!(abandoned.is_err(), "the caller got an answer");
    until("the app says so", || app.state() == State::SignedOut).await;
    until("the entry is removed", || computer.store.entry().is_none()).await;
    assert_eq!(app.session.sign_in(CODE, VERIFIER).await, Ok(State::Online));
    assert!(!computer.sign_out_record().exists());
}

#[tokio::test]
async fn a_sign_in_that_cannot_be_saved_keeps_the_record() {
    for has_restarted in [true, false] {
        let mut server = SignInServer::start().await;
        let computer = Computer::with_session(&server);
        let app = reject_with_a_locked_store(&computer, &server).await;
        assert_eq!(
            app.session.sign_in(CODE, VERIFIER).await,
            Err(SessionError::StoreLocked)
        );
        app.failed().await;
        assert!(computer.sign_out_record().exists());
        computer.store.fail_with(None);
        if has_restarted {
            app.quit();
            server.disconnect().await;
            assert_restart_ends_signed_out(&computer, &server).await;
        } else {
            // The running app still has the new session, and saves it now.
            app.retry().await;
            assert_eq!(app.state(), State::Online);
            assert!(!computer.sign_out_record().exists());
        }
    }
}

#[tokio::test]
async fn a_sign_in_fails_while_the_record_cannot_be_removed() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = reject_with_a_locked_store(&computer, &server).await;
    let record = computer.sign_out_record();
    fs::remove_file(&record).expect("the record");
    fs::create_dir(&record).expect("something that is no record");
    computer.store.fail_with(None);
    assert_eq!(
        app.session.sign_in(CODE, VERIFIER).await,
        Err(SessionError::StoreUnavailable)
    );
    assert_eq!(app.failed().await.code, HostErrorCode::StorageUnavailable);
    assert_eq!(app.state(), State::StoreLocked);

    fs::remove_dir(&record).expect("repaired folder");
    app.retry().await;
    assert_eq!(app.state(), State::Online);
}

#[tokio::test]
async fn a_rejected_session_that_the_store_keeps_does_not_open_after_an_offline_restart() {
    let mut server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = reject_with_a_locked_store(&computer, &server).await;
    app.quit();
    computer.store.fail_with(None);
    server.disconnect().await;
    assert_restart_ends_signed_out(&computer, &server).await;
}

#[tokio::test]
async fn an_unreadable_record_opens_nobody() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let record = computer.sign_out_record();
    fs::create_dir_all(&record).expect("something that is no record");
    let calls = computer.store.calls();
    let app = computer.start_settled(&server).await;
    let error = app.part_error();
    assert_eq!(error.code, HostErrorCode::StorageUnavailable);
    assert!(error.retryable);
    let status = app.session.state();
    assert_eq!((status.state, status.identity), (State::StoreLocked, None));
    app.assert_failure_was_shown_with(State::StoreLocked);
    assert_eq!(computer.store.calls(), calls, "the store was read");
    assert!(server.renewals().is_empty() && server.logouts().is_empty());
    let project = computer.profiles().join(server.project().to_string());
    assert!(!project.exists(), "a profile was opened");

    fs::remove_dir(&record).expect("repaired folder");
    app.retry().await;
    assert_eq!(app.state(), State::Online);
}

#[tokio::test]
async fn a_recorded_sign_out_of_another_project_is_sent_nowhere() {
    let server = SignInServer::start().await;
    let other = SignInServer::start().await;
    let computer = Computer::with_session(&other);
    fs::create_dir(computer.profiles()).expect("profiles");
    fs::write(computer.sign_out_record(), []).expect("the record");
    let app = computer.start_settled(&server).await;
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(app.part(), PartState::Ready);
    assert_eq!(computer.store.entry(), None);
    assert!(!computer.sign_out_record().exists());
    // The answer to this request follows everything that came before it.
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(State::SignedOut)
    );
    for server in [server, other] {
        assert!(server.renewals().is_empty() && server.logouts().is_empty());
    }
}

#[tokio::test]
async fn the_server_hears_of_a_sign_out_while_the_store_still_waits() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let removal = computer.store.pause_next_call();
    let (signed_out, ()) = tokio::join!(app.session.sign_out(), async {
        removal.entered().await;
        until("the server hears of it", || !server.logouts().is_empty()).await;
        assert!(computer.store.entry().is_some());
        assert!(computer.sign_out_record().exists());
        removal.resume();
    });
    assert_eq!(signed_out, Ok(()));
    assert_eq!(server.logouts().len(), 1);
    assert_eq!(computer.store.entry(), None);
    assert!(!computer.sign_out_record().exists());
}

#[tokio::test]
async fn a_sign_out_without_a_record_shows_only_what_the_store_confirmed() {
    for refusal in [None, Some(SessionError::StoreLocked)] {
        let server = SignInServer::start().await;
        let computer = Computer::with_session(&server);
        let app = computer.start_settled(&server).await;
        fs::create_dir(computer.sign_out_record()).expect("something that is no record");
        computer.store.fail_with(refusal);
        let removal = computer.store.pause_next_call();
        let (signed_out, ()) = tokio::join!(app.session.sign_out(), async {
            removal.entered().await;
            assert_eq!(app.state(), State::Online);
            assert_eq!(server.logouts(), [], "the server came first");
            removal.resume();
        });
        assert_eq!(signed_out, refusal.map_or(Ok(()), Err));
        until("the server hears of it", || !server.logouts().is_empty()).await;
        if refusal.is_none() {
            until("the app says so", || app.state() == State::SignedOut).await;
            assert_eq!(computer.store.entry(), None);
        } else {
            app.failed().await;
            assert_eq!(app.state(), State::StoreLocked);
            assert!(!app.shown_states().contains(&State::SignedOut));
        }
    }
}

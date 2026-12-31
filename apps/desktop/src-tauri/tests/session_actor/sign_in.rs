//! Signing in with a code from the browser.

use super::sign_out::quit_during;
use super::*;

#[tokio::test]
async fn a_new_session_survives_a_restart_without_a_connection() {
    let mut server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start_settled(&server).await;
    assert_eq!(app.state(), State::SignedOut);
    assert_eq!(
        app.session.sign_in("another-code", VERIFIER).await,
        Err(SessionError::Rejected)
    );
    assert_eq!(app.state(), State::SignedOut);
    assert_eq!(app.session.sign_in(CODE, VERIFIER).await, Ok(State::Online));
    let identity = app.session.state().identity.expect("person");
    assert_eq!((identity.person, &*identity.name), (PERSON, PERSON_NAME));
    assert!(computer.open_profile(&server).is_err());
    app.quit();

    server.disconnect().await;
    let offline = computer.start_settled(&server).await;
    let status = offline.session.state();
    assert_eq!(status.state, State::OfflineKnown);
    assert_eq!(status.identity, Some(identity));
    assert_eq!(offline.part(), PartState::Ready);
}

#[tokio::test]
async fn the_driver_signs_in_with_and_without_a_remembered_consent() {
    let credentials = session_sign_in::Credentials {
        email: EMAIL.to_owned(),
        password: PASSWORD.to_owned(),
    };
    for is_remembered in [false, true] {
        let server = SignInServer::start().await;
        if is_remembered {
            server.remember_consent();
        }
        let computer = Computer::new();
        let app = computer.start_settled(&server).await;
        assert_eq!(
            session_sign_in::sign_in(
                &app.session,
                &server.settings(),
                "avandar-test://auth",
                &credentials,
            )
            .await,
            Ok(State::Online)
        );
        assert_eq!(server.was_approved(), !is_remembered);
        assert!(computer.store.entry().is_some());
    }
}

#[tokio::test]
async fn a_new_session_that_cannot_be_stored_opens_no_profile_until_it_can() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start_settled(&server).await;
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(
        app.session.sign_in(CODE, VERIFIER).await,
        Err(SessionError::StoreLocked)
    );
    assert!(app.failed().await.retryable);
    assert_eq!(app.state(), State::StoreLocked);
    assert!(!computer.profiles().exists(), "a profile was opened");

    computer.store.fail_with(None);
    app.retry().await;
    assert_eq!(app.state(), State::Online);
}

#[tokio::test]
async fn a_refused_code_leaves_the_signed_in_person_online() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let before = app.session.state();
    assert_eq!(before.state, State::Online);
    assert_eq!(
        app.session.sign_in("another-code", VERIFIER).await,
        Err(SessionError::Rejected)
    );
    assert_eq!(app.session.state(), before);
}

#[tokio::test]
async fn a_refused_code_does_not_answer_those_who_wait_for_a_renewal() {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let running = server.pause_next_request();
    let (renewed, refused) = tokio::join!(app.session.refresh(RefreshReason::Work), async {
        running.entered().await;
        // The code is on its way to the actor before the paused reply is.
        let (refused, ()) = tokio::join!(app.session.sign_in("another-code", VERIFIER), async {
            running.resume();
        });
        refused
    });
    assert_eq!(refused, Err(SessionError::Rejected));
    assert_eq!(renewed, Ok(State::Online));
    assert_eq!(app.state(), State::Online);
    assert_eq!(server.renewals().len(), 3, "the renewal was not repeated");
}

#[tokio::test]
async fn a_new_session_ends_the_one_it_replaces_after_it_was_saved() {
    for is_refused_first in [false, true] {
        let server = SignInServer::start().await;
        let computer = Computer::with_session(&server);
        let app = computer.start_settled(&server).await;
        let replaced = format!("Bearer {}", server.newest_access_token());
        if is_refused_first {
            computer.store.fail_with(Some(SessionError::StoreLocked));
            assert_eq!(
                app.session.sign_in(CODE, VERIFIER).await,
                Err(SessionError::StoreLocked)
            );
            app.failed().await;
            assert_eq!(server.logouts(), []);
            computer.store.fail_with(None);
            app.retry().await;
        } else {
            let saving = computer.store.pause_next_call();
            let (signed_in, ()) = tokio::join!(app.session.sign_in(CODE, VERIFIER), async {
                saving.entered().await;
                assert_eq!(server.logouts(), []);
                saving.resume();
            });
            assert_eq!(signed_in, Ok(State::Online));
        }
        until("the server hears of it", || !server.logouts().is_empty()).await;
        assert_eq!(server.logouts(), [("scope=local".to_owned(), replaced)]);
        assert_eq!(
            app.session.refresh(RefreshReason::Work).await,
            Ok(State::Online)
        );
    }
}

#[tokio::test]
async fn a_renewal_during_a_sign_in_waits_for_its_outcome() {
    for (is_known, code, expected) in [
        (true, "another-code", State::Online),
        (false, "another-code", State::SignedOut),
        (false, CODE, State::Online),
    ] {
        let server = SignInServer::start().await;
        let computer = if is_known {
            Computer::with_session(&server)
        } else {
            Computer::new()
        };
        let app = computer.start_settled(&server).await;
        let running = server.pause_next_request();
        let (_, renewed) = tokio::join!(app.session.sign_in(code, VERIFIER), async {
            running.entered().await;
            let (renewed, ()) = tokio::join!(app.session.refresh(RefreshReason::Work), async {
                running.resume();
            });
            renewed
        });
        assert_eq!(renewed, Ok(expected), "{is_known} {code}");
        assert_eq!(app.state(), expected, "{is_known} {code}");
    }
}

#[tokio::test]
async fn a_second_code_is_used_after_the_first_one() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start_settled(&server).await;
    let running = server.pause_next_request();
    let (first, second) = tokio::join!(app.session.sign_in("another-code", VERIFIER), async {
        running.entered().await;
        let (second, ()) = tokio::join!(app.session.sign_in(CODE, VERIFIER), async {
            running.resume();
        });
        second
    });
    assert_eq!(first, Err(SessionError::Rejected));
    assert_eq!(second, Ok(State::Online));
}

#[tokio::test]
async fn sign_out_cancels_every_sign_in_before_it() {
    let server = SignInServer::start().await;
    let mut computer = Computer::new();
    // Longer than the pause, so that no time limit can end the wait for it.
    computer.request_limit = Duration::from_secs(60);
    let app = computer.start_settled(&server).await;
    let running = server.pause_next_request();
    let (first, (second, signed_out)) = tokio::join!(app.session.sign_in(CODE, VERIFIER), async {
        running.entered().await;
        tokio::join!(app.session.sign_in(CODE, VERIFIER), app.session.sign_out())
    });
    assert_eq!(first, Ok(State::SignedOut));
    assert_eq!(second, Ok(State::SignedOut));
    assert_eq!(signed_out, Ok(()));
    running.resume();
    // The answer to this request follows everything that came before it.
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(State::SignedOut)
    );
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(computer.store.entry(), None);
}

#[tokio::test]
async fn a_session_issued_to_a_cancelled_sign_in_ends_on_the_server() {
    for is_reply_late in [true, false] {
        let server = SignInServer::start().await;
        let mut computer = Computer::new();
        // Longer than the pause, so that no time limit can end the wait for it.
        computer.request_limit = Duration::from_secs(60);
        let app = computer.start_settled(&server).await;
        let running = server.pause_next_request();
        let (_, ()) = tokio::join!(app.session.sign_in(CODE, VERIFIER), async {
            running.entered().await;
            if !is_reply_late {
                running.resume();
            }
            app.session.sign_out().await.expect("signed out");
            running.resume();
        });
        until("the server hears of it", || !server.logouts().is_empty()).await;
        let bearer = format!("Bearer {}", server.newest_access_token());
        assert_eq!(
            server.logouts(),
            [("scope=local".to_owned(), bearer)],
            "late: {is_reply_late}"
        );
        assert_eq!(app.session.state(), SessionStatus::default());
        assert_eq!(computer.store.entry(), None);
    }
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
    let (has_waited, _) = quit_during(&app, Duration::from_millis(500), || running.resume());
    assert!(has_waited, "the app quit before the server answered");
    let bearer = format!("Bearer {}", server.newest_access_token());
    assert_eq!(server.logouts(), [("scope=local".to_owned(), bearer)]);
    assert_eq!(computer.store.entry(), None);
}

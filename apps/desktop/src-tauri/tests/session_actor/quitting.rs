//! Quitting while a session is saved, or ends on this computer or on the server.

use avandar_desktop::session::{SessionStore, Token};

use super::recorded_sign_out::assert_restart_ends_signed_out;
use super::support::Paused;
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

/// How far a new session is on its way into the store.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum Progress {
    FirstSave,
    BeforeTheRetry,
    SaveOfTheRetry,
}

/// The sign-out request that ends the newest session.
fn newest_logout(server: &SignInServer) -> (String, String) {
    let bearer = format!("Bearer {}", server.newest_access_token());
    ("scope=local".to_owned(), bearer)
}

/// Lets `work` run until the store has paused a call of it.
async fn pause_in(work: impl Future, paused: &Paused) {
    tokio::select! {
        _ = work => panic!("the store has not answered"),
        () = paused.entered() => {}
    }
}

/// Signs in, and quits before the new session is saved. Returns the sign-out
/// requests that the server had received by the end of the quit. Later store
/// calls of this app change nothing, as when its process has ended.
async fn quit_before_the_save(
    computer: &mut Computer,
    server: &SignInServer,
    progress: Progress,
) -> Vec<(String, String)> {
    let app = computer.start_settled(server).await;
    let mut paused = None;
    if progress != Progress::FirstSave {
        computer.store.fail_with(Some(SessionError::StoreLocked));
        assert_eq!(
            app.session.sign_in(CODE, VERIFIER).await,
            Err(SessionError::StoreLocked)
        );
        app.failed().await;
    }
    if progress != Progress::BeforeTheRetry {
        computer.store.fail_with(None);
        paused = Some(computer.store.pause_next_call());
    }
    let working = async {
        match progress {
            Progress::FirstSave => drop(app.session.sign_in(CODE, VERIFIER).await),
            Progress::SaveOfTheRetry => app.retry().await,
            Progress::BeforeTheRetry => {}
        }
    };
    tokio::pin!(working);
    if let Some(paused) = &paused {
        pause_in(&mut working, paused).await;
    }
    let calls = computer.store.calls();
    let started = Instant::now();
    app.quit();
    let elapsed = started.elapsed();
    let logouts = server.logouts();
    assert!(elapsed < DEFAULT_CLEANUP_TIMEOUT, "{progress:?}");
    assert_eq!(computer.store.calls(), calls, "{progress:?}");
    computer.abandon_store_calls();
    if let Some(paused) = paused {
        paused.resume();
    }
    logouts
}

#[tokio::test]
async fn quitting_before_a_new_session_is_saved_cancels_the_sign_in() {
    for progress in [
        Progress::FirstSave,
        Progress::BeforeTheRetry,
        Progress::SaveOfTheRetry,
    ] {
        let mut server = SignInServer::start().await;
        let mut computer = Computer::new();
        let logouts = quit_before_the_save(&mut computer, &server, progress).await;
        assert_eq!(logouts, [newest_logout(&server)], "{progress:?}");
        server.disconnect().await;
        assert_restart_ends_signed_out(&computer, &server).await;
    }
}

#[tokio::test]
async fn a_save_that_ends_after_the_quit_signs_nobody_in() {
    for progress in [Progress::FirstSave, Progress::SaveOfTheRetry] {
        let mut server = SignInServer::start().await;
        let mut computer = Computer::new();
        quit_before_the_save(&mut computer, &server, progress).await;
        let saved = StoredSession {
            refresh_token: Token::new(server.newest_refresh_token()),
            ..server.earlier_session()
        };
        computer.store.save(&saved).expect("late save");
        server.disconnect().await;
        assert_restart_ends_signed_out(&computer, &server).await;
    }
}

#[tokio::test]
async fn a_session_that_is_replaced_while_the_app_quits_ends_on_the_server() {
    let server = SignInServer::start().await;
    let mut computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    let replaced = newest_logout(&server);
    let saving = computer.store.pause_next_call();
    pause_in(app.session.sign_in(CODE, VERIFIER), &saving).await;
    app.quit();
    let mut logouts = server.logouts();
    logouts.sort();
    assert_eq!(logouts, [replaced, newest_logout(&server)]);
    computer.abandon_store_calls();
    saving.resume();
    assert_restart_ends_signed_out(&computer, &server).await;
}

#[tokio::test]
async fn a_sign_in_is_cancelled_only_with_a_record() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start_settled(&server).await;
    let record = computer.sign_out_record();
    std::fs::create_dir_all(&record).expect("something that is no record");
    let saving = computer.store.pause_next_call();
    pause_in(app.session.sign_in(CODE, VERIFIER), &saving).await;
    app.quit();
    assert_eq!(server.logouts(), []);
    saving.resume();
    until("the save lands", || computer.store.entry().is_some()).await;

    std::fs::remove_dir(&record).expect("repaired folder");
    let restarted = computer.start_settled(&server).await;
    assert_eq!(restarted.state(), State::Online);
}

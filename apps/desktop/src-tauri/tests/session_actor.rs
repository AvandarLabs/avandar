//! One session that renews, survives failures, and ends for good.

use std::path::Path;
use std::process::Command;
use std::sync::Arc;
use std::time::{Duration, Instant};

use avandar_desktop::host::{HostErrorCode, PartState};
use avandar_desktop::profile::Profile;
use avandar_desktop::session::{self, RefreshReason, SessionError, SessionState, SessionStatus};
use avandar_desktop::signals::{SignalBus, SignalKind};
use avandar_desktop::window::DEFAULT_CLEANUP_TIMEOUT;
use futures_util::future::join_all;
use uuid::Uuid;
use wiremock::ResponseTemplate;

#[path = "session_actor/recorded_sign_out.rs"]
mod recorded_sign_out;
#[path = "session_actor/support.rs"]
mod support;

use support::{
    App, CODE, Computer, EMAIL, PASSWORD, PERSON, PERSON_NAME, SignInServer, VERIFIER, refused,
    until,
};

// The driver build embeds the same file.
include!("../../scripts/driver/fixtures/session_sign_in.rs");

type State = SessionState;

fn sign_in_page() -> ResponseTemplate {
    ResponseTemplate::new(200).set_body_string("<html>Sign in to this network</html>")
}

struct Burst {
    refreshes: usize,
}

/// Lets `count` callers ask for a renewal while the first one runs.
async fn burst(count: usize) -> Burst {
    let server = SignInServer::start().await;
    let computer = Computer::with_session(&server);
    let running = server.pause_next_request();
    let app = computer.start(&server);
    app.part_settled().await;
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

async fn proxy_failure() -> State {
    let server = SignInServer::start().await;
    server.answer_renewals(Some(sign_in_page()));
    let computer = Computer::with_session(&server);
    let app = computer.start_settled(&server).await;
    app.quit();
    app.state()
}

#[tokio::test]
async fn a_proxy_failure_preserves_the_offline_identity() {
    assert_eq!(proxy_failure().await, State::OfflineKnown);
}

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
        app.settled().await;
    }
}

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
    computer.store.fail_with(None);
    let restarted = computer.start_settled(&server).await;
    assert_eq!(restarted.state(), State::Online);
}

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
    app.part_settled().await;
    assert_eq!(app.part_error().code, HostErrorCode::StorageUnavailable);
    assert_eq!(app.shown().state, State::StoreLocked);
    assert_eq!(
        app.session.sign_out().await,
        Err(SessionError::StoreUnavailable)
    );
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

/// Tries to open the person's profile in a second process.
fn opens_in_another_process(computer: &Computer, server: &SignInServer) -> bool {
    let child = Command::new(std::env::current_exe().expect("test executable"))
        .args(["--ignored", "--exact", "second_process", "--nocapture"])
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

#[tokio::test]
async fn a_build_without_settings_offers_no_retry() {
    let app = App::start(
        Err(SessionError::SessionNotConfigured),
        Arc::new(SignalBus::default()),
    );
    app.settled().await;
    assert_eq!(app.part_error().code, HostErrorCode::SessionNotConfigured);
    assert!(!app.part_error().retryable);
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(app.shown().state, State::SignedOut);
    assert_eq!(
        app.session.sign_in(CODE, VERIFIER).await,
        Err(SessionError::NotRunning)
    );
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

#[cfg(unix)]
#[test]
fn a_signal_needs_no_proof_of_ownership_but_the_profile_does() {
    let folder = tempfile::TempDir::new().expect("folder");
    let root = folder.path().canonicalize().expect("root").join("profiles");
    let project = Uuid::from_u128(1);
    let lease = Arc::new(Profile::open(&root, project, PERSON).expect("profile"));
    let bus = SignalBus::default();
    let receiver = bus.subscribe_for_lease(&lease);
    std::fs::remove_file(
        root.join(project.to_string())
            .join(format!(".{PERSON}.lock")),
    )
    .expect("removed lock file");
    for kind in [
        SignalKind::Wake,
        SignalKind::BeforeClose,
        SignalKind::BeforeUpdate,
    ] {
        bus.record_now(kind);
    }
    assert_eq!(
        receiver
            .try_iter()
            .map(|signal| (signal.seq, signal.kind))
            .collect::<Vec<_>>(),
        [
            (1, SignalKind::Wake),
            (2, SignalKind::BeforeClose),
            (3, SignalKind::BeforeUpdate),
        ]
    );
    assert_eq!(
        lease.account_path().err().map(|error| error.code),
        Some(HostErrorCode::ProfileLeaseLost)
    );
}

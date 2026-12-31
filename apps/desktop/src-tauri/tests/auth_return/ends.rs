//! Everything that ends a browser sign-in before it brings a session.

use std::io;

use avandar_desktop::session::{LoginFailure, RefreshReason, SessionStatus};

use super::session_support::Paused;
use super::*;

#[tokio::test]
async fn a_new_attempt_replaces_the_earlier_one() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let earlier = app.open_page().await;
    let newer = app.open_page().await;
    app.links.accept_return(&earlier.answer()).expect("a link");
    app.wait_until_idle().await;
    assert_eq!(server.exchanges().len(), 0);
    assert_eq!(app.login_status(), Some(LoginStatus::Waiting));
    app.links.accept_return(&newer.answer()).expect("a link");
    app.wait_until_online().await;
    assert!(newer.belongs_to(&server.exchanges()[0]["code_verifier"]));
    app.quit();
}

#[tokio::test]
async fn a_refusal_ends_only_the_attempt_that_it_answers() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    let refusal = |state: &str| {
        link(&[
            ("error", "access_denied"),
            ("error_description", "The person refused"),
            ("state", state),
        ])
    };
    app.links
        .accept_return(&refusal("another"))
        .expect("a link");
    app.wait_until_idle().await;
    assert_eq!(app.login_status(), Some(LoginStatus::Waiting));
    app.links
        .accept_return(&refusal(&page.value("state")))
        .expect("a link");
    app.wait_for_login(LoginStatus::Refused).await;
    app.links.accept_return(&page.answer()).expect("a link");
    app.wait_until_idle().await;
    assert_eq!(server.exchanges().len(), 0);
    computer.store.wait_until_attempt_is_gone().await;
    app.quit();
}

#[tokio::test]
async fn a_code_that_brings_no_session_ends_the_attempt_and_the_cause_is_recorded() {
    use LoginStatus::{ConnectionFailed, Refused};

    for (http_status, status, cause) in [
        (Some(400), Refused, SessionError::Rejected),
        (Some(503), ConnectionFailed, SessionError::Server),
        (None, ConnectionFailed, SessionError::Network),
    ] {
        let mut server = SignInServer::start().await;
        if let Some(http_status) = http_status {
            server.refuse_codes(http_status);
        }
        let computer = Computer::new();
        let app = computer.start(&server);
        let page = app.open_page().await;
        if http_status.is_none() {
            server.disconnect().await;
        }
        app.links.accept_return(&page.answer()).expect("a link");
        app.wait_for_login(status).await;
        assert_eq!(app.state(), SessionState::SignedOut);
        assert!(!computer.store.has_attempt());
        assert_eq!(server.exchanges().len(), usize::from(http_status.is_some()));
        assert_eq!(app.login_failures(), [LoginFailure::NoSession(cause)]);
        // The person starts again.
        app.open_page().await;
        app.wait_for_login(LoginStatus::Waiting).await;
        app.quit();
    }
}

#[tokio::test]
async fn an_attempt_without_a_browser_ends_and_the_cause_is_recorded_without_the_address() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    app.wait_until_part_settled().await;
    app.remove_browser();
    app.session.start_login().await.expect("started sign-in");
    app.wait_for_login(LoginStatus::BrowserNotOpened).await;
    assert_eq!(
        app.login_failures(),
        [LoginFailure::BrowserNotOpened(io::ErrorKind::NotFound)]
    );
    assert!(!app.all_visible_text().contains("/oauth/authorize"));
    computer.store.wait_until_attempt_is_gone().await;
    app.quit();
}

/// What the person does instead of coming back.
#[derive(Clone, Copy, Debug)]
enum Ending {
    Cancel,
    SignOut,
}

const ENDINGS: [Ending; 2] = [Ending::Cancel, Ending::SignOut];

async fn end(app: &App, ending: Ending) -> Result<(), SessionError> {
    match ending {
        Ending::Cancel => {
            let login = app.session.state().login.expect("a browser sign-in");
            app.session.cancel_login(login.id).await
        }
        Ending::SignOut => app.session.sign_out().await,
    }
}

#[tokio::test]
async fn an_ended_attempt_takes_no_link() {
    for ending in ENDINGS {
        let server = SignInServer::start().await;
        let computer = Computer::new();
        let app = computer.start(&server);
        let page = app.open_page().await;
        assert_eq!(end(&app, ending).await, Ok(()));
        assert!(!computer.store.has_attempt(), "{ending:?}");
        assert_eq!(app.login_status(), None);
        app.links.accept_return(&page.answer()).expect("a link");
        app.wait_until_idle().await;
        assert_eq!(server.exchanges().len(), 0, "{ending:?}");
        app.quit();
    }
}

#[tokio::test]
async fn an_ended_attempt_stays_ended_when_the_store_keeps_it() {
    for ending in ENDINGS {
        let server = SignInServer::start().await;
        let computer = Computer::new();
        let app = computer.start(&server);
        let page = app.open_page().await;
        computer.store.fail_with(Some(SessionError::StoreLocked));
        let ended = end(&app, ending).await;
        match ending {
            // The next start knows of it, and that is all a cancel promises.
            Ending::Cancel => assert_eq!(ended, Ok(())),
            Ending::SignOut => assert_eq!(ended, Err(SessionError::StoreLocked)),
        }
        app.quit();
        computer.store.fail_with(None);
        assert!(computer.store.has_attempt());

        let restarted = computer.start_with_links(&server, &[page.answer()]);
        restarted.wait_until_part_settled().await;
        restarted.wait_until_idle().await;
        assert_eq!(server.exchanges().len(), 0, "{ending:?}");
        assert_eq!(restarted.state(), SessionState::SignedOut);
        assert_eq!(restarted.login_status(), None);
        assert!(!computer.store.has_attempt());
        // The record of the end is gone too, so a new attempt outlasts a restart.
        let page = restarted.open_page().await;
        restarted.quit();
        let again = computer.start_with_links(&server, &[page.answer()]);
        again.wait_until_online().await;
        again.quit();
    }
}

#[tokio::test]
async fn a_cancel_that_nothing_can_keep_is_reported() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    app.open_page().await;
    computer.block_records();
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(
        end(&app, Ending::Cancel).await,
        Err(SessionError::StoreLocked)
    );
    assert_eq!(app.login_status(), None);
    app.quit();
}

#[tokio::test]
async fn cancelling_an_earlier_attempt_leaves_the_newer_one() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    app.open_page().await;
    let earlier = app.session.state().login.expect("a browser sign-in").id;
    let newer = app.open_page().await;
    assert_eq!(app.session.cancel_login(earlier).await, Ok(()));
    app.links.accept_return(&newer.answer()).expect("a link");
    app.wait_until_online().await;
    app.quit();
}

#[tokio::test]
async fn an_exchange_that_the_person_ends_brings_no_session() {
    for ending in ENDINGS {
        let server = SignInServer::start().await;
        let computer = Computer::new();
        let app = computer.start(&server);
        let page = app.open_page().await;
        let exchange = server.pause_next_exchange();
        app.links.accept_return(&page.answer()).expect("a link");
        exchange.entered().await;
        assert_eq!(app.login_status(), Some(LoginStatus::Finishing));
        assert_eq!(end(&app, ending).await, Ok(()));
        assert_eq!(app.login_status(), None, "{ending:?}");
        exchange.resume();
        until("the server ends the session", || server.sign_outs() == 1).await;
        app.wait_until_idle().await;
        assert_eq!(app.state(), SessionState::SignedOut);
        assert_eq!(computer.store.person(), None);
        app.quit();
    }
}

/// Comes back from the browser, and stops while the store saves the new session.
async fn return_until_the_save(computer: &Computer, app: &App, page: &OpenedPage) -> Paused {
    let saving = computer.store.pause_next_save();
    app.links.accept_return(&page.answer()).expect("a link");
    saving.entered().await;
    saving
}

#[tokio::test]
async fn a_cancel_while_the_session_is_saved_signs_nobody_in() {
    let mut server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    let saving = return_until_the_save(&computer, &app, &page).await;
    assert_eq!(app.login_status(), Some(LoginStatus::Finishing));
    let (cancelled, ()) = tokio::join!(end(&app, Ending::Cancel), async {
        until("the app shows the end", || app.login_status().is_none()).await;
        assert_eq!(app.session.state(), SessionStatus::default());
        until("the server ends the session", || server.sign_outs() > 0).await;
        saving.resume();
    });
    assert_eq!(cancelled, Ok(()));
    assert_eq!(computer.store.person(), None);
    app.wait_until_idle().await;
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(app.part(), PartState::Ready);
    assert!(server.has_ended_only_the_new_session());
    app.quit();

    server.disconnect().await;
    let restarted = computer.start(&server);
    restarted.wait_until_part_settled().await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    assert_eq!(restarted.part(), PartState::Ready);
    restarted.quit();
}

/// Cancels a sign-in that the app is finishing, with a locked store.
async fn cancel_with_a_locked_store(
    computer: &Computer,
    app: &App,
    saving: Paused,
) -> Result<(), SessionError> {
    let (cancelled, ()) = tokio::join!(end(app, Ending::Cancel), async {
        until("the app shows the end", || app.login_status().is_none()).await;
        computer.store.fail_with(Some(SessionError::StoreLocked));
        saving.resume();
    });
    cancelled
}

#[tokio::test]
async fn a_new_sign_in_works_after_a_cancel_with_a_locked_store() {
    let mut server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    let exchange = server.pause_next_exchange();
    let saving = computer.store.pause_next_save();
    app.links.accept_return(&page.answer()).expect("a link");
    exchange.entered().await;
    // The wish for a renewal arrives before the session does.
    let (renewed, cancelled) = tokio::join!(app.session.refresh(RefreshReason::Work), async {
        exchange.resume();
        saving.entered().await;
        cancel_with_a_locked_store(&computer, &app, saving).await
    });
    assert_eq!(cancelled, Ok(()));
    assert_eq!(renewed, Ok(SessionState::SignedOut));
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(app.part(), PartState::Ready);

    computer.store.fail_with(None);
    let page = app.open_page().await;
    assert_eq!(computer.store.removals(), 1);
    app.links.accept_return(&page.answer()).expect("a link");
    app.wait_until_online().await;
    assert!(server.has_ended_only_the_new_session());
    app.quit();

    server.disconnect().await;
    let restarted = computer.start(&server);
    until("the restarted app knows the person", || {
        restarted.state() == SessionState::OfflineKnown
    })
    .await;
    assert_eq!(computer.store.person(), Some(PERSON));
    restarted.quit();
}

#[tokio::test]
async fn a_cancel_during_the_save_that_nothing_can_keep_is_reported() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    computer.block_records();
    let saving = return_until_the_save(&computer, &app, &page).await;
    assert_eq!(
        cancel_with_a_locked_store(&computer, &app, saving).await,
        Err(SessionError::StoreLocked)
    );
    assert_eq!(app.session.state(), SessionStatus::default());
    assert_eq!(app.part(), PartState::Ready);
    until("the server ends the session", || server.sign_outs() > 0).await;
    app.quit();
}

#[tokio::test]
async fn a_restart_is_signed_out_after_a_cancel_and_a_quit_during_the_save() {
    let mut server = SignInServer::start().await;
    let mut computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    let saving = return_until_the_save(&computer, &app, &page).await;
    {
        let cancelling = end(&app, Ending::Cancel);
        tokio::pin!(cancelling);
        let first_poll = tokio::time::timeout(Duration::ZERO, &mut cancelling).await;
        assert!(first_poll.is_err(), "the store has not answered");
        app.quit();
    }
    assert!(server.has_ended_only_the_new_session());
    computer.abandon_store_calls();
    saving.resume();
    // The save has ended after the app.
    computer.keep_earlier_session(&server);

    server.disconnect().await;
    let restarted = computer.start(&server);
    restarted.wait_until_part_settled().await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    assert_eq!(computer.store.person(), None);
    restarted.quit();
}

#[tokio::test]
async fn a_new_attempt_ends_the_exchange_of_the_earlier_one() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    let exchange = server.pause_next_exchange();
    app.links.accept_return(&page.answer()).expect("a link");
    exchange.entered().await;
    app.open_page().await;
    exchange.resume();
    until("the server ends the session", || server.sign_outs() == 1).await;
    app.wait_until_idle().await;
    assert_eq!(app.login_status(), Some(LoginStatus::Waiting));
    assert_eq!(computer.store.person(), None);
    app.quit();
}

#[tokio::test]
async fn an_exchange_during_a_quit_brings_no_session() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    let exchange = server.pause_next_exchange();
    app.links.accept_return(&page.answer()).expect("a link");
    exchange.entered().await;
    assert!(
        app.quit_during_call(&exchange),
        "the app quit without the answer"
    );
    assert_eq!(server.sign_outs(), 1, "the server heard of it in time");

    let restarted = computer.start_with_links(&server, &[page.answer()]);
    restarted.wait_until_part_settled().await;
    restarted.wait_until_idle().await;
    assert_eq!(server.exchanges().len(), 1);
    assert_eq!(restarted.state(), SessionState::SignedOut);
    assert_eq!(restarted.login_status(), None);
    restarted.quit();
}

#[tokio::test]
async fn no_secret_of_the_sign_in_becomes_visible() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    let mut visible = app.all_visible_text();
    app.links.accept_return(&page.answer()).expect("a link");
    app.wait_until_online().await;
    visible += &app.all_visible_text();
    let state = page.value("state");
    let verifier = server.exchanges()[0]["code_verifier"].clone();
    let link = page.answer().to_string();
    for (name, secret) in [
        ("link", link.as_str()),
        ("code", CODE),
        ("state", &state),
        ("verifier", &verifier),
        ("address", "avandar-test"),
        ("page", "/oauth/authorize"),
    ] {
        assert!(!visible.contains(secret), "the {name} is visible");
    }
    app.quit();
}

#[tokio::test]
async fn a_match_that_the_store_does_not_let_go_of_is_never_exchanged() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    computer.store.fail_with(Some(SessionError::StoreLocked));
    app.links.accept_return(&page.answer()).expect("a link");
    until("the session part fails", || app.part() == PartState::Failed).await;
    assert_eq!(app.state(), SessionState::StoreLocked);

    computer.store.fail_with(None);
    app.retry().await;
    assert_eq!(app.state(), SessionState::SignedOut);
    assert_eq!(app.login_status(), None);
    assert!(!computer.store.has_attempt());
    app.links.accept_return(&page.answer()).expect("a link");
    app.wait_until_idle().await;
    assert_eq!(server.exchanges().len(), 0);
    app.quit();
}

#[tokio::test]
async fn another_way_to_sign_in_ends_the_attempt() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    let signed_in = app.session.sign_in("another-code", "a-verifier").await;
    assert_eq!(signed_in, Ok(SessionState::Online));
    computer.store.wait_until_attempt_is_gone().await;
    app.links.accept_return(&page.answer()).expect("a link");
    app.wait_until_idle().await;
    assert_eq!(server.exchanges().len(), 1);
    app.quit();
}

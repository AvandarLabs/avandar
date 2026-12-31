//! Cancels of a browser sign-in while the app saves its session.

use avandar_desktop::session::{RefreshReason, SessionStatus};

use super::ends::{Ending, end};
use super::session_support::Paused;
use super::*;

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
    until("the server ends the session", || server.sign_outs() > 0).await;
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

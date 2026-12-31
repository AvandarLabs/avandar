//! What the app opens, and links that come while it is closed or starting.

use super::*;

#[tokio::test]
async fn the_page_is_the_apps_own_and_opens_after_the_attempt_is_saved() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    assert!(computer.store.has_attempt());
    for (name, value) in [
        ("response_type", "code"),
        ("client_id", "11111111-1111-4111-8111-111111111111"),
        ("redirect_uri", "avandar-test://auth"),
        ("code_challenge_method", "S256"),
        ("scope", "email profile"),
    ] {
        assert_eq!(page.value(name), value);
    }
    assert_eq!(app.login_status(), Some(LoginStatus::Waiting));
    app.quit();
}

#[tokio::test]
async fn nothing_opens_when_the_attempt_cannot_be_saved() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    app.wait_until_part_settled().await;
    computer.store.fail_with(Some(SessionError::StoreLocked));
    assert_eq!(
        app.session.start_login().await,
        Err(SessionError::StoreLocked)
    );
    app.wait_until_idle().await;
    assert_eq!((app.opened_pages(), app.login_status()), (0, None));
    assert_eq!(app.part(), PartState::Ready);

    computer.store.fail_with(None);
    app.open_page().await;
    assert_eq!(app.opened_pages(), 1);
    app.quit();
}

#[tokio::test]
async fn nobody_starts_a_browser_sign_in_while_a_person_is_signed_in() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    computer.keep_earlier_session(&server);
    let app = computer.start(&server);
    app.wait_until_part_settled().await;
    assert_eq!(
        app.session.start_login().await,
        Err(SessionError::AlreadySignedIn)
    );
    assert_eq!(app.opened_pages(), 0);
    assert!(!computer.store.has_attempt());
    app.quit();
}

#[tokio::test]
async fn a_link_that_starts_the_app_is_exchanged_once() {
    for wrong_links in [0, 7] {
        let server = SignInServer::start().await;
        let computer = Computer::new();
        let app = computer.start(&server);
        let page = app.open_page().await;
        app.quit();

        let mut links = vec![link(&[("code", CODE), ("state", "another")]); wrong_links];
        links.push(page.answer());
        let restarted = computer.start_with_links(&server, &links);
        restarted.wait_until_online().await;
        assert_eq!(server.exchanges().len(), 1);
        assert!(page.belongs_to(&server.exchanges()[0]["code_verifier"]));
        assert_eq!(computer.store.person(), Some(PERSON));
        restarted.quit();
    }
}

#[tokio::test]
async fn a_link_waits_until_a_locked_store_opens() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    app.quit();

    computer.store.fail_with(Some(SessionError::StoreLocked));
    let restarted = computer.start_with_links(&server, &[page.answer()]);
    restarted.wait_until_part_settled().await;
    assert_eq!(restarted.part(), PartState::Failed);
    assert_eq!(restarted.state(), SessionState::StoreLocked);
    computer.store.fail_with(None);
    restarted.retry().await;
    restarted.wait_until_online().await;
    assert_eq!(server.exchanges().len(), 1);
    restarted.quit();
}

#[tokio::test]
async fn a_recorded_sign_out_ends_before_a_link_brings_the_next_person() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    let page = app.open_page().await;
    app.quit();
    // The store kept the earlier session, and the app was closed before a retry.
    computer.keep_earlier_session(&server);
    let record = computer.profiles().join(".signed-out");
    std::fs::create_dir_all(computer.profiles()).expect("folder");
    std::fs::write(&record, "").expect("record");

    let restarted = computer.start_with_links(&server, &[page.answer()]);
    restarted.wait_until_online().await;
    let states = restarted.shown_states();
    for hidden in [SessionState::Refreshing, SessionState::OfflineKnown] {
        assert!(!states.contains(&hidden), "somebody was shown: {states:?}");
    }
    assert!(!restarted.all_visible_text().contains("Earlier Person"));
    assert_eq!(computer.store.person(), Some(PERSON));
    assert!(!record.exists());
    restarted.quit();

    let again = computer.start(&server);
    again.wait_until_part_settled().await;
    let shown = again.session.state().identity.expect("the person");
    assert_eq!(shown.person, PERSON);
    assert_ne!(computer.store.person(), Some(EARLIER_PERSON));
    again.quit();
}

/// The app runs, was closed, or slept while the person was in the browser.
#[derive(Clone, Copy, Debug)]
enum Meanwhile {
    Running,
    Closed,
    Asleep,
}

/// Returns the app after it has received the link.
async fn answer_after(
    meanwhile: Meanwhile,
    change_clock: fn(&Computer),
) -> (SignInServer, Computer, App) {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let mut app = computer.start(&server);
    let page = app.open_page().await;
    match meanwhile {
        Meanwhile::Running => {
            change_clock(&computer);
            app.links.accept_return(&page.answer()).expect("a link");
        }
        Meanwhile::Closed => {
            app.quit();
            change_clock(&computer);
            app = computer.start_with_links(&server, &[page.answer()]);
            app.wait_until_part_settled().await;
        }
        Meanwhile::Asleep => {
            change_clock(&computer);
            app.signals.record_now(SignalKind::Wake);
            app.links.accept_return(&page.answer()).expect("a link");
        }
    }
    (server, computer, app)
}

#[tokio::test]
async fn a_link_counts_for_ten_minutes_of_the_computers_clock() {
    let just_in_time: fn(&Computer) =
        |computer| computer.pass_time(Duration::from_secs(9 * 60 + 59));
    let too_late: fn(&Computer) = |computer| computer.pass_time(10 * MINUTE);
    let set_back: fn(&Computer) = |computer| computer.set_clock_back(60 * MINUTE);
    for meanwhile in [Meanwhile::Running, Meanwhile::Closed, Meanwhile::Asleep] {
        let (server, _computer, app) = answer_after(meanwhile, just_in_time).await;
        app.wait_until_online().await;
        assert_eq!(server.exchanges().len(), 1, "{meanwhile:?}");
        app.quit();
        for change_clock in [too_late, set_back] {
            let (server, computer, app) = answer_after(meanwhile, change_clock).await;
            app.wait_until_idle().await;
            assert_eq!(app.login_status(), Some(LoginStatus::Expired));
            assert_eq!(server.exchanges().len(), 0, "{meanwhile:?}");
            computer.store.wait_until_attempt_is_gone().await;
            app.quit();
        }
    }
}

#[tokio::test]
async fn the_time_also_runs_out_while_nothing_arrives() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    app.open_page().await;
    // After waking up the app knows how little time is left. The clock then
    // stands still, so only the app's own timer can end the wait.
    computer.pass_time(Duration::from_millis(10 * 60 * 1000 - 50));
    app.signals.record_now(SignalKind::Wake);
    app.wait_for_login(LoginStatus::Expired).await;
    computer.store.wait_until_attempt_is_gone().await;
    app.quit();
}

#[tokio::test]
async fn waking_up_shows_that_the_time_is_over() {
    let server = SignInServer::start().await;
    let computer = Computer::new();
    let app = computer.start(&server);
    app.open_page().await;
    computer.pass_time(10 * MINUTE);
    app.signals.record_now(SignalKind::Wake);
    app.wait_for_login(LoginStatus::Expired).await;
    computer.store.wait_until_attempt_is_gone().await;
    app.quit();
}

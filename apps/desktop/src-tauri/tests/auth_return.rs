//! A sign-in that leaves for the browser and comes back through a link.

use std::time::Duration;

use avandar_desktop::host::PartState;
use avandar_desktop::session::{LoginStatus, SessionError, SessionState};
use avandar_desktop::signals::SignalKind;
use url::Url;

#[path = "auth_return/ends.rs"]
mod ends;
#[path = "session_support/mod.rs"]
mod session_support;
#[path = "auth_return/starts.rs"]
mod starts;
#[path = "auth_return/support/mod.rs"]
mod support;

use session_support::until;
use support::{App, CODE, Computer, EARLIER_PERSON, OpenedPage, PERSON, SignInServer, link};

const MINUTE: Duration = Duration::from_secs(60);

fn block_on<T>(work: impl Future<Output = T>) -> T {
    tokio::runtime::Runtime::new()
        .expect("runtime")
        .block_on(work)
}

struct Delivered {
    exchanges: usize,
}

/// Hands the app the same link twice.
fn deliver_twice() -> Delivered {
    block_on(async {
        let server = SignInServer::start().await;
        let computer = Computer::new();
        let app = computer.start(&server);
        let page = app.open_page().await;
        for _ in 0..2 {
            app.links.accept_return(&page.answer()).expect("a link");
        }
        app.wait_until_idle().await;
        app.links.accept_return(&page.answer()).expect("a link");
        app.wait_until_idle().await;
        let exchanges = server.exchanges().len();
        if exchanges == 1 {
            app.wait_until_online().await;
            assert_eq!(computer.store.person(), Some(PERSON));
            assert!(!computer.store.has_attempt());
        }
        app.quit();
        Delivered { exchanges }
    })
}

#[test]
fn only_one_pending_exact_return_exchanges() {
    assert_eq!(deliver_twice().exchanges, 1);
}

struct InvalidReturns(Vec<(&'static str, bool)>);

impl InvalidReturns {
    fn all_refused(&self) -> bool {
        for (name, is_refused) in &self.0 {
            assert!(is_refused, "{name} was exchanged");
        }
        !self.0.is_empty()
    }
}

/// Hands the app one link each that must do nothing.
fn invalid_returns() -> InvalidReturns {
    type MakeLink = fn(&OpenedPage) -> Url;
    let wrong_links: [(&str, MakeLink); 5] = [
        ("another state", |_| {
            link(&[("code", CODE), ("state", "another")])
        }),
        ("a cut state", |page| {
            let state = page.value("state");
            link(&[("code", CODE), ("state", &state[1..])])
        }),
        ("an extra value", |page| {
            let state = page.value("state");
            link(&[("code", CODE), ("state", &state), ("next", "x")])
        }),
        ("another address", |page| {
            let answer = page.answer().to_string();
            Url::parse(&answer.replace("//auth", "//other")).expect("a link")
        }),
        ("another app", |page| {
            let answer = page.answer().to_string();
            Url::parse(&answer.replace("avandar-test", "avandar")).expect("a link")
        }),
    ];
    block_on(async {
        let server = SignInServer::start().await;
        let mut returns = Vec::new();
        for (name, make_link) in wrong_links {
            let computer = Computer::new();
            let app = computer.start(&server);
            let page = app.open_page().await;
            let _ = app.links.accept_return(&make_link(&page));
            app.wait_until_idle().await;
            let is_refused = server.exchanges().is_empty();
            // It does nothing, so the right link still works.
            assert_eq!(app.login_status(), Some(LoginStatus::Waiting), "{name}");
            app.quit();
            returns.push((name, is_refused));
        }
        let computer = Computer::new();
        let app = computer.start(&server);
        let page = app.open_page().await;
        computer.pass_time(10 * MINUTE);
        app.links.accept_return(&page.answer()).expect("a link");
        app.wait_until_idle().await;
        returns.push(("an expired sign-in", server.exchanges().is_empty()));
        assert_eq!(app.login_status(), Some(LoginStatus::Expired));
        computer.store.wait_until_attempt_is_gone().await;
        app.quit();
        InvalidReturns(returns)
    })
}

#[test]
fn expired_or_mismatched_returns_do_nothing() {
    assert!(invalid_returns().all_refused());
}

/// Whether the link brings a session only to the app that opened the page.
fn exchange_requires_stored_verifier() -> bool {
    block_on(async {
        let server = SignInServer::start().await;
        let computer = Computer::new();
        let app = computer.start(&server);
        let page = app.open_page().await;

        // Another app has the link, and perhaps a sign-in of its own.
        let other_computer = Computer::new();
        let other_app = other_computer.start(&server);
        other_app.wait_until_part_settled().await;
        for _ in 0..2 {
            other_app
                .links
                .accept_return(&page.answer())
                .expect("a link");
            other_app.wait_until_idle().await;
            other_app.open_page().await;
        }
        let is_sent_elsewhere = !server.exchanges().is_empty();
        other_app.quit();

        app.links.accept_return(&page.answer()).expect("a link");
        app.wait_until_online().await;
        app.quit();
        let exchanges = server.exchanges();
        !is_sent_elsewhere
            && exchanges.len() == 1
            && exchanges[0]["code"] == CODE
            && page.belongs_to(&exchanges[0]["code_verifier"])
    })
}

#[test]
fn only_the_originating_app_completes_sign_in() {
    assert!(exchange_requires_stored_verifier());
}

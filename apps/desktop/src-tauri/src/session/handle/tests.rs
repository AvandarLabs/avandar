//! Sessions that end while the app quits, or while nobody waits for them.

use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};

use futures_util::FutureExt as _;
use tempfile::TempDir;

use super::super::person::Exchange;
use super::*;
use crate::host::PartState;
use crate::profile::Profile;
use crate::window::DEFAULT_CLEANUP_TIMEOUT;

mod browser_login;
mod fixtures;

use fixtures::{
    App, MemoryStore, PERSON, is_signed_out, issuing_server, rejecting_server, settings,
    settings_of, until,
};

#[tokio::test]
async fn quitting_waits_until_a_sign_out_is_recorded() {
    for is_profile_in_use in [false, true] {
        let folder = TempDir::new().expect("folder");
        let profiles = folder.path().canonicalize().expect("path").join("profiles");
        let other = Profile::open(&profiles, settings().project(), PERSON).expect("profile");
        let other = is_profile_in_use.then_some(other);
        let store = MemoryStore::with_session();
        let app = App::start_settled(&profiles, &store).await;
        let expected = if is_profile_in_use {
            PartState::Failed
        } else {
            PartState::Ready
        };
        assert_eq!(app.part(), expected);

        store.refuses_removal.store(true, Ordering::SeqCst);
        let disk = app.service().vault.pause_record();
        let signing_out = app.session.sign_out();
        tokio::pin!(signing_out);
        let first_poll = tokio::time::timeout(Duration::ZERO, &mut signing_out).await;
        assert!(first_poll.is_err(), "the disk has not answered");
        let record = profiles.join(".signed-out");
        assert!(app.quit_during(disk), "in use: {is_profile_in_use}");
        assert!(record.exists());
        assert_eq!(signing_out.await, Err(SessionError::StoreLocked));
        drop(other);

        // The next process finds the entry that the refusal left.
        let store = MemoryStore::with_session();
        let restarted = App::start_settled(&profiles, &store).await;
        assert_eq!(restarted.session.state(), SessionStatus::default());
        assert_eq!(restarted.part(), PartState::Ready);
        assert_eq!(*store.entry(), None);
        assert!(!record.exists());
        restarted.quit();
    }
}

#[tokio::test]
async fn quitting_waits_for_the_removal_of_a_sign_out_that_cannot_be_recorded() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    // With the profile in use no actor runs, so only the sign-out delays a quit.
    let _other = Profile::open(&profiles, settings().project(), PERSON).expect("profile");
    let store = MemoryStore::with_session();
    let app = App::start_settled(&profiles, &store).await;
    assert_eq!(app.part(), PartState::Failed);

    std::fs::create_dir(profiles.join(".signed-out")).expect("something that is no record");
    let removal = store.pause_removal();
    let signing_out = app.session.sign_out();
    tokio::pin!(signing_out);
    let first_poll = tokio::time::timeout(Duration::ZERO, &mut signing_out).await;
    assert!(first_poll.is_err(), "the store has not answered");
    assert!(app.quit_during(removal));
    assert_eq!(*store.entry(), None);
    assert_eq!(signing_out.await, Ok(()));
}

#[tokio::test]
async fn a_quit_while_a_rejected_profile_closes_still_ends_signed_out() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    let server = rejecting_server().await;
    let settings = settings_of(&server.uri());
    let store = MemoryStore::with_session_of(&settings);
    let app = App::start_settled_with(&settings, &profiles, &store).await;
    assert_eq!(app.session.state().state, SessionState::OfflineKnown);

    let closing = app.service().pause_profile_release();
    tokio::select! {
        _ = app.session.refresh(RefreshReason::Work) => panic!("the profile has not closed"),
        () = until("the server rejects the session", || {
            app.session.state().state == SessionState::Rejected
        }) => {}
    }
    let started = Instant::now();
    app.quit();
    let record = profiles.join(".signed-out");
    assert!(record.exists(), "nothing remembers the rejection");
    assert!(started.elapsed() < DEFAULT_CLEANUP_TIMEOUT + Duration::from_millis(500));

    // The profile is still in use, so the part would fail if it opened that.
    drop(server);
    let restarted = App::start_settled_with(&settings, &profiles, &store).await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    assert_eq!(restarted.part(), PartState::Ready);
    assert_eq!(*store.entry(), None);
    assert!(!record.exists());
    restarted.quit();
    drop(closing);
}

#[tokio::test]
async fn a_session_that_nobody_takes_ends_on_the_server() {
    let folder = TempDir::new().expect("folder");
    let server = issuing_server().await;
    let store = Arc::new(MemoryStore::default());
    let app = App::start_settled_with(&settings_of(&server.uri()), folder.path(), &store).await;
    let exchange = Exchange::start(&app.service(), "code".to_owned(), "verifier".to_owned());
    until("the session arrives", || !exchange.outcome.is_empty()).await;
    drop(exchange);
    until("the server hears of it", || {
        is_signed_out(&server).now_or_never() == Some(true)
    })
    .await;
}

#[tokio::test]
async fn quitting_keeps_a_new_session_that_was_saved_late() {
    for has_retried in [false, true] {
        let folder = TempDir::new().expect("folder");
        let profiles = folder.path().canonicalize().expect("path").join("profiles");
        let server = issuing_server().await;
        let settings = settings_of(&server.uri());
        let store = Arc::new(MemoryStore::default());
        let store_wait = Duration::from_millis(200);
        let app = App::start_settled_within(store_wait, &settings, &profiles, &store).await;
        let saving = store.pause_save();
        assert_eq!(
            app.session.sign_in("code", "verifier").await,
            Err(SessionError::StoreLocked)
        );
        until("the part fails", || app.part() == PartState::Failed).await;
        drop(saving);
        // Its turn comes after the late save.
        assert_eq!(app.service().vault.finish_change().await, Ok(()));
        if has_retried {
            app.retry().await;
            assert_eq!(app.part(), PartState::Ready);
        }
        app.quit();
        assert!(!is_signed_out(&server).await, "retried: {has_retried}");
        assert!(!profiles.join(".signed-out").exists());

        drop(server);
        let restarted = App::start_settled_with(&settings, &profiles, &store).await;
        let status = restarted.session.state();
        assert_eq!(status.state, SessionState::OfflineKnown);
        assert_eq!(status.identity.expect("the new person").person, PERSON);
        restarted.quit();
    }
}

#[tokio::test]
async fn quitting_waits_for_a_sign_out_that_overtakes_the_cancelled_sign_in() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    let server = issuing_server().await;
    let settings = settings_of(&server.uri());
    let store = Arc::new(MemoryStore::default());
    let store_wait = Duration::from_millis(200);
    let app = App::start_settled_within(store_wait, &settings, &profiles, &store).await;
    let saving = store.pause_save();
    assert_eq!(
        app.session.sign_in("code", "verifier").await,
        Err(SessionError::StoreLocked)
    );
    // Without an actor, only a quit delay can keep the app open.
    until("the part fails", || app.part() == PartState::Failed).await;

    let service = app.service();
    let cancelled = service.take_sign_in_watch().expect("an unsaved sign-in");
    let announced = service.vault.announce_sign_out().await;
    let disk = service.vault.pause_record();
    let (reply, _removed) = oneshot::channel();
    drop(sign_out(&service, announced, None, reply));
    drop(cancelled);
    assert!(
        app.quit_during(disk),
        "the app quit before the server heard"
    );
    assert!(is_signed_out(&server).await);
    drop(saving);
}

#[tokio::test]
async fn a_session_that_arrives_during_the_quit_is_cancelled_too() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    let server = issuing_server().await;
    let settings = settings_of(&server.uri());
    let store = Arc::new(MemoryStore::default());
    let app = App::start_settled_with(&settings, &profiles, &store).await;
    app.signals.finish_close(false);
    let saving = store.pause_save();
    let (signed_in, ()) = tokio::join!(app.session.sign_in("code", "verifier"), async {
        until("the server hears of it", || {
            is_signed_out(&server).now_or_never() == Some(true)
        })
        .await;
        drop(saving);
    });
    assert_eq!(signed_in, Ok(SessionState::SignedOut));
    assert_eq!(app.session.state(), SessionStatus::default());
    app.quit();
    let restarted = App::start_settled_with(&settings, &profiles, &store).await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    restarted.quit();
}

#[tokio::test]
async fn a_session_that_a_quit_has_cancelled_is_not_renewed() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    let server = issuing_server().await;
    let settings = settings_of(&server.uri());
    let store = MemoryStore::with_session_of(&settings);
    let app = App::start_settled_with(&settings, &profiles, &store).await;
    assert_eq!(app.session.state().state, SessionState::Online);

    // The quit has asked for the removal, and has not taken the person yet.
    let service = app.service();
    let session = store.entry().clone().expect("the session");
    service.vault.request_first_save(session);
    assert_eq!(service.vault.cancel_first_save().await, Ok(true));
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(SessionState::SignedOut)
    );
    assert_eq!(service.vault.finish_change().await, Ok(()));
    assert_eq!(*store.entry(), None);
    app.quit();
}

#[tokio::test]
async fn a_sign_in_that_a_quit_cancels_during_a_retry_opens_nobody() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    let server = issuing_server().await;
    let settings = settings_of(&server.uri());
    let store = Arc::new(MemoryStore::default());
    let app = App::start_settled_with(&settings, &profiles, &store).await;
    store.refuses_save.store(true, Ordering::SeqCst);
    assert_eq!(
        app.session.sign_in("code", "verifier").await,
        Err(SessionError::StoreLocked)
    );
    until("the part fails", || app.part() == PartState::Failed).await;

    store.refuses_save.store(false, Ordering::SeqCst);
    let saving = store.pause_save();
    tokio::join!(app.retry(), async {
        until("the retry saves", || store.has_begun_save()).await;
        app.signals.finish_close(false);
        until("the server hears of it", || {
            is_signed_out(&server).now_or_never() == Some(true)
        })
        .await;
        drop(saving);
    });
    assert_eq!(app.session.state(), SessionStatus::default());
    // The answer to this request follows everything that came before it.
    assert_eq!(
        app.session.refresh(RefreshReason::Work).await,
        Ok(SessionState::SignedOut)
    );
    let requests = server.received_requests().await.expect("requests");
    assert_eq!(requests.len(), 2, "more than the code and the sign-out");
    let _other = Profile::open(&profiles, settings.project(), PERSON).expect("closed profile");
    app.quit();

    // The profile is in use, so the part would fail if it opened that.
    let restarted = App::start_settled_with(&settings, &profiles, &store).await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    assert_eq!(restarted.part(), PartState::Ready);
    assert_eq!(*store.entry(), None);
    restarted.quit();
}

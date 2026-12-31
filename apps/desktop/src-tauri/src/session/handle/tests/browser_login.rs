//! Browser sign-ins that end while the app quits.

use tokio::sync::mpsc;

use super::super::super::actor::Actor;
use super::*;

#[tokio::test]
async fn quitting_waits_until_a_cancelled_browser_sign_in_is_recorded() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    let store = Arc::new(MemoryStore::default());
    let app = App::start_settled(&profiles, &store).await;
    let id = app.session.start_login().await.expect("started sign-in");

    store.refuses_removal.store(true, Ordering::SeqCst);
    let disk = app.service().vault.pause_record();
    let cancelling = app.session.cancel_login(id);
    tokio::pin!(cancelling);
    let first_poll = tokio::time::timeout(Duration::ZERO, &mut cancelling).await;
    assert!(first_poll.is_err(), "the disk has not answered");
    assert!(app.quit_during(disk));
    assert_eq!(cancelling.await, Ok(()));
    assert!(store.attempt().is_some(), "the store refused");

    store.refuses_removal.store(false, Ordering::SeqCst);
    let restarted = App::start_settled(&profiles, &store).await;
    assert_eq!(restarted.session.state(), SessionStatus::default());
    assert_eq!(*store.attempt(), None);
    restarted.quit();
}

#[tokio::test]
async fn a_cancel_that_reaches_a_closing_actor_still_counts() {
    let folder = TempDir::new().expect("folder");
    let profiles = folder.path().canonicalize().expect("path").join("profiles");
    let store = Arc::new(MemoryStore::default());
    let app = App::start_settled(&profiles, &store).await;
    let id = app.session.start_login().await.expect("started sign-in");
    let service = app.service();
    app.quit();

    let session = Session::new(Ok(Arc::clone(&service)), SessionState::SignedOut);
    let (holder, _released) = crossbeam_channel::bounded(0);
    let mut actor = Actor::new(service, session.clone(), mpsc::channel(4), holder);
    let (started, is_started) = crossbeam_channel::bounded(1);
    {
        let running = actor.run(started);
        tokio::pin!(running);
        until("the actor starts", || {
            running.as_mut().now_or_never().is_none() && is_started.try_recv().is_ok()
        })
        .await;
    }
    let shown = session.state().login.expect("the attempt before the quit");
    assert_eq!(shown.id, id);
    let cancelling = session.cancel_login(id);
    tokio::pin!(cancelling);
    assert!(cancelling.as_mut().now_or_never().is_none());
    actor.close().await;
    assert_eq!(cancelling.await, Ok(()));
    assert_eq!(*store.attempt(), None);
}

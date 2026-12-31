//! Browser sign-ins that end while the app quits, or while it finishes them.

use std::path::PathBuf;
use std::pin::Pin;
use std::sync::atomic::AtomicBool;
use std::time::SystemTime;

use tokio::sync::mpsc;
use url::Url;
use wiremock::MockServer;

use super::super::super::actor::Actor;
use super::super::super::{LoginAttempt, LoginStatus, NativeSettings};
use super::*;
use crate::host::HostError;
use crate::signals::SignalBus;
use fixtures::{RETURN_ADDRESS, launcher};

/// Longest wait for one call of the store.
const PATIENCE: Duration = Duration::from_secs(5);
const QUEUED_REQUESTS: usize = 8;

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

/// The session part without an app. Its actor runs only while the test polls it.
struct HandDriven {
    _folder: TempDir,
    profiles: PathBuf,
    server: MockServer,
    settings: NativeSettings,
    store: Arc<MemoryStore>,
    session: Session,
}

impl HandDriven {
    async fn new() -> Self {
        let folder = TempDir::new().expect("folder");
        let profiles = folder.path().canonicalize().expect("path").join("profiles");
        let server = issuing_server().await;
        let settings = settings_of(&server.uri());
        let store = Arc::new(MemoryStore::default());
        let signals = Arc::new(SignalBus::default());
        let launcher = launcher(PATIENCE, &settings, &profiles, &store, &signals);
        Self {
            _folder: folder,
            profiles,
            server,
            settings,
            store,
            session: launcher.session(),
        }
    }

    fn service(&self) -> Arc<Service> {
        self.session.shared().service.clone().expect("service")
    }

    fn actor(&self) -> Actor {
        let (holder, _released) = crossbeam_channel::bounded(0);
        let channel = mpsc::channel(QUEUED_REQUESTS);
        Actor::new(self.service(), self.session.clone(), channel, holder)
    }

    /// Whether a quit would still cancel a session that is not saved.
    fn is_sign_in_watched(&self) -> bool {
        let service = self.service();
        let watch = service.sign_in_watch.lock().expect("watch");
        watch.is_some()
    }

    /// How many requests the actor has not read yet.
    fn unread_requests(&self) -> usize {
        let requests = self.session.shared().requests.clone().expect("an actor");
        QUEUED_REQUESTS - requests.capacity()
    }

    /// Starts a sign-in, and comes back from the browser with a code.
    async fn come_back(&self, actor: Pin<&mut impl Future<Output = Option<HostError>>>) -> LoginId {
        let id = tokio::select! {
            _ = actor => panic!("the actor has ended"),
            started = self.session.start_login() => started.expect("started sign-in"),
        };
        let attempt = self.store.attempt().clone().expect("the attempt");
        let values = [("code", "code"), ("state", attempt.state().expose())];
        let link = Url::parse_with_params(RETURN_ADDRESS, values).expect("a link");
        self.service()
            .links
            .accept_return(&link)
            .expect("accepted link");
        id
    }
}

/// Polls the actor until `is_met`, and not once more.
async fn poll_until(
    mut actor: Pin<&mut (impl Future<Output = Option<HostError>> + Send)>,
    what: &str,
    mut is_met: impl FnMut() -> bool + Send,
) {
    until(what, || actor.as_mut().now_or_never().is_none() && is_met()).await;
}

#[tokio::test]
async fn a_cancel_while_the_profile_opens_signs_nobody_in() {
    let part = HandDriven::new().await;
    let mut actor = part.actor();
    let (started, _is_started) = crossbeam_channel::bounded(1);
    let running = actor.run(started);
    tokio::pin!(running);
    let id = part.come_back(running.as_mut()).await;
    // The profile opens as soon as the watch over the first save ends.
    poll_until(running.as_mut(), "the store confirms the session", || {
        part.store.entry().is_some() && !part.is_sign_in_watched()
    })
    .await;
    let shown = part.session.state();
    assert_eq!(shown.state, SessionState::SignedOut);
    let login = shown.login.expect("the sign-in");
    assert_eq!((login.id, login.status), (id, LoginStatus::Finishing));

    let is_online = Arc::new(AtomicBool::new(false));
    let (session, has_been_online) = (part.session.clone(), Arc::clone(&is_online));
    part.session.set_change_handler(move |_| {
        has_been_online.fetch_or(
            session.state().state == SessionState::Online,
            Ordering::SeqCst,
        );
    });
    // The request is there before the actor can see that the profile is open.
    let cancelling = part.session.cancel_login(id);
    tokio::pin!(cancelling);
    assert!(cancelling.as_mut().now_or_never().is_none());
    let cancelled = tokio::select! {
        _ = running.as_mut() => panic!("the actor has ended"),
        cancelled = cancelling => cancelled,
    };
    assert_eq!(cancelled, Ok(()));
    assert_eq!(part.session.state(), SessionStatus::default());
    assert_eq!(*part.store.entry(), None);
    // The answer to this request follows everything that came before it.
    let renewed = tokio::select! {
        _ = running.as_mut() => panic!("the actor has ended"),
        renewed = part.session.refresh(RefreshReason::Work) => renewed,
    };
    assert_eq!(renewed, Ok(SessionState::SignedOut));
    assert!(
        !is_online.load(Ordering::SeqCst),
        "the person was signed in"
    );
    Profile::open(&part.profiles, part.settings.project(), PERSON).expect("closed profile");
    until("the server hears of it", || {
        is_signed_out(&part.server).now_or_never() == Some(true)
    })
    .await;
}

#[tokio::test]
async fn requests_during_the_save_are_answered_after_it() {
    let part = HandDriven::new().await;
    let saving = part.store.pause_save();
    let mut actor = part.actor();
    let (started, _is_started) = crossbeam_channel::bounded(1);
    let running = actor.run(started);
    tokio::pin!(running);
    part.come_back(running.as_mut()).await;
    poll_until(running.as_mut(), "the store saves the session", || {
        part.store.has_begun_save()
    })
    .await;

    let unknown = LoginAttempt::start(SystemTime::now()).id();
    let asking = async {
        tokio::join!(
            part.session.start_login(),
            part.session.cancel_login(unknown),
            part.session.refresh(RefreshReason::Work),
        )
    };
    tokio::pin!(asking);
    assert!(asking.as_mut().now_or_never().is_none());
    poll_until(running.as_mut(), "the actor reads them", || {
        part.unread_requests() == 0
    })
    .await;
    assert!(asking.as_mut().now_or_never().is_none());
    let login = part.session.state().login.expect("the sign-in");
    assert_eq!(login.status, LoginStatus::Finishing);

    drop(saving);
    let answers = tokio::select! {
        _ = running.as_mut() => panic!("the actor has ended"),
        answers = asking => answers,
    };
    let expected = (
        Err(SessionError::AlreadySignedIn),
        Ok(()),
        // This server renews every session.
        Ok(SessionState::Online),
    );
    assert_eq!(answers, expected);
}

#[tokio::test]
async fn a_sign_out_during_the_save_leaves_the_sign_in_after_it() {
    let part = HandDriven::new().await;
    let saving = part.store.pause_save();
    let mut actor = part.actor();
    let (started, _is_started) = crossbeam_channel::bounded(1);
    let running = actor.run(started);
    tokio::pin!(running);
    part.come_back(running.as_mut()).await;
    poll_until(running.as_mut(), "the store saves the session", || {
        part.store.has_begun_save()
    })
    .await;

    let earlier = part.session.refresh(RefreshReason::Work);
    let signing_out = part.session.sign_out();
    let later = part.session.sign_in("code", "verifier");
    tokio::pin!(earlier, signing_out, later);
    assert!(earlier.as_mut().now_or_never().is_none());
    until("the sign-out waits for the actor", || {
        signing_out.as_mut().now_or_never().is_none() && part.unread_requests() == 2
    })
    .await;
    assert!(later.as_mut().now_or_never().is_none());
    assert!(running.as_mut().now_or_never().is_none());

    drop(saving);
    let answers = tokio::select! {
        _ = running.as_mut() => panic!("the actor has ended"),
        answers = async { tokio::join!(earlier, signing_out, later) } => answers,
    };
    let expected = (
        Ok(SessionState::SignedOut),
        Ok(()),
        Ok(SessionState::Online),
    );
    assert_eq!(answers, expected);
    assert!(part.store.entry().is_some());
}

#[tokio::test]
async fn a_cancel_outlasts_a_retry() {
    for is_cancelled in [true, false] {
        let part = HandDriven::new().await;
        part.store.refuses_save.store(true, Ordering::SeqCst);
        let mut actor = part.actor();
        let id = {
            let (started, _is_started) = crossbeam_channel::bounded(1);
            let running = actor.run(started);
            tokio::pin!(running);
            let id = part.come_back(running.as_mut()).await;
            assert!(running.await.is_some(), "the part has not failed");
            id
        };
        let cancelling = part.session.cancel_login(id);
        tokio::pin!(cancelling);
        if is_cancelled {
            assert!(cancelling.as_mut().now_or_never().is_none());
        }
        actor.close().await;
        if is_cancelled {
            assert_eq!(cancelling.await, Ok(()));
        }

        part.store.refuses_save.store(false, Ordering::SeqCst);
        let mut retried = part.actor();
        let (started, is_started) = crossbeam_channel::bounded(1);
        {
            let running = retried.run(started);
            tokio::pin!(running);
            poll_until(running, "the retry starts", || {
                is_started.try_recv().is_ok()
            })
            .await;
        }
        let identity = part.session.state().identity;
        let expected = (!is_cancelled).then_some(PERSON);
        assert_eq!(identity.map(|identity| identity.person), expected);
        assert_eq!(part.store.entry().is_some(), !is_cancelled);
        assert_eq!(is_signed_out(&part.server).await, is_cancelled);
        retried.close().await;
    }
}

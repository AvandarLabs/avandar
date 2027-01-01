//! The app's one handle to its session, whichever actor serves it.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};
use tokio::sync::{mpsc, oneshot};

use super::request::{RefreshReason, Reply, Request};
use super::service::Service;
use super::sign_out::sign_out;
use super::vault::AnnouncedSignOut;
use super::{Identity, Login, LoginFailure, LoginId, SessionError};

/// How the app stands with the sign-in server.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SessionState {
    /// Nobody is signed in on this computer.
    #[default]
    SignedOut,
    /// The session is being renewed. What was open stays open.
    Refreshing,
    /// The server confirmed the session.
    Online,
    /// This computer knows the person, and the server could not be asked.
    OfflineKnown,
    /// The server ended the session. The person must sign in again.
    Rejected,
    /// The credential store is locked, refuses access or fails, so nobody
    /// knows whether a person is signed in.
    StoreLocked,
}

impl SessionState {
    /// Whether a browser sign-in can be shown beside this state. That is so
    /// while nobody is signed in, and the app knows that.
    pub(crate) const fn can_have_login(self) -> bool {
        match self {
            Self::SignedOut | Self::Rejected => true,
            Self::Refreshing | Self::Online | Self::OfflineKnown | Self::StoreLocked => false,
        }
    }
}

/// The session as the app may show it. It never holds a token.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct SessionStatus {
    /// How the app stands with the sign-in server.
    pub state: SessionState,
    /// The person, if this computer knows one.
    pub identity: Option<Identity>,
    /// Why a sign-out beside a failed session part did not finish. The part
    /// then fails for this reason, because its next start ends the sign-out.
    pub sign_out_error: Option<SessionError>,
    /// Set for the status with which an actor gave up. The host shows it only
    /// together with the failure of the session part.
    pub comes_with_failure: bool,
    /// The newest browser sign-in, while nobody is signed in.
    pub login: Option<Login>,
}

impl SessionStatus {
    /// The status that an actor shows. An actor reports the failure of its part
    /// itself, also after a sign-out.
    pub(super) const fn new(state: SessionState, identity: Option<Identity>) -> Self {
        Self {
            state,
            identity,
            sign_out_error: None,
            comes_with_failure: false,
            login: None,
        }
    }
}

/// What the host has to do about a change of the session.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SessionChange {
    /// Show the new status.
    Status,
    /// Show that nobody is signed in, and start the session part again. A
    /// sign-out has ended while no actor ran, so the reason why the part stopped
    /// is gone with the person.
    SignedOutAlone,
    /// Record why a browser sign-in failed. The status only says how it stands.
    LoginFailed(LoginFailure),
}

type ChangeHandler = Arc<dyn Fn(SessionChange) + Send + Sync>;

struct Shared {
    status: SessionStatus,
    /// Number of the newest actor's run. Only that actor may change the status.
    run: u64,
    requests: Option<mpsc::Sender<Request>>,
    /// Lets a sign-out work without an actor. Otherwise it says why nobody can
    /// sign in or out.
    service: Result<Arc<Service>, SessionError>,
    on_change: Option<ChangeHandler>,
}

impl Shared {
    fn has_actor(&self) -> bool {
        self.requests
            .as_ref()
            .is_some_and(|requests| !requests.is_closed())
    }
}

/// Reads and changes the session. Every clone reaches the same session, also
/// after the part was started again.
///
/// The status outlives a failed part, so that a locked credential store never
/// looks like a signed-out person.
#[derive(Clone)]
pub struct Session {
    shared: Arc<Mutex<Shared>>,
}

impl Session {
    /// Prepares the handle. Without a service nobody can sign in, and `state`
    /// says what the app knows about a person then.
    pub(super) fn new(service: Result<Arc<Service>, SessionError>, state: SessionState) -> Self {
        let shared = Shared {
            status: SessionStatus::new(state, None),
            run: 0,
            requests: None,
            service,
            on_change: None,
        };
        Self {
            shared: Arc::new(Mutex::new(shared)),
        }
    }

    /// The current state and identity. This reads memory only.
    #[must_use]
    pub fn state(&self) -> SessionStatus {
        self.shared().status.clone()
    }

    /// Calls `handler` after every published change of [`Self::state`], and with
    /// the cause of every failed browser sign-in. The handler must not wait for
    /// the session.
    pub fn set_change_handler(&self, handler: impl Fn(SessionChange) + Send + Sync + 'static) {
        self.shared().on_change = Some(Arc::new(handler));
    }

    /// Lets quitting wait, within its limit, for every value that `delay`
    /// returned until it is dropped.
    pub(crate) fn set_quit_delay(&self, delay: impl Fn() -> Box<dyn Send> + Send + Sync + 'static) {
        let service = self.shared().service.clone();
        // Without a service there is nothing to wait for.
        if let Ok(service) = service {
            *service
                .quit_delay
                .lock()
                .unwrap_or_else(PoisonError::into_inner) = Some(Arc::new(delay));
        }
    }

    /// Renews the session. Everyone who asks while a renewal runs shares it.
    ///
    /// Returns [`SessionState::SignedOut`] when nobody is signed in.
    ///
    /// # Errors
    /// Returns why the renewal did not finish. Only
    /// [`SessionError::Rejected`] ends the session. After any connection
    /// failure the person stays known, and the session renews itself later.
    pub async fn refresh(&self, reason: RefreshReason) -> Result<SessionState, SessionError> {
        self.ask(|reply| Request::Refresh {
            reason,
            reply: Some(reply),
        })
        .await
    }

    /// Trades a one-time code for the app's own session, stores it, and opens
    /// the person's profile.
    ///
    /// Returns [`SessionState::SignedOut`] when a later sign-out or a quit
    /// cancelled it.
    ///
    /// # Errors
    /// Returns [`SessionError::Rejected`] for a refused code, and a connection
    /// or store failure otherwise. [`SessionError::NotRunning`] means that the
    /// profile could not be opened. The state of the session part says why.
    pub async fn sign_in(&self, code: &str, verifier: &str) -> Result<SessionState, SessionError> {
        let (code, verifier) = (code.to_owned(), verifier.to_owned());
        self.ask(|reply| Request::SignIn {
            code,
            verifier,
            reply,
        })
        .await
    }

    /// Starts a sign-in in the person's browser, in the place of an earlier one,
    /// and opens the page. The person has ten minutes. [`Self::state`] says how
    /// the sign-in stands, also when no browser opened.
    ///
    /// # Errors
    /// Returns [`SessionError::AlreadySignedIn`] while a person is signed in, and
    /// a store failure when the sign-in cannot be saved. Nothing opens then. An
    /// app without a session service returns the reason why it has none.
    pub async fn start_login(&self) -> Result<LoginId, SessionError> {
        if let Err(error) = &self.shared().service {
            return Err(*error);
        }
        self.ask(|reply| Request::StartLogin { reply }).await
    }

    /// Ends the browser sign-in with this ID, so that no link can finish it any
    /// more. A session that it has brought by now ends too. Nothing happens if a
    /// newer sign-in has replaced it or if the app shows the person as signed in.
    ///
    /// # Errors
    /// Returns a store failure when the next start of the app could take the
    /// sign-in up again.
    pub async fn cancel_login(&self, id: LoginId) -> Result<(), SessionError> {
        self.ask(|reply| Request::CancelLogin { id, reply }).await
    }

    /// Records the sign-out on this computer, closes the profile, and removes
    /// the refresh token and the identity. The server hears of it once it is
    /// recorded, also when the store refuses, and as soon as it can be reached.
    ///
    /// This also works after the session part has failed. The part then starts
    /// again, so that the next person can sign in. Once it has begun, a sign-out
    /// ends also when nobody waits for this future any more.
    ///
    /// # Errors
    /// Returns a store failure when the credentials are still on this computer.
    /// The session part then fails, and its next start removes them before it
    /// opens anything. An app without a session service signs nobody out, and
    /// returns the reason why it has none.
    pub async fn sign_out(&self) -> Result<(), SessionError> {
        let service = self.shared().service.clone()?;
        let delayed_quit = service.delay_quit();
        let session = self.clone();
        let signing_out = tauri::async_runtime::spawn(async move {
            // Before anything that can wait or fail, so that the next start
            // knows of it.
            let announced = service.vault.announce_sign_out().await;
            // Without a record, only the removal itself outlasts a quit.
            let delayed_quit = delayed_quit.filter(|_| !announced.is_recorded);
            let answer = session.carry_out_sign_out(&service, announced).await;
            drop(delayed_quit);
            answer
        });
        signing_out
            .await
            .unwrap_or(Err(SessionError::StoreUnavailable))
    }

    async fn carry_out_sign_out(
        &self,
        service: &Arc<Service>,
        announced: AnnouncedSignOut,
    ) -> Result<(), SessionError> {
        loop {
            match self
                .ask(|reply| Request::SignOut { announced, reply })
                .await
            {
                Err(SessionError::NotRunning) => {}
                answered => return answered,
            }
            // The actor failed before it came to this request, or none runs.
            if let Some(signing_out) = self.sign_out_without_actor(service, announced) {
                return signing_out.finish(self).await;
            }
        }
    }

    /// Starts to sign out beside a failed session part. Returns nothing when an
    /// actor runs after all.
    fn sign_out_without_actor(
        &self,
        service: &Arc<Service>,
        announced: AnnouncedSignOut,
    ) -> Option<LoneSignOut> {
        let shared = self.shared();
        if shared.has_actor() {
            return None;
        }
        let (reply, removed) = oneshot::channel();
        // An actor that starts after this lock finds the removal in the vault.
        drop(sign_out(service, announced, None, reply));
        Some(LoneSignOut {
            run: shared.run,
            identity: shared.status.identity.clone(),
            removed,
        })
    }

    async fn ask<T>(&self, request: impl FnOnce(Reply<T>) -> Request) -> Result<T, SessionError> {
        let requests = self.shared().requests.clone();
        let (reply, answer) = oneshot::channel();
        requests
            .ok_or(SessionError::NotRunning)?
            .send(request(reply))
            .await
            .map_err(|_| SessionError::NotRunning)?;
        answer.await.unwrap_or(Err(SessionError::NotRunning))
    }

    /// Sends later requests to a new actor. Returns the number of its run.
    pub(super) fn attach(&self, requests: mpsc::Sender<Request>) -> u64 {
        let mut shared = self.shared();
        shared.run += 1;
        shared.requests = Some(requests);
        shared.run
    }

    /// Ends the service of one actor, unless a newer one replaced it.
    pub(super) fn detach(&self, run: u64) {
        let mut shared = self.shared();
        if shared.run == run {
            shared.requests = None;
        }
    }

    /// Shows a status, unless a newer actor replaced the caller.
    pub(super) fn publish(&self, run: u64, status: SessionStatus) {
        self.record(run, status);
        self.report(SessionChange::Status);
    }

    /// Shows the end of a sign-out that no actor carried out. An actor that
    /// runs by now has found the removal in the vault, and goes on.
    fn publish_signed_out(&self, run: u64) {
        self.record(run, SessionStatus::default());
        let change = if self.shared().has_actor() {
            SessionChange::Status
        } else {
            SessionChange::SignedOutAlone
        };
        self.report(change);
    }

    /// Tells the host of a change.
    pub(super) fn report(&self, change: SessionChange) {
        // The host reads the status in the handler, so the lock must be free.
        let on_change = self.shared().on_change.clone();
        if let Some(on_change) = on_change {
            on_change(change);
        }
    }

    /// Keeps a status that comes with a failure of the session part. The host
    /// shows both at once when it hears of the failure.
    pub(super) fn record(&self, run: u64, status: SessionStatus) {
        let mut shared = self.shared();
        if shared.run == run {
            shared.status = status;
        }
    }

    fn shared(&self) -> MutexGuard<'_, Shared> {
        self.shared.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// A sign-out that no actor carries out.
struct LoneSignOut {
    /// The newest run of an actor when it began.
    run: u64,
    identity: Option<Identity>,
    removed: oneshot::Receiver<Result<(), SessionError>>,
}

impl LoneSignOut {
    /// Waits for the store, and shows the outcome.
    async fn finish(self, session: &Session) -> Result<(), SessionError> {
        let removed = self
            .removed
            .await
            .unwrap_or(Err(SessionError::StoreUnavailable));
        match removed {
            Ok(()) => session.publish_signed_out(self.run),
            Err(error) => session.publish(
                self.run,
                SessionStatus {
                    state: SessionState::StoreLocked,
                    identity: self.identity,
                    sign_out_error: Some(error),
                    ..SessionStatus::default()
                },
            ),
        }
        removed
    }
}

#[cfg(test)]
mod tests;

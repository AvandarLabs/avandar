//! The browser sign-in, from the page that opens to the link that answers it.

use std::convert::Infallible;
use std::future::Future;
use std::io;
use std::sync::Arc;

use tokio::task::spawn_blocking;
use tokio::time::Instant;

use super::super::failure::Failure;
use super::super::person::Exchange;
use super::super::request::{Reply, Request, forward_signals};
use super::super::service::Service;
use super::super::sign_out::{Ended, Holder, end_cancelled_session};
use super::super::{
    Login, LoginAttempt, LoginFailure, LoginId, LoginStatus, SessionChange, SessionError,
    SessionState, Token,
};
use super::Actor;
use crate::signals::SignalKind;

/// The newest browser sign-in.
pub(super) struct BrowserLogin {
    shown: Login,
    /// Present while the attempt waits for its link.
    waiting: Option<Waiting>,
    /// Whether the exchange has brought the new session.
    has_session: bool,
}

struct Waiting {
    attempt: LoginAttempt,
    end: Instant,
    /// Ends the thread that asks for a look at the clock after each wake.
    /// Without the thread, the next link brings that look.
    _wakes: Option<crossbeam_channel::Sender<Infallible>>,
}

impl BrowserLogin {
    /// When the attempt is over, if the computer does not sleep until then.
    pub(super) fn end(&self) -> Option<Instant> {
        self.waiting.as_ref().map(|waiting| waiting.end)
    }

    /// Whether the store could still hold the attempt.
    const fn is_open(&self) -> bool {
        matches!(
            self.shown.status,
            LoginStatus::Waiting | LoginStatus::Finishing
        )
    }
}

impl Actor {
    /// Takes up the attempt that an earlier run or an earlier actor left.
    pub(super) async fn load_login(&mut self) -> Result<(), Failure> {
        let attempt = self
            .service
            .vault
            .load_attempt()
            .await
            .map_err(|error| Failure::store(error, None))?;
        if let Some(attempt) = attempt {
            self.wait_for_link(attempt);
        }
        Ok(())
    }

    /// Saves a new attempt, and only then opens the page in the browser.
    pub(super) async fn start_login(&mut self, reply: Reply<LoginId>) {
        if self.service.people.stored().is_some() {
            let _ = reply.send(Err(SessionError::AlreadySignedIn));
            return;
        }
        self.forget_login();
        let attempt = LoginAttempt::start((self.service.clock)());
        let started = match self.service.vault.save_attempt(attempt.clone()).await {
            Ok(true) => Ok(attempt.id()),
            // The sign-out that has ended it comes next.
            Ok(false) => Err(SessionError::NotRunning),
            Err(error) => {
                // The store can still hold the attempt before it, or take this
                // one later.
                drop(end_attempt(&self.service, self.holder.clone()));
                Err(error)
            }
        };
        if started.is_ok() {
            self.wait_for_link(attempt);
        }
        self.publish_login();
        let _ = reply.send(started);
        self.open_page();
    }

    /// Shows the attempt as waiting, or as expired if its time is over.
    fn wait_for_link(&mut self, attempt: LoginAttempt) {
        let Some(left) = attempt.time_left((self.service.clock)()) else {
            self.login = Some(BrowserLogin {
                shown: attempt.as_login(LoginStatus::Expired),
                waiting: None,
                has_session: false,
            });
            self.service.links.clear();
            drop(end_attempt(&self.service, self.holder.clone()));
            return;
        };
        let wakes = forward_signals(
            "avandar-login-wakes",
            self.service.signals.subscribe(),
            self.own_requests.clone(),
            |signal| match signal {
                SignalKind::Wake => Some(Request::CheckLogin),
                SignalKind::Start
                | SignalKind::Foreground
                | SignalKind::Network
                | SignalKind::BeforeClose
                | SignalKind::BeforeUpdate => None,
            },
        );
        self.login = Some(BrowserLogin {
            shown: attempt.as_login(LoginStatus::Waiting),
            waiting: Some(Waiting {
                attempt,
                end: Instant::now() + left,
                _wakes: wakes.ok(),
            }),
            has_session: false,
        });
    }

    /// Opens the sign-in page of the attempt that waits, off the async threads.
    fn open_page(&self) {
        let Some(Waiting { attempt, .. }) =
            self.login.as_ref().and_then(|login| login.waiting.as_ref())
        else {
            return;
        };
        let address = self
            .service
            .server
            .authorize_address(&attempt.challenge(), attempt.state().expose());
        let id = attempt.id();
        let open_browser = Arc::clone(&self.service.open_browser);
        let requests = self.own_requests.clone();
        spawn_blocking(move || {
            if let Err(error) = open_browser(&address) {
                // Only the kind goes on. The text can hold the address, because
                // on macOS it repeats the command that failed.
                let kind = error.kind();
                let _ = requests.blocking_send(Request::BrowserNotOpened { id, kind });
            }
        });
    }

    pub(super) fn end_unopened_login(&mut self, id: LoginId, kind: io::ErrorKind) {
        if self.is_newest_login(id) {
            self.record_login_failure(LoginFailure::BrowserNotOpened(kind));
            self.end_login(LoginStatus::BrowserNotOpened);
        }
    }

    /// Asks the computer's clock whether the attempt is over.
    pub(super) fn check_login(&mut self) {
        let now = (self.service.clock)();
        let waiting = self.login.as_mut().and_then(|login| login.waiting.as_mut());
        let Some(waiting) = waiting else {
            return;
        };
        match waiting.attempt.time_left(now) {
            Some(left) => waiting.end = Instant::now() + left,
            None => self.end_login(LoginStatus::Expired),
        }
    }

    /// Looks at the links that have arrived. The first one that belongs to the
    /// attempt ends the wait, and every other one does nothing.
    pub(super) async fn answer_login(&mut self) -> Result<(), Failure> {
        self.check_login();
        while let Some(link) = self.service.links.take_first() {
            let waiting = self.login.as_ref().and_then(|login| login.waiting.as_ref());
            if !waiting.is_some_and(|waiting| link.answers(&waiting.attempt)) {
                continue;
            }
            if let Some(code) = link.into_code() {
                return self.finish_login(&code).await;
            }
            self.end_login(LoginStatus::Refused);
        }
        Ok(())
    }

    /// Removes the attempt from the store, so that no crash can bring it back,
    /// and then signs in with the code and the stored verifier. The sign-in stays
    /// until the app shows the person, so that a cancel still finds it.
    async fn finish_login(&mut self, code: &Token) -> Result<(), Failure> {
        let Some(login) = &mut self.login else {
            return Ok(());
        };
        let Some(Waiting { attempt, .. }) = login.waiting.take() else {
            return Ok(());
        };
        let id = login.shown.id;
        self.service.links.clear();
        self.show_login_status(LoginStatus::Finishing);
        let ending = end_attempt(&self.service, self.holder.clone());
        let Some(ended) = self.finish_unless_ended(ending, Some(id)).await else {
            return Ok(());
        };
        ended.removed.map_err(|error| Failure::store(error, None))?;
        let verifier = attempt.into_verifier();
        // Leaving drops it, and that ends a session that nobody takes.
        let mut exchange = Exchange::start(
            &self.service,
            code.expose().to_owned(),
            verifier.expose().to_owned(),
        );
        let exchanged = self
            .finish_unless_ended(&mut exchange.outcome, Some(id))
            .await;
        let Some(exchanged) = exchanged else {
            return Ok(());
        };
        let error = match exchanged.unwrap_or(Err(SessionError::NotRunning)) {
            Ok(session) => {
                if let Some(login) = &mut self.login {
                    login.has_session = true;
                }
                return self.adopt(session, Some(id)).await;
            }
            Err(error) => error,
        };
        let status = match error {
            SessionError::Rejected => LoginStatus::Refused,
            SessionError::Network
            | SessionError::Timeout
            | SessionError::Proxy
            | SessionError::Server
            | SessionError::NotRunning
            | SessionError::SessionNotConfigured
            | SessionError::StoreLocked
            | SessionError::StoreDenied { .. }
            | SessionError::StoreUnavailable
            | SessionError::AlreadySignedIn
            | SessionError::LinkRefused => LoginStatus::ConnectionFailed,
        };
        self.record_login_failure(LoginFailure::NoSession(error));
        self.show_login_status(status);
        Ok(())
    }

    /// Ends the attempt that waits, for the reason that the app shows.
    pub(super) fn end_login(&mut self, status: LoginStatus) {
        let waiting = self.login.as_mut().and_then(|login| login.waiting.take());
        if waiting.is_none() {
            return;
        }
        self.service.links.clear();
        drop(end_attempt(&self.service, self.holder.clone()));
        self.show_login_status(status);
    }

    /// Ends the browser sign-in that the person no longer wants.
    pub(super) fn cancel_login(&mut self, id: LoginId, reply: Reply<()>) {
        let is_newest = self.is_newest_login(id);
        self.finish_cancel(id, reply);
        if is_newest {
            self.publish_login();
        }
    }

    /// Carries out the cancels that arrived too late for [`Actor::serve`], so
    /// that the next start of the app does not wait for their links.
    pub(super) fn finish_late_cancels(&mut self) {
        let mut requests = std::mem::take(&mut self.postponed);
        while let Ok(request) = self.requests.try_recv() {
            requests.push_back(request);
        }
        for request in requests {
            if let Request::CancelLogin { id, reply } = request {
                self.finish_cancel(id, reply);
            } else {
                self.postponed.push_back(request);
            }
        }
    }

    fn finish_cancel(&mut self, id: LoginId, reply: Reply<()>) {
        let Some(login) = self.login.take_if(|login| login.shown.id == id) else {
            let _ = reply.send(Ok(()));
            return;
        };
        self.service.links.clear();
        let holder = self.holder.clone();
        if login.has_session {
            answer_cancel(end_cancelled_session(&self.service, holder), reply);
        } else if login.is_open() {
            answer_cancel(end_attempt(&self.service, holder), reply);
        } else {
            let _ = reply.send(Ok(()));
        }
    }

    /// Ends the browser sign-in, because a person is signed in by now.
    pub(super) fn replace_login(&mut self) {
        let is_waiting = self
            .login
            .as_ref()
            .is_some_and(|login| login.waiting.is_some());
        self.forget_login();
        if is_waiting {
            drop(end_attempt(&self.service, self.holder.clone()));
        }
    }

    /// Drops the browser sign-in and its links from memory only.
    pub(super) fn forget_login(&mut self) {
        self.login = None;
        self.service.links.clear();
    }

    fn is_newest_login(&self, id: LoginId) -> bool {
        self.login
            .as_ref()
            .is_some_and(|login| login.shown.id == id)
    }

    /// The browser sign-in as a status with `state` may carry it.
    pub(super) fn shown_login(&self, state: SessionState) -> Option<Login> {
        self.login
            .as_ref()
            .filter(|_| state.can_have_login())
            .map(|login| login.shown)
    }

    /// Keeps the cause for the diagnostics, because several causes share one
    /// status.
    fn record_login_failure(&self, failure: LoginFailure) {
        self.session.report(SessionChange::LoginFailed(failure));
    }

    fn show_login_status(&mut self, status: LoginStatus) {
        if let Some(login) = &mut self.login {
            login.shown.status = status;
        }
        self.publish_login();
    }

    /// Shows the browser sign-in beside the state that the app shows now.
    fn publish_login(&self) {
        let shown = self.session.state();
        self.publish(shown.state, shown.identity);
    }
}

/// Answers a cancel, with success once the end is recorded or the store has
/// carried it out, and with the store's error otherwise.
fn answer_cancel(ending: impl Future<Output = Ended> + Send + 'static, reply: Reply<()>) {
    tauri::async_runtime::spawn(async move {
        let ended = ending.await;
        let _ = reply.send(if ended.is_recorded {
            Ok(())
        } else {
            ended.removed
        });
    });
}

/// Ends the attempt that the store holds. It never counts again from this call
/// on. The rest runs on its own, because a closing actor must not stop it.
///
/// Through `holder`, quitting waits for the record. Without a record only the
/// removal outlasts a quit, so quitting waits for that instead.
fn end_attempt(
    service: &Arc<Service>,
    holder: Holder,
) -> impl Future<Output = Ended> + Send + use<> {
    service.vault.request_attempt_end();
    let service = Arc::clone(service);
    let ending = tauri::async_runtime::spawn(async move {
        let is_recorded = service.vault.record_attempt_end().await;
        let holder = Some(holder).filter(|_| !is_recorded);
        let removed = service.vault.remove_attempt().await;
        drop(holder);
        Ended {
            is_recorded,
            removed,
        }
    });
    async { ending.await.unwrap_or(Ended::UNKNOWN) }
}

//! The one task that owns the session, its renewals and the open profile.

use std::collections::VecDeque;
use std::pin::pin;
use std::sync::Arc;

use tokio::sync::mpsc;
use tokio::task::spawn_blocking;
use tokio::time::Instant;

use self::login::BrowserLogin;
use super::failure::Failure;
use super::open_profile::OpenProfile;
use super::request::{Reply, Request};
use super::service::Service;
use super::sign_out::{Holder, finish_sign_out, sign_out};
use super::vault::AnnouncedSignOut;
use super::{
    Identity, LoginId, LoginStatus, RefreshReason, Session, SessionError, SessionState,
    SessionStatus,
};
use crate::backoff::Backoff;
use crate::host::HostError;

mod login;
mod renewal;
mod sign_in;

/// What the actor does again by itself after a pause.
#[derive(Clone, Copy)]
enum Repeat {
    /// Asks itself for [`RefreshReason::Retry`]. That renews, or removes what
    /// the store kept of a rejected session.
    Refresh,
    /// Saves a renewed session that the store has refused once.
    Save,
}

/// What the actor does next.
enum Task {
    Serve(Request),
    Save,
    /// Look at the links that the browser has sent back.
    AnswerLogin,
    /// The browser sign-in has taken too long.
    EndLogin,
}

pub(super) struct Actor {
    service: Arc<Service>,
    session: Session,
    /// Number of this actor's run.
    run: u64,
    requests: mpsc::Receiver<Request>,
    /// Requests that arrived during another one. They come before `requests`.
    postponed: VecDeque<Request>,
    /// Lets other threads turn signals, and the outcome of their work, into
    /// requests.
    own_requests: mpsc::Sender<Request>,
    /// Copied into everything that can hold the profile, and into a removal
    /// from the store.
    holder: Holder,
    profile: Option<OpenProfile>,
    /// Answers a wish for renewal while nobody is signed in.
    without_person: Result<SessionState, SessionError>,
    waiters: Vec<Reply<SessionState>>,
    retry: Backoff,
    /// What the actor repeats next by itself, and when that is due.
    repeat: Option<(Instant, Repeat)>,
    /// The newest browser sign-in, until a person is signed in.
    login: Option<BrowserLogin>,
}

impl Actor {
    /// Takes over the session from any earlier actor. `holder` lives as long as
    /// anything of this actor can hold a profile.
    pub(super) fn new(
        service: Arc<Service>,
        session: Session,
        (own_requests, requests): (mpsc::Sender<Request>, mpsc::Receiver<Request>),
        holder: Holder,
    ) -> Self {
        Self {
            run: session.attach(own_requests.clone()),
            retry: service.retry,
            service,
            session,
            requests,
            postponed: VecDeque::new(),
            own_requests,
            holder,
            profile: None,
            without_person: Ok(SessionState::SignedOut),
            waiters: Vec::new(),
            repeat: None,
            login: None,
        }
    }

    /// Frees the profile and refuses later requests.
    pub(super) async fn close(mut self) {
        self.finish_late_cancels();
        self.close_profile().await;
        self.session.detach(self.run);
    }

    /// Returns the failure that ended the service after a successful start.
    pub(super) async fn run(
        &mut self,
        started: crossbeam_channel::Sender<Result<(), HostError>>,
    ) -> Option<HostError> {
        if let Err(failure) = self.open_known_person().await {
            let error = self.give_up(failure);
            self.close_profile().await;
            let _ = started.send(Err(error));
            return None;
        }
        let _ = started.send(Ok(()));
        let failure = self.serve().await?;
        Some(self.give_up(failure))
    }

    /// Opens the profile of the person in the credential store. An identity of
    /// another project counts as signed out, and nothing is opened or sent. An
    /// unfinished sign-out comes before all of this, and leaves nobody to open.
    /// Without a person, a browser sign-in may still wait for its link.
    async fn open_known_person(&mut self) -> Result<(), Failure> {
        if self.finish_open_sign_out().await? {
            self.load_login().await?;
            self.publish(SessionState::SignedOut, None);
            return Ok(());
        }
        let stored = self
            .service
            .vault
            .load()
            .await
            .map_err(|error| Failure::store(error, None))?
            .filter(|stored| stored.identity.project == self.service.server.project());
        if self.service.vault.has_requested_removal() {
            // The app quit during the save, and that signed everyone out.
            self.publish(SessionState::SignedOut, None);
            return Ok(());
        }
        // Loading also saved what an earlier actor could not save.
        self.finish_saved_sign_in();
        let identity = stored.as_ref().map(|stored| stored.identity.clone());
        self.service.people.set_current(stored.map(Into::into));
        let Some(identity) = identity else {
            self.load_login().await?;
            self.publish(SessionState::SignedOut, None);
            return Ok(());
        };
        self.open_profile(&identity, None).await?;
        self.publish(SessionState::Refreshing, Some(identity));
        Ok(())
    }

    /// Finishes a sign-out that was left open. Returns whether there was one.
    async fn finish_open_sign_out(&self) -> Result<bool, Failure> {
        let finished = async {
            let is_open = self.service.vault.has_unfinished_removal().await?;
            if is_open {
                finish_sign_out(&self.service, self.holder.clone()).await?;
            }
            Ok(is_open)
        };
        finished.await.map_err(|error| Failure::store(error, None))
    }

    /// Returns a failure, or nothing when no request can arrive any more.
    async fn serve(&mut self) -> Option<Failure> {
        if self.service.people.stored().is_some() {
            self.postponed.push_back(Request::Refresh {
                reason: RefreshReason::Start,
                reply: None,
            });
        }
        // Links can have come before this actor, also before an earlier one.
        if let Err(failure) = self.answer_login().await {
            return Some(failure);
        }
        loop {
            let task = match self.postponed.pop_front() {
                Some(request) => Task::Serve(request),
                None => self.next_task().await?,
            };
            let served = match task {
                Task::Serve(Request::Refresh { reason, reply }) => {
                    self.refresh(reason, reply).await
                }
                Task::Serve(Request::SignIn {
                    code,
                    verifier,
                    reply,
                }) => self.sign_in(code, verifier, reply).await,
                Task::Serve(Request::SignOut { announced, reply }) => {
                    self.sign_out(announced, reply).await
                }
                Task::Serve(Request::StartLogin { reply }) => {
                    self.start_login(reply).await;
                    Ok(())
                }
                Task::Serve(Request::CancelLogin { id, reply }) => {
                    self.cancel_login(id, reply);
                    Ok(())
                }
                Task::Serve(Request::CheckLogin) => {
                    self.check_login();
                    Ok(())
                }
                Task::Serve(Request::BrowserNotOpened { id, kind }) => {
                    self.end_unopened_login(id, kind);
                    Ok(())
                }
                Task::Save => self.save_again().await,
                Task::AnswerLogin => self.answer_login().await,
                Task::EndLogin => {
                    self.end_login(LoginStatus::Expired);
                    Ok(())
                }
            };
            if let Err(failure) = served {
                return Some(failure);
            }
        }
    }

    async fn next_task(&mut self) -> Option<Task> {
        let repeat = self.repeat;
        let due = async move {
            match repeat {
                Some((at, repeat)) => {
                    tokio::time::sleep_until(at).await;
                    repeat
                }
                None => std::future::pending().await,
            }
        };
        let login_end = self.login.as_ref().and_then(BrowserLogin::end);
        let login_ended = async move {
            match login_end {
                Some(at) => tokio::time::sleep_until(at).await,
                None => std::future::pending().await,
            }
        };
        tokio::select! {
            biased;
            // A cancel or a sign-out comes before a link that arrived with it.
            request = self.requests.recv() => request.map(Task::Serve),
            () = self.service.links.arrival() => Some(Task::AnswerLogin),
            () = login_ended => Some(Task::EndLogin),
            repeat = due => Some(match repeat {
                Repeat::Refresh => Task::Serve(Request::Refresh {
                    reason: RefreshReason::Retry,
                    reply: None,
                }),
                Repeat::Save => Task::Save,
            }),
        }
    }

    fn go_online(&mut self, identity: Identity) {
        self.retry.reset();
        self.repeat = None;
        self.publish(SessionState::Online, Some(identity));
        self.answer(Ok(SessionState::Online));
    }

    async fn sign_out(
        &mut self,
        announced: AnnouncedSignOut,
        reply: Reply<()>,
    ) -> Result<(), Failure> {
        self.repeat = None;
        // The sign-out ends it in the store too.
        self.forget_login();
        for postponed in std::mem::take(&mut self.postponed) {
            match postponed {
                Request::Refresh { reply, .. } => self.waiters.extend(reply),
                Request::SignIn { reply, .. } => self.waiters.push(reply),
                // It has its own announcement, and follows this one.
                sign_out @ Request::SignOut { .. } => self.postponed.push_back(sign_out),
                Request::StartLogin { reply } => {
                    let _ = reply.send(Err(SessionError::NotRunning));
                }
                Request::CancelLogin { reply, .. } => {
                    let _ = reply.send(Ok(()));
                }
                Request::CheckLogin | Request::BrowserNotOpened { .. } => {}
            }
        }
        let identity = self.identity();
        self.close_profile().await;
        self.without_person = Ok(SessionState::SignedOut);
        if announced.is_recorded {
            // The store can take long, because the system may ask for a
            // password. Whatever it answers, no start opens this session.
            self.show_signed_out();
        }
        let holder = Some(self.holder.clone());
        sign_out(&self.service, announced, holder, reply)
            .await
            .map_err(|error| Failure::store(error, identity))?;
        if !announced.is_recorded {
            self.show_signed_out();
        }
        Ok(())
    }

    fn show_signed_out(&mut self) {
        self.publish(SessionState::SignedOut, None);
        self.answer(self.without_person);
    }

    /// Opens the profile that belongs to an identity from the credential store.
    /// Returns whether it is open. The cancel of the browser sign-in `login`
    /// closes it again.
    async fn open_profile(
        &mut self,
        identity: &Identity,
        login: Option<LoginId>,
    ) -> Result<bool, Failure> {
        let (project, person) = (identity.project, identity.person);
        if self
            .profile
            .as_ref()
            .is_some_and(|profile| profile.person() == person)
        {
            return Ok(true);
        }
        self.close_profile().await;
        let opening = OpenProfile::open(
            self.service.profiles.clone(),
            (project, person),
            Arc::clone(&self.service.signals),
            self.own_requests.clone(),
            self.holder.clone(),
        );
        #[cfg(test)]
        let opening = self.service.hold_profile_opening(opening);
        let mut opening = pin!(opening);
        let Some(opened) = self.finish_unless_cancelled(&mut opening, login).await else {
            // Otherwise the next sign-in could find the profile in use.
            self.profile = opening.await.ok();
            self.close_profile().await;
            return Ok(false);
        };
        self.profile = Some(opened.map_err(|error| Failure::profile(error, identity.clone()))?);
        Ok(true)
    }

    async fn close_profile(&mut self) {
        if let Some(profile) = self.profile.take() {
            #[cfg(test)]
            let release = self.service.take_profile_release();
            let closing = spawn_blocking(move || {
                #[cfg(test)]
                if let Some(release) = release {
                    let _ = release.recv();
                }
                drop(profile);
            });
            let _ = closing.await;
        }
    }

    fn give_up(&mut self, failure: Failure) -> HostError {
        let status = SessionStatus {
            comes_with_failure: true,
            ..SessionStatus::new(failure.state, failure.identity)
        };
        self.session.record(self.run, status);
        self.answer(Err(failure.answer));
        failure.part
    }

    fn identity(&self) -> Option<Identity> {
        self.service.people.stored().map(|stored| stored.identity)
    }

    fn publish(&self, state: SessionState, identity: Option<Identity>) {
        let status = SessionStatus {
            login: self.shown_login(state),
            ..SessionStatus::new(state, identity)
        };
        self.session.publish(self.run, status);
    }

    fn answer(&mut self, result: Result<SessionState, SessionError>) {
        for waiter in self.waiters.drain(..) {
            let _ = waiter.send(result);
        }
    }
}

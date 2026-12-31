//! The one task that owns the session, its renewals and the open profile.

use std::collections::VecDeque;
use std::sync::Arc;

use tokio::sync::mpsc;
use tokio::task::spawn_blocking;
use tokio::time::Instant;

use super::failure::Failure;
use super::handle::{Reply, Request};
use super::open_profile::OpenProfile;
use super::person::Exchange;
use super::service::Service;
use super::sign_in_watch::SignInWatch;
use super::sign_out::{Holder, end_on_server, finish_sign_out, sign_out};
use super::vault::AnnouncedSignOut;
use super::{
    Identity, NativeSession, RefreshReason, Session, SessionError, SessionState, SessionStatus,
};
use crate::backoff::Backoff;
use crate::host::HostError;

mod renewal;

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
}

pub(super) struct Actor {
    service: Arc<Service>,
    session: Session,
    attempt: u64,
    requests: mpsc::Receiver<Request>,
    /// Requests that arrived during another one. They come before `requests`.
    postponed: VecDeque<Request>,
    /// Lets the thread of an open profile turn signals into requests.
    signal_requests: mpsc::Sender<Request>,
    /// Copied into everything that can hold the profile, and into a removal
    /// from the store.
    holder: Holder,
    profile: Option<OpenProfile>,
    /// Answers a wish for renewal while nobody is signed in.
    without_person: Result<SessionState, SessionError>,
    waiters: Vec<Reply<SessionState>>,
    retry: Backoff,
    /// The next automatic attempt, and when it is due.
    repeat: Option<(Instant, Repeat)>,
}

impl Actor {
    /// Takes over the session from any earlier actor. `holder` lives as long as
    /// anything of this actor can hold a profile.
    pub(super) fn new(
        service: Arc<Service>,
        session: Session,
        (signal_requests, requests): (mpsc::Sender<Request>, mpsc::Receiver<Request>),
        holder: Holder,
    ) -> Self {
        Self {
            attempt: session.attach(signal_requests.clone()),
            retry: service.retry,
            service,
            session,
            requests,
            postponed: VecDeque::new(),
            signal_requests,
            holder,
            profile: None,
            without_person: Ok(SessionState::SignedOut),
            waiters: Vec::new(),
            repeat: None,
        }
    }

    /// Frees the profile and refuses later requests.
    pub(super) async fn close(mut self) {
        self.close_profile().await;
        self.session.detach(self.attempt);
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
    async fn open_known_person(&mut self) -> Result<(), Failure> {
        if self.finish_open_sign_out().await? {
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
        // Loading also saved what an earlier attempt could not save.
        self.finish_saved_sign_in();
        let identity = stored.as_ref().map(|stored| stored.identity.clone());
        self.service.people.set_current(stored.map(Into::into));
        let Some(identity) = identity else {
            self.publish(SessionState::SignedOut, None);
            return Ok(());
        };
        self.open_profile(&identity).await?;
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
                Task::Save => self.save_again().await,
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
        tokio::select! {
            biased;
            request = self.requests.recv() => request.map(Task::Serve),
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

    /// Trades the code for a session. Renewals wait for the outcome, a further
    /// sign-in comes afterwards, and a sign-out cancels everything before it.
    async fn sign_in(
        &mut self,
        code: String,
        verifier: String,
        reply: Reply<SessionState>,
    ) -> Result<(), Failure> {
        // Leaving drops it, and that ends a session that nobody takes.
        let mut exchange = Exchange::start(&self.service, code, verifier);
        let exchanged = loop {
            tokio::select! {
                biased;
                request = self.requests.recv() => match request {
                    Some(Request::Refresh { reason, reply }) => {
                        self.join_renewal(reason, reply);
                        // Due after a refused code. A new session cancels it.
                        self.repeat = Some((Instant::now(), Repeat::Refresh));
                    }
                    Some(later @ Request::SignIn { .. }) => self.postponed.push_back(later),
                    Some(sign_out @ Request::SignOut { .. }) => {
                        self.waiters.push(reply);
                        self.postponed.push_front(sign_out);
                        return Ok(());
                    }
                    None => return Ok(()),
                },
                exchanged = &mut exchange.outcome => {
                    break exchanged.unwrap_or(Err(SessionError::NotRunning));
                }
            }
        };
        match exchanged {
            Ok(session) => {
                self.waiters.push(reply);
                self.adopt(session).await
            }
            // This says nothing about a person who is already signed in.
            Err(error) => {
                let _ = reply.send(Err(error));
                Ok(())
            }
        }
    }

    /// Stores a new session, and only then ends the one before it and opens the
    /// person's profile. A quit before the session is stored cancels the
    /// sign-in.
    async fn adopt(&mut self, session: NativeSession) -> Result<(), Failure> {
        let stored = session.stored.clone();
        let identity = stored.identity.clone();
        self.service.people.replace_current(session.into());
        self.service.vault.request_first_save(stored);
        SignInWatch::start(&self.service);
        self.service
            .vault
            .finish_change()
            .await
            .map_err(|error| Failure::store(error, Some(identity.clone())))?;
        self.finish_saved_sign_in();
        if self.service.people.stored().is_none() {
            // The app quit during the save, and that signed everyone out.
            self.repeat = None;
            self.close_profile().await;
            self.without_person = Ok(SessionState::SignedOut);
            self.show_signed_out();
            return Ok(());
        }
        self.open_profile(&identity).await?;
        self.go_online(identity);
        Ok(())
    }

    /// Ends the sessions before the one that the store has just confirmed. From
    /// here on a quit keeps that one.
    fn finish_saved_sign_in(&self) {
        end_on_server(&self.service, self.service.people.take_replaced());
        drop(self.service.take_sign_in_watch());
    }

    async fn sign_out(
        &mut self,
        announced: AnnouncedSignOut,
        reply: Reply<()>,
    ) -> Result<(), Failure> {
        self.repeat = None;
        for postponed in std::mem::take(&mut self.postponed) {
            match postponed {
                Request::Refresh { reply, .. } => self.waiters.extend(reply),
                Request::SignIn { reply, .. } => self.waiters.push(reply),
                // It has its own announcement, and follows this one.
                sign_out @ Request::SignOut { .. } => self.postponed.push_back(sign_out),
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
    async fn open_profile(&mut self, identity: &Identity) -> Result<(), Failure> {
        let (project, person) = (identity.project, identity.person);
        if self
            .profile
            .as_ref()
            .is_some_and(|profile| profile.person() == person)
        {
            return Ok(());
        }
        self.close_profile().await;
        let opened = OpenProfile::open(
            self.service.profiles.clone(),
            (project, person),
            Arc::clone(&self.service.signals),
            self.signal_requests.clone(),
            self.holder.clone(),
        )
        .await;
        self.profile = Some(opened.map_err(|error| Failure::profile(error, identity.clone()))?);
        Ok(())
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
        self.session.record(self.attempt, status);
        self.answer(Err(failure.answer));
        failure.part
    }

    fn identity(&self) -> Option<Identity> {
        self.service.people.stored().map(|stored| stored.identity)
    }

    fn publish(&self, state: SessionState, identity: Option<Identity>) {
        self.session
            .publish(self.attempt, SessionStatus::new(state, identity));
    }

    fn answer(&mut self, result: Result<SessionState, SessionError>) {
        for waiter in self.waiters.drain(..) {
            let _ = waiter.send(result);
        }
    }
}

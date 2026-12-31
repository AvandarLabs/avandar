//! The one task that owns the session, its renewals and the open profile.

use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use tokio::sync::mpsc;
use tokio::task::{JoinSet, spawn_blocking};
use tokio::time::Instant;

use super::failure::Failure;
use super::handle::{Reply, Request};
use super::open_profile::OpenProfile;
use super::person::{People, renew};
use super::sign_out::{Holder, end_on_server, finish_sign_out, remove_rejected, sign_out};
use super::vault::{AnnouncedSignOut, Vault};
use super::{
    AuthServer, Identity, NativeSession, RefreshReason, Session, SessionError, SessionState,
    SessionStatus,
};
use crate::backoff::Backoff;
use crate::host::HostError;
use crate::signals::SignalBus;

/// What every attempt of the session part shares.
pub(super) struct Service {
    pub server: AuthServer,
    pub vault: Vault,
    pub people: People,
    pub profiles: Result<PathBuf, HostError>,
    pub signals: Arc<SignalBus>,
    pub retry: Backoff,
    /// The sign-outs that still wait for the server's answer. They end with the
    /// process, because a refused removal leaves only the server to end the
    /// session.
    pub server_sign_outs: Mutex<JoinSet<()>>,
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
    /// When to renew, or to remove what the store kept of a rejected session.
    retry_at: Option<Instant>,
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
            retry_at: None,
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
        end_on_server(&self.service, self.service.people.take_replaced());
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
            let request = match self.postponed.pop_front() {
                Some(request) => request,
                None => self.next_request().await?,
            };
            let served = match request {
                Request::Refresh { reason, reply } => self.refresh(reason, reply).await,
                Request::SignIn {
                    code,
                    verifier,
                    reply,
                } => self.sign_in(&code, &verifier, reply).await,
                Request::SignOut { announced, reply } => self.sign_out(announced, reply).await,
            };
            if let Err(failure) = served {
                return Some(failure);
            }
        }
    }

    async fn next_request(&mut self) -> Option<Request> {
        let retry_at = self.retry_at;
        let retry = async move {
            match retry_at {
                Some(at) => tokio::time::sleep_until(at).await,
                None => std::future::pending().await,
            }
        };
        tokio::select! {
            biased;
            request = self.requests.recv() => request,
            () = retry => Some(Request::Refresh {
                reason: RefreshReason::Retry,
                reply: None,
            }),
        }
    }

    /// Renews once for everyone who asks before the renewal ends. Any other
    /// request ends the renewal early.
    async fn refresh(
        &mut self,
        reason: RefreshReason,
        reply: Option<Reply<SessionState>>,
    ) -> Result<(), Failure> {
        self.join_renewal(reason, reply);
        let Some(stored) = self.service.people.stored() else {
            self.answer(self.without_person);
            if reason == RefreshReason::Retry {
                let removed = self.service.vault.finish_change().await;
                self.repeat_unless_removed(removed);
            }
            return Ok(());
        };
        self.retry_at = None;
        self.publish(SessionState::Refreshing, Some(stored.identity.clone()));
        let renewal = renew(Arc::clone(&self.service), stored);
        tokio::pin!(renewal);
        let renewed = loop {
            tokio::select! {
                biased;
                request = self.requests.recv() => match request {
                    Some(Request::Refresh { reason, reply }) => self.join_renewal(reason, reply),
                    // Leaving drops the renewal, so a late result cannot bring
                    // the session back. The vault orders a running save. If the
                    // session outlives the request, the renewal starts over.
                    request @ (
                        Some(Request::SignIn { .. } | Request::SignOut { .. })
                        | None
                    ) => {
                        self.retry_at = Some(Instant::now());
                        self.postponed.extend(request);
                        return Ok(());
                    }
                },
                renewed = &mut renewal => break renewed,
            }
        };
        self.settle(renewed).await
    }

    fn join_renewal(&mut self, reason: RefreshReason, reply: Option<Reply<SessionState>>) {
        if reason.has_new_connection() {
            self.retry.reset();
        }
        self.waiters.extend(reply);
    }

    async fn settle(
        &mut self,
        renewed: Result<NativeSession, SessionError>,
    ) -> Result<(), Failure> {
        match renewed {
            Ok(session) => {
                let identity = session.stored.identity.clone();
                self.service.people.set_current(Some(session.into()));
                self.go_online(identity);
                Ok(())
            }
            Err(SessionError::Rejected) => {
                self.end_rejected_session().await;
                Ok(())
            }
            Err(
                error @ (SessionError::StoreLocked
                | SessionError::StoreDenied { .. }
                | SessionError::StoreUnavailable),
            ) => Err(Failure::store(error, self.identity())),
            Err(
                error @ (SessionError::Network
                | SessionError::Timeout
                | SessionError::Proxy
                | SessionError::Server
                | SessionError::NotRunning
                | SessionError::SessionNotConfigured),
            ) => {
                self.go_offline(error);
                Ok(())
            }
        }
    }

    fn go_online(&mut self, identity: Identity) {
        self.retry.reset();
        self.retry_at = None;
        self.publish(SessionState::Online, Some(identity));
        self.answer(Ok(SessionState::Online));
    }

    /// Keeps the person and the token, and tries again after a pause.
    fn go_offline(&mut self, error: SessionError) {
        self.retry_at = Some(Instant::now() + self.retry.next_delay());
        self.publish(SessionState::OfflineKnown, self.identity());
        self.answer(Err(error));
    }

    async fn end_rejected_session(&mut self) {
        let identity = self.identity();
        self.service.people.set_current(None);
        self.without_person = Err(SessionError::Rejected);
        self.publish(SessionState::Rejected, identity);
        self.close_profile().await;
        // Otherwise an offline restart would open the profile with a session
        // that the server ended.
        let removed = remove_rejected(&self.service, self.holder.clone()).await;
        self.retry.reset();
        self.repeat_unless_removed(removed);
        self.answer(self.without_person);
    }

    /// Tries again after a pause while the store keeps a rejected session. The
    /// vault remembers the removal. After a denial only the person can start
    /// another attempt, because it can show the system's prompt again.
    fn repeat_unless_removed(&mut self, removed: Result<(), SessionError>) {
        self.retry_at = match removed {
            Ok(()) | Err(SessionError::StoreDenied { .. }) => None,
            Err(_) => Some(Instant::now() + self.retry.next_delay()),
        };
    }

    /// Trades the code for a session. Renewals wait for the outcome, a further
    /// sign-in comes afterwards, and a sign-out cancels everything before it.
    async fn sign_in(
        &mut self,
        code: &str,
        verifier: &str,
        reply: Reply<SessionState>,
    ) -> Result<(), Failure> {
        let service = Arc::clone(&self.service);
        let exchange = service.server.exchange(code, verifier);
        tokio::pin!(exchange);
        let exchanged = loop {
            tokio::select! {
                biased;
                request = self.requests.recv() => match request {
                    Some(Request::Refresh { reason, reply }) => {
                        self.join_renewal(reason, reply);
                        // Due after a refused code. A new session cancels it.
                        self.retry_at = Some(Instant::now());
                    }
                    Some(later @ Request::SignIn { .. }) => self.postponed.push_back(later),
                    Some(sign_out @ Request::SignOut { .. }) => {
                        self.waiters.push(reply);
                        self.postponed.push_front(sign_out);
                        return Ok(());
                    }
                    None => return Ok(()),
                },
                exchanged = &mut exchange => break exchanged,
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
    /// person's profile.
    async fn adopt(&mut self, session: NativeSession) -> Result<(), Failure> {
        let stored = session.stored.clone();
        let identity = stored.identity.clone();
        self.service.people.replace_current(session.into());
        self.service
            .vault
            .save(stored)
            .await
            .map_err(|error| Failure::store(error, Some(identity.clone())))?;
        end_on_server(&self.service, self.service.people.take_replaced());
        self.open_profile(&identity).await?;
        self.go_online(identity);
        Ok(())
    }

    async fn sign_out(
        &mut self,
        announced: AnnouncedSignOut,
        reply: Reply<()>,
    ) -> Result<(), Failure> {
        self.retry_at = None;
        for cancelled in self.postponed.drain(..) {
            if let Request::SignIn { reply, .. } = cancelled {
                self.waiters.push(reply);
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
            let _ = spawn_blocking(move || drop(profile)).await;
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

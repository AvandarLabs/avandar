//! The one task that owns the session, its renewals and the open profile.

use std::collections::VecDeque;
use std::future::Future;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, PoisonError};

use tokio::sync::mpsc;
use tokio::task::{JoinSet, spawn_blocking};
use tokio::time::Instant;

use super::failure::Failure;
use super::handle::{Reply, Request};
use super::open_profile::OpenProfile;
use super::person::{Exchange, People, Renewal, renew};
use super::sign_out::{
    Holder, end_on_server, finish_sign_out, record_rejection, remove_rejected, sign_out,
};
use super::vault::{AnnouncedSignOut, Vault};
use super::{
    AuthServer, Identity, NativeSession, RefreshReason, Session, SessionError, SessionState,
    SessionStatus,
};
use crate::backoff::Backoff;
use crate::host::HostError;
use crate::signals::SignalBus;

/// Returns a value for which quitting waits until it is dropped.
pub(super) type QuitDelay = Arc<dyn Fn() -> Box<dyn Send> + Send + Sync>;

/// What every attempt of the session part shares.
pub(super) struct Service {
    pub server: AuthServer,
    pub vault: Vault,
    pub people: People,
    pub profiles: Result<PathBuf, HostError>,
    pub signals: Arc<SignalBus>,
    /// Pauses between renewals, and between attempts to use the store.
    pub retry: Backoff,
    /// Pauses between requests to end one session on the server.
    pub sign_out_retry: Backoff,
    /// The sign-outs that still wait for the server's answer. They end with the
    /// process, because a refused removal leaves only the server to end the
    /// session.
    pub server_sign_outs: Mutex<JoinSet<()>>,
    /// Comes from the host that follows the session.
    pub quit_delay: Mutex<Option<QuitDelay>>,
    /// The next profile stays open until the sender is dropped.
    #[cfg(test)]
    pub profile_release: Mutex<Option<std::sync::mpsc::Receiver<()>>>,
}

impl Service {
    /// Lets quitting wait, within its limit, until the returned value is
    /// dropped. Returns nothing when no host follows the session.
    pub fn delay_quit(&self) -> Option<Box<dyn Send>> {
        let delay = self
            .quit_delay
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone();
        delay.map(|delay| delay())
    }
}

#[cfg(test)]
impl Service {
    /// Keeps the next profile open until the returned sender is dropped.
    pub fn pause_profile_release(&self) -> std::sync::mpsc::Sender<()> {
        let (resume, resumed) = std::sync::mpsc::channel();
        *self.profile_release.lock().expect("profile release") = Some(resumed);
        resume
    }

    fn take_profile_release(&self) -> Option<std::sync::mpsc::Receiver<()>> {
        self.profile_release.lock().expect("profile release").take()
    }
}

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
        self.publish(SessionState::Refreshing, Some(stored.identity.clone()));
        let renewal = renew(Arc::clone(&self.service), stored);
        match self.finish_unless_asked(renewal, Repeat::Refresh).await {
            Some(renewed) => self.settle(renewed).await,
            None => Ok(()),
        }
    }

    /// Saves a renewed session that the store has refused once. The session
    /// works, so the app stays online meanwhile. A store that refuses twice in a
    /// row cannot be used.
    async fn save_again(&mut self) -> Result<(), Failure> {
        let service = Arc::clone(&self.service);
        let saving = service.vault.finish_change();
        match self.finish_unless_asked(saving, Repeat::Save).await {
            Some(Ok(())) => {
                self.retry.reset();
                Ok(())
            }
            Some(Err(error)) => Err(Failure::store(error, self.identity())),
            None => Ok(()),
        }
    }

    /// Returns the result of `work`, the attempt that `repeat` stands for. A
    /// request ends it early, except that a renewal serves everyone who asks for
    /// one meanwhile.
    ///
    /// Leaving drops the work, so a late result cannot bring the session back.
    /// The vault orders a running save. If the session outlives the request, the
    /// work starts over.
    async fn finish_unless_asked<T: Send>(
        &mut self,
        work: impl Future<Output = T> + Send,
        repeat: Repeat,
    ) -> Option<T> {
        self.repeat = None;
        tokio::pin!(work);
        loop {
            let request = tokio::select! {
                biased;
                request = self.requests.recv() => request,
                finished = &mut work => return Some(finished),
            };
            let interrupting = match request {
                Some(Request::Refresh { reason, reply }) => match repeat {
                    Repeat::Refresh => {
                        self.join_renewal(reason, reply);
                        continue;
                    }
                    Repeat::Save => Some(Request::Refresh { reason, reply }),
                },
                other @ (Some(Request::SignIn { .. } | Request::SignOut { .. }) | None) => other,
            };
            self.repeat = Some((Instant::now(), repeat));
            self.postponed.extend(interrupting);
            return None;
        }
    }

    fn join_renewal(&mut self, reason: RefreshReason, reply: Option<Reply<SessionState>>) {
        if reason.has_new_connection() {
            self.retry.reset();
        }
        self.waiters.extend(reply);
    }

    async fn settle(&mut self, renewed: Result<Renewal, SessionError>) -> Result<(), Failure> {
        match renewed {
            Ok(Renewal { session, is_saved }) => {
                let identity = session.stored.identity.clone();
                self.service.people.set_current(Some(session.into()));
                self.go_online(identity);
                if !is_saved {
                    self.repeat_after_pause(Repeat::Save);
                }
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
        self.repeat = None;
        self.publish(SessionState::Online, Some(identity));
        self.answer(Ok(SessionState::Online));
    }

    /// Keeps the person and the token, and tries again after a pause.
    fn go_offline(&mut self, error: SessionError) {
        self.repeat_after_pause(Repeat::Refresh);
        self.publish(SessionState::OfflineKnown, self.identity());
        self.answer(Err(error));
    }

    fn repeat_after_pause(&mut self, repeat: Repeat) {
        self.repeat = Some((Instant::now() + self.retry.next_delay(), repeat));
    }

    async fn end_rejected_session(&mut self) {
        let identity = self.identity();
        self.service.people.set_current(None);
        self.without_person = Err(SessionError::Rejected);
        // Otherwise an offline restart would open the profile with a session
        // that the server ended. The profile can take long to close, so the
        // record comes first. The entry stays until the profile is closed.
        let recording = record_rejection(&self.service, self.holder.clone());
        self.publish(SessionState::Rejected, identity);
        self.close_profile().await;
        recording.await;
        let removed = remove_rejected(&self.service, self.holder.clone()).await;
        self.retry.reset();
        self.repeat_unless_removed(removed);
        self.answer(self.without_person);
    }

    /// Tries again after a pause while the store keeps a rejected session. The
    /// vault remembers the removal. After a denial only the person can start
    /// another attempt, because it can show the system's prompt again.
    fn repeat_unless_removed(&mut self, removed: Result<(), SessionError>) {
        match removed {
            Ok(()) | Err(SessionError::StoreDenied { .. }) => self.repeat = None,
            Err(_) => self.repeat_after_pause(Repeat::Refresh),
        }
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

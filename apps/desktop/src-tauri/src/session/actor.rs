//! The one task that owns the session, its renewals and the open profile.

use std::convert::Infallible;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::SystemTime;

use tokio::sync::mpsc;
use tokio::task::{JoinSet, spawn_blocking};
use tokio::time::Instant;

use super::handle::{Reply, Request};
use super::open_profile::OpenProfile;
use super::vault::Vault;
use super::{
    AuthServer, Identity, NativeSession, RefreshReason, Session, SessionError, SessionState,
    StoredSession, Token,
};
use crate::backoff::Backoff;
use crate::host::HostError;
use crate::signals::SignalBus;

/// What every attempt of the session part shares.
pub(super) struct Service {
    pub server: AuthServer,
    pub vault: Vault,
    pub profiles: Result<PathBuf, HostError>,
    pub signals: Arc<SignalBus>,
    pub retry: Backoff,
}

/// The signed-in person. The access token lives here only.
struct Person {
    stored: StoredSession,
    /// Missing until the server confirmed the session in this run.
    access: Option<Access>,
}

struct Access {
    token: Token,
    expires_at: SystemTime,
}

/// Why the session part cannot go on, and what the app shows meanwhile.
struct Failure {
    part: HostError,
    /// For everyone who still waits for a renewal.
    answer: SessionError,
    state: SessionState,
    identity: Option<Identity>,
}

impl Failure {
    /// The credential store must work before anything else can.
    const fn store(error: SessionError, identity: Option<Identity>) -> Self {
        Self {
            part: error.as_part_error(),
            answer: error,
            state: SessionState::StoreLocked,
            identity,
        }
    }

    /// The person is known, but the profile cannot be opened.
    const fn profile(error: HostError, identity: Identity) -> Self {
        Self {
            part: error,
            answer: SessionError::NotRunning,
            state: SessionState::OfflineKnown,
            identity: Some(identity),
        }
    }
}

pub(super) struct Actor {
    service: Arc<Service>,
    session: Session,
    attempt: u64,
    requests: mpsc::Receiver<Request>,
    /// Lets the thread of an open profile turn signals into requests.
    signal_requests: mpsc::Sender<Request>,
    /// Copied into everything that can hold the profile.
    holder: crossbeam_channel::Sender<Infallible>,
    person: Option<Person>,
    profile: Option<OpenProfile>,
    /// Answers a wish for renewal while nobody is signed in.
    without_person: Result<SessionState, SessionError>,
    waiters: Vec<Reply<SessionState>>,
    retry: Backoff,
    retry_at: Option<Instant>,
    /// Sign-outs on the server. Dropping the actor abandons them.
    farewells: JoinSet<()>,
}

impl Actor {
    /// Takes over the session from any earlier actor. `holder` lives as long as
    /// anything of this actor can hold a profile.
    pub(super) fn new(
        service: Arc<Service>,
        session: Session,
        (signal_requests, requests): (mpsc::Sender<Request>, mpsc::Receiver<Request>),
        holder: crossbeam_channel::Sender<Infallible>,
    ) -> Self {
        Self {
            attempt: session.attach(signal_requests.clone()),
            retry: service.retry,
            service,
            session,
            requests,
            signal_requests,
            holder,
            person: None,
            profile: None,
            without_person: Ok(SessionState::SignedOut),
            waiters: Vec::new(),
            retry_at: None,
            farewells: JoinSet::new(),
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
    /// another project counts as signed out, and nothing is opened or sent.
    async fn open_known_person(&mut self) -> Result<(), Failure> {
        let stored = self
            .service
            .vault
            .load()
            .await
            .map_err(|error| Failure::store(error, None))?
            .filter(|stored| stored.identity.project == self.service.server.project());
        let Some(stored) = stored else {
            self.publish(SessionState::SignedOut, None);
            return Ok(());
        };
        let identity = stored.identity.clone();
        self.open_profile(&identity).await?;
        self.person = Some(Person {
            stored,
            access: None,
        });
        self.publish(SessionState::Refreshing, Some(identity));
        Ok(())
    }

    /// Returns a failure, or nothing when no request can arrive any more.
    async fn serve(&mut self) -> Option<Failure> {
        let mut next = self.person.is_some().then_some(Request::Refresh {
            reason: RefreshReason::Start,
            reply: None,
        });
        loop {
            let request = match next.take() {
                Some(request) => request,
                None => self.next_request().await?,
            };
            let served = match request {
                Request::Refresh { reason, reply } => self.refresh(reason, reply).await,
                Request::SignIn {
                    code,
                    verifier,
                    reply,
                } => self.sign_in(&code, &verifier, reply).await.map(|()| None),
                Request::SignOut { reply } => self.sign_out(reply).await.map(|()| None),
            };
            match served {
                Ok(interrupting) => next = interrupting,
                Err(failure) => return Some(failure),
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

    /// Renews once for everyone who asks before the renewal ends. Returns a
    /// request that ended the renewal early.
    async fn refresh(
        &mut self,
        reason: RefreshReason,
        reply: Option<Reply<SessionState>>,
    ) -> Result<Option<Request>, Failure> {
        self.join_renewal(reason, reply);
        let Some(person) = &self.person else {
            self.answer(self.without_person);
            return Ok(None);
        };
        let stored = person.stored.clone();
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
                    other => {
                        self.retry_at = Some(Instant::now());
                        return Ok(other);
                    }
                },
                renewed = &mut renewal => break renewed,
            }
        };
        self.settle(renewed).await.map(|()| None)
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
                self.go_online(session);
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

    fn go_online(&mut self, session: NativeSession) {
        self.retry.reset();
        self.retry_at = None;
        self.publish(SessionState::Online, Some(session.stored.identity.clone()));
        self.person = Some(Person {
            stored: session.stored,
            access: Some(Access {
                token: session.access_token,
                expires_at: session.expires_at,
            }),
        });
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
        self.person = None;
        self.without_person = Err(SessionError::Rejected);
        self.publish(SessionState::Rejected, identity);
        self.close_profile().await;
        // Otherwise an offline restart would open the profile with a session
        // that the server ended. A failure changes nothing now, because the
        // vault still removes the entry before its next call.
        let _ = self.service.vault.clear().await;
        self.answer(self.without_person);
    }

    async fn sign_in(
        &mut self,
        code: &str,
        verifier: &str,
        reply: Reply<SessionState>,
    ) -> Result<(), Failure> {
        match self.service.server.exchange(code, verifier).await {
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

    /// Stores a new session, and only then opens the person's profile.
    async fn adopt(&mut self, session: NativeSession) -> Result<(), Failure> {
        let identity = session.stored.identity.clone();
        self.service
            .vault
            .save(session.stored.clone())
            .await
            .map_err(|error| Failure::store(error, Some(identity.clone())))?;
        self.open_profile(&identity).await?;
        self.go_online(session);
        Ok(())
    }

    async fn sign_out(&mut self, reply: Reply<()>) -> Result<(), Failure> {
        self.retry_at = None;
        let person = self.person.take();
        self.close_profile().await;
        if let Err(error) = self.service.vault.clear().await {
            let _ = reply.send(Err(error));
            let identity = person.map(|person| person.stored.identity);
            return Err(Failure::store(error, identity));
        }
        self.without_person = Ok(SessionState::SignedOut);
        self.publish(SessionState::SignedOut, None);
        self.answer(self.without_person);
        let _ = reply.send(Ok(()));
        if let Some(person) = person {
            let service = Arc::clone(&self.service);
            self.farewells.spawn(async move {
                // Nothing on this computer can use the session any more, so
                // its end on the server is not worth a retry.
                let _ = end_on_server(&service.server, person).await;
            });
        }
        Ok(())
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
        self.publish(failure.state, failure.identity);
        self.answer(Err(failure.answer));
        failure.part
    }

    fn identity(&self) -> Option<Identity> {
        self.person
            .as_ref()
            .map(|person| person.stored.identity.clone())
    }

    fn publish(&self, state: SessionState, identity: Option<Identity>) {
        self.session.publish(self.attempt, state, identity);
    }

    fn answer(&mut self, result: Result<SessionState, SessionError>) {
        for waiter in self.waiters.drain(..) {
            let _ = waiter.send(result);
        }
    }
}

/// Renews a session and saves the result. Dropping the future at any point is
/// safe, because the server still accepts the token that it replaced last.
async fn renew(
    service: Arc<Service>,
    stored: StoredSession,
) -> Result<NativeSession, SessionError> {
    service.vault.finish_change().await?;
    let renewed = service.server.renew(&stored.refresh_token).await?;
    let (known, confirmed) = (&stored.identity, &renewed.stored.identity);
    if (known.project, known.person) != (confirmed.project, confirmed.person) {
        return Err(SessionError::Proxy);
    }
    // The session works even when it cannot be saved now. The vault keeps it,
    // and the first line above saves it before the next renewal.
    let _ = service.vault.save(renewed.stored.clone()).await;
    Ok(renewed)
}

/// Renews the session first when its access token no longer works, because the
/// server refuses a sign-out with such a token. The result is not stored.
async fn end_on_server(server: &AuthServer, person: Person) -> Result<(), SessionError> {
    let working = person
        .access
        .filter(|access| SystemTime::now() < access.expires_at);
    let access_token = match working {
        Some(access) => access.token,
        None => {
            server
                .renew(&person.stored.refresh_token)
                .await?
                .access_token
        }
    };
    server.sign_out(&access_token).await
}

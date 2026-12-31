//! Renewals of the session, what follows from their outcome, and their repeats.

use std::future::Future;
use std::sync::Arc;

use tokio::time::Instant;

use super::super::failure::Failure;
use super::super::person::{Renewal, renew};
use super::super::request::{Reply, Request};
use super::super::sign_out::{record_rejection, remove_rejected};
use super::super::{RefreshReason, SessionError, SessionState};
use super::{Actor, Repeat};

impl Actor {
    /// Renews once for everyone who asks before the renewal ends. Any other
    /// request ends the renewal early.
    pub(super) async fn refresh(
        &mut self,
        reason: RefreshReason,
        reply: Option<Reply<SessionState>>,
    ) -> Result<(), Failure> {
        self.join_renewal(reason, reply);
        // A quit that cancels a sign-in asks for the removal first, and takes the
        // person afterwards. A renewal in between would save the session again.
        let stored = self
            .service
            .people
            .stored()
            .filter(|_| !self.service.vault.has_requested_removal());
        let Some(stored) = stored else {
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
    pub(super) async fn save_again(&mut self) -> Result<(), Failure> {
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
                other @ (Some(
                    Request::SignIn { .. }
                    | Request::SignOut { .. }
                    | Request::StartLogin { .. }
                    | Request::CancelLogin { .. }
                    | Request::CheckLogin
                    | Request::BrowserNotOpened { .. },
                )
                | None) => other,
            };
            self.repeat = Some((Instant::now(), repeat));
            self.postponed.extend(interrupting);
            return None;
        }
    }

    pub(super) fn join_renewal(
        &mut self,
        reason: RefreshReason,
        reply: Option<Reply<SessionState>>,
    ) {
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
                | SessionError::SessionNotConfigured
                | SessionError::AlreadySignedIn
                | SessionError::LinkRefused),
            ) => {
                self.go_offline(error);
                Ok(())
            }
        }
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
}

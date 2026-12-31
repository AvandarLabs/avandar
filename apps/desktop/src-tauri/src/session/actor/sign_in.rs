//! Trading a one-time code for a session, and taking that session over.

use std::future::Future;

use tokio::time::Instant;

use super::super::failure::Failure;
use super::super::person::Exchange;
use super::super::request::{Reply, Request};
use super::super::sign_in_watch::SignInWatch;
use super::super::sign_out::end_on_server;
use super::super::{LoginId, NativeSession, SessionError, SessionState};
use super::{Actor, Repeat};

impl Actor {
    /// Trades the code for a session. A sign-out cancels everything before it.
    pub(super) async fn sign_in(
        &mut self,
        code: String,
        verifier: String,
        reply: Reply<SessionState>,
    ) -> Result<(), Failure> {
        // Leaving drops it, and that ends a session that nobody takes.
        let mut exchange = Exchange::start(&self.service, code, verifier);
        let exchanged = self.finish_unless_ended(&mut exchange.outcome, None).await;
        match exchanged.map(|exchanged| exchanged.unwrap_or(Err(SessionError::NotRunning))) {
            None => {
                self.waiters.push(reply);
                Ok(())
            }
            Some(Ok(session)) => {
                self.waiters.push(reply);
                self.adopt(session).await
            }
            // This says nothing about a person who is already signed in.
            Some(Err(error)) => {
                let _ = reply.send(Err(error));
                Ok(())
            }
        }
    }

    /// Returns the result of `work`, a part of a sign-in. A sign-out ends it
    /// early. With `login`, so does a request that cancels or replaces that
    /// browser sign-in. Leaving drops the work.
    ///
    /// Renewals wait for the outcome, and any other request comes afterwards.
    pub(super) async fn finish_unless_ended<T: Send>(
        &mut self,
        work: impl Future<Output = T> + Send,
        login: Option<LoginId>,
    ) -> Option<T> {
        tokio::pin!(work);
        loop {
            let request = tokio::select! {
                biased;
                request = self.requests.recv() => request?,
                finished = &mut work => return Some(finished),
            };
            let is_end = match &request {
                Request::SignOut { .. } => true,
                Request::StartLogin { .. } => login.is_some(),
                Request::CancelLogin { id, .. } => login == Some(*id),
                Request::Refresh { .. }
                | Request::SignIn { .. }
                | Request::CheckLogin
                | Request::BrowserNotOpened { .. } => false,
            };
            if is_end {
                self.postponed.push_front(request);
                return None;
            }
            if let Request::Refresh { reason, reply } = request {
                self.join_renewal(reason, reply);
                // Due after a refused code. A new session cancels it.
                self.repeat = Some((Instant::now(), Repeat::Refresh));
            } else {
                self.postponed.push_back(request);
            }
        }
    }

    /// Stores a new session, and only then ends the one before it and opens the
    /// person's profile. A quit before the session is stored cancels the
    /// sign-in. A browser sign-in that still waits is no longer needed.
    pub(super) async fn adopt(&mut self, session: NativeSession) -> Result<(), Failure> {
        self.replace_login();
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
        if self.service.vault.has_requested_removal() || self.service.people.stored().is_none() {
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
    pub(super) fn finish_saved_sign_in(&self) {
        end_on_server(&self.service, self.service.people.take_replaced());
        drop(self.service.take_sign_in_watch());
    }
}

//! Trading a one-time code for a session, and taking that session over.

use std::future::Future;
use std::sync::Arc;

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
                self.adopt(session, None).await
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

    /// Returns the result of `work`, a step that follows the exchange. The cancel
    /// of the browser sign-in `login` ends it early, and is carried out here.
    /// Leaving drops the work.
    ///
    /// Any other request comes afterwards. A sign-out cancels every request that
    /// waits by then, so none is read after it.
    pub(super) async fn finish_unless_cancelled<T: Send>(
        &mut self,
        work: impl Future<Output = T> + Send,
        login: Option<LoginId>,
    ) -> Option<T> {
        let Some(login) = login else {
            return Some(work.await);
        };
        tokio::pin!(work);
        loop {
            let request = tokio::select! {
                biased;
                Some(request) = self.requests.recv(), if !self.has_postponed_sign_out() => request,
                finished = &mut work => return Some(finished),
            };
            match request {
                Request::CancelLogin { id, reply } if id == login => {
                    self.cancel_login(id, reply);
                    // No renewal is due any more, because nobody is signed in.
                    self.repeat = None;
                    self.answer(self.without_person);
                    return None;
                }
                sign_out @ Request::SignOut { .. } => self.postponed.push_front(sign_out),
                other @ (Request::Refresh { .. }
                | Request::SignIn { .. }
                | Request::StartLogin { .. }
                | Request::CancelLogin { .. }
                | Request::CheckLogin
                | Request::BrowserNotOpened { .. }) => self.postponed.push_back(other),
            }
        }
    }

    fn has_postponed_sign_out(&self) -> bool {
        self.postponed
            .iter()
            .any(|request| matches!(request, Request::SignOut { .. }))
    }

    /// Stores a new session, and only then ends the one before it and opens the
    /// person's profile. A quit before the session is stored cancels the
    /// sign-in. If it came through the browser, the cancel of `login` does so
    /// until the app shows the person. Otherwise a browser sign-in that still
    /// waits is no longer needed.
    pub(super) async fn adopt(
        &mut self,
        session: NativeSession,
        login: Option<LoginId>,
    ) -> Result<(), Failure> {
        if login.is_none() {
            self.replace_login();
        }
        let stored = session.stored.clone();
        let identity = stored.identity.clone();
        self.service.people.replace_current(session.into());
        self.service.vault.request_first_save(stored);
        SignInWatch::start(&self.service);
        let service = Arc::clone(&self.service);
        let saving = service.vault.finish_change();
        let Some(saved) = self.finish_unless_cancelled(saving, login).await else {
            return Ok(());
        };
        saved.map_err(|error| Failure::store(error, Some(identity.clone())))?;
        self.finish_saved_sign_in();
        if self.service.vault.has_requested_removal() || self.service.people.stored().is_none() {
            // The app quit during the save, and that signed everyone out.
            self.repeat = None;
            self.forget_login();
            self.close_profile().await;
            self.without_person = Ok(SessionState::SignedOut);
            self.show_signed_out();
            return Ok(());
        }
        if self.open_profile(&identity, login).await? {
            self.forget_login();
            self.go_online(identity);
        }
        Ok(())
    }

    /// Ends the sessions before the one that the store has just confirmed. From
    /// here on a quit keeps that one.
    pub(super) fn finish_saved_sign_in(&self) {
        end_on_server(&self.service, self.service.people.take_replaced());
        drop(self.service.take_sign_in_watch());
    }
}

//! What the actor does next, and in which order.

use super::super::failure::Failure;
use super::super::request::Request;
use super::super::{LoginStatus, RefreshReason};
use super::login::BrowserLogin;
use super::{Actor, Repeat};

/// What the actor does next.
enum Task {
    Serve(Request),
    Save,
    /// Look at the links that the browser has sent back.
    AnswerLogin,
    /// The browser sign-in has taken too long.
    EndLogin,
}

impl Actor {
    /// Returns a failure, or nothing when no request can arrive any more.
    pub(super) async fn serve(&mut self) -> Option<Failure> {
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
            if let Err(failure) = self.carry_out(task).await {
                return Some(failure);
            }
        }
    }

    async fn carry_out(&mut self, task: Task) -> Result<(), Failure> {
        match task {
            Task::Serve(Request::Refresh { reason, reply }) => self.refresh(reason, reply).await,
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
}

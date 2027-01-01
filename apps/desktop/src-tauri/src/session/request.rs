//! What the app asks of the actor that owns the session.

use std::convert::Infallible;
use std::io;

use tokio::sync::{mpsc, oneshot};

use super::vault::AnnouncedSignOut;
use super::{LoginId, SessionError, SessionState};
use crate::signals::{Signal, SignalKind};

/// Why a renewal is wanted.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum RefreshReason {
    /// The session part started with a known person.
    Start,
    /// The computer woke up.
    Wake,
    /// The local network changed.
    Reconnect,
    /// The pause after a renewal that could not finish is over.
    Retry,
    /// Native work needs a session that the server confirmed just now.
    Work,
}

impl RefreshReason {
    /// Whether an earlier connection failure says nothing about this attempt.
    pub(super) const fn has_new_connection(self) -> bool {
        match self {
            Self::Wake | Self::Reconnect => true,
            Self::Start | Self::Retry | Self::Work => false,
        }
    }
}

pub(super) type Reply<T> = oneshot::Sender<Result<T, SessionError>>;

/// One request to the actor. It can hold secrets, so it cannot be printed.
pub(super) enum Request {
    Refresh {
        reason: RefreshReason,
        reply: Option<Reply<SessionState>>,
    },
    SignIn {
        code: String,
        verifier: String,
        reply: Reply<SessionState>,
    },
    SignOut {
        announced: AnnouncedSignOut,
        reply: Reply<()>,
    },
    /// Starts a browser sign-in, in the place of an earlier one.
    StartLogin { reply: Reply<LoginId> },
    /// Ends the browser sign-in with this ID, if it is still the newest.
    CancelLogin { id: LoginId, reply: Reply<()> },
    /// The computer woke up. Its clock may say that a browser sign-in is over.
    CheckLogin,
    /// The system could not open the browser for this browser sign-in.
    BrowserNotOpened { id: LoginId, kind: io::ErrorKind },
}

/// Turns the signals that `to_request` picks into requests, on a thread of their
/// own. That ends when the returned sender is dropped, with the signals, or with
/// the actor.
///
/// # Errors
/// Returns why the system gave no thread.
pub(super) fn forward_signals(
    thread_name: &str,
    signals: crossbeam_channel::Receiver<Signal>,
    requests: mpsc::Sender<Request>,
    to_request: fn(SignalKind) -> Option<Request>,
) -> io::Result<crossbeam_channel::Sender<Infallible>> {
    let (ends, ended) = crossbeam_channel::bounded(0);
    std::thread::Builder::new()
        .name(thread_name.into())
        .spawn(move || {
            loop {
                let signal = crossbeam_channel::select! {
                    recv(signals) -> signal => signal,
                    recv(ended) -> _ => return,
                };
                let Ok(signal) = signal else { return };
                if let Some(request) = to_request(signal.kind)
                    && requests.blocking_send(request).is_err()
                {
                    return;
                }
            }
        })?;
    Ok(ends)
}

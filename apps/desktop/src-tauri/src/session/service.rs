//! What the session part keeps across its attempts.

use std::path::PathBuf;
use std::sync::{Arc, Mutex, PoisonError};

use tokio::task::JoinSet;

use super::AuthServer;
use super::person::People;
use super::vault::Vault;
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

    pub fn take_profile_release(&self) -> Option<std::sync::mpsc::Receiver<()>> {
        self.profile_release.lock().expect("profile release").take()
    }
}

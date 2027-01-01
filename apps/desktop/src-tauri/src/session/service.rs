//! What the session part keeps across its runs.

use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use tokio::task::JoinSet;

use super::launcher::Clock;
use super::person::People;
use super::sign_in_watch::SignInWatch;
use super::vault::Vault;
use super::{AuthServer, OpenBrowser, ReturnLinks};
use crate::backoff::Backoff;
use crate::host::HostError;
use crate::signals::SignalBus;

/// Returns a value for which quitting waits until it is dropped.
pub(super) type QuitDelay = Arc<dyn Fn() -> Box<dyn Send> + Send + Sync>;

/// What every run of the session part shares.
pub(super) struct Service {
    pub server: AuthServer,
    pub vault: Vault,
    pub people: People,
    pub profiles: Result<PathBuf, HostError>,
    pub signals: Arc<SignalBus>,
    /// Links from the browser that no actor has looked at yet.
    pub links: ReturnLinks,
    pub open_browser: OpenBrowser,
    /// Decides when a browser sign-in is over.
    pub clock: Clock,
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
    /// Present while the store has not confirmed the first save of the current
    /// session. It outlives the actor that signed in.
    pub sign_in_watch: Mutex<Option<SignInWatch>>,
    /// The next profile stays open until the sender is dropped.
    #[cfg(test)]
    pub profile_release: Mutex<Option<std::sync::mpsc::Receiver<()>>>,
    /// The next profile opens only after the sender is dropped.
    #[cfg(test)]
    pub profile_opening: Mutex<Option<tokio::sync::oneshot::Receiver<()>>>,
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

    pub fn keep_sign_in_watch(&self, watch: SignInWatch) {
        let earlier = self.known_sign_in_watch().replace(watch);
        // Without the lock, because this ends a quit delay of the host.
        drop(earlier);
    }

    /// Takes over the session that is not saved yet, if there is one.
    pub fn take_sign_in_watch(&self) -> Option<SignInWatch> {
        self.known_sign_in_watch().take()
    }

    fn known_sign_in_watch(&self) -> MutexGuard<'_, Option<SignInWatch>> {
        self.sign_in_watch
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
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

    /// Lets the next profile open only after the returned sender is dropped.
    pub fn pause_profile_opening(&self) -> tokio::sync::oneshot::Sender<()> {
        let (resume, resumed) = tokio::sync::oneshot::channel();
        *self.profile_opening.lock().expect("profile opening") = Some(resumed);
        resume
    }

    /// Whether a profile has begun to open since [`Self::pause_profile_opening`].
    pub fn has_begun_profile_opening(&self) -> bool {
        self.profile_opening
            .lock()
            .expect("profile opening")
            .is_none()
    }

    /// Holds `opening` back while [`Self::pause_profile_opening`] says so.
    pub fn hold_profile_opening<F: Future + Send>(
        &self,
        opening: F,
    ) -> impl Future<Output = F::Output> + Send + use<F> {
        let paused = self.profile_opening.lock().expect("profile opening").take();
        async move {
            if let Some(resumed) = paused {
                let _ = resumed.await;
            }
            opening.await
        }
    }
}

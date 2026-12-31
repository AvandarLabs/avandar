//! The people whose sessions this app has not given up, how their sessions
//! arrive, and their renewal.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::SystemTime;

use tokio::sync::oneshot;

use super::service::Service;
use super::sign_out::end_on_server;
use super::{NativeSession, SessionError, StoredSession, Token};

/// A signed-in person. The access token lives here only.
pub(super) struct Person {
    stored: StoredSession,
    /// Missing until the server confirmed the session in this run.
    access: Option<Access>,
}

struct Access {
    token: Token,
    expires_at: SystemTime,
}

impl Person {
    /// The refresh token, and the access token while it still works.
    pub(super) fn into_tokens(self) -> (Token, Option<Token>) {
        let working = self
            .access
            .filter(|access| SystemTime::now() < access.expires_at)
            .map(|access| access.token);
        (self.stored.refresh_token, working)
    }
}

impl From<StoredSession> for Person {
    fn from(stored: StoredSession) -> Self {
        Self {
            stored,
            access: None,
        }
    }
}

impl From<NativeSession> for Person {
    fn from(session: NativeSession) -> Self {
        Self {
            stored: session.stored,
            access: Some(Access {
                token: session.access_token,
                expires_at: session.expires_at,
            }),
        }
    }
}

/// Who is signed in. All attempts of the session part share it, so that a
/// sign-out finds every session, also when no actor runs.
#[derive(Default)]
pub(super) struct People(Mutex<Known>);

#[derive(Default)]
struct Known {
    current: Option<Person>,
    /// Replaced by a later sign-in that the store has not confirmed yet.
    replaced: Vec<Person>,
}

impl People {
    /// The current person's session, as the store should hold it.
    pub(super) fn stored(&self) -> Option<StoredSession> {
        self.known()
            .current
            .as_ref()
            .map(|person| person.stored.clone())
    }

    /// Sets the state of the same session, or that there is none any more.
    pub(super) fn set_current(&self, person: Option<Person>) {
        self.known().current = person;
    }

    /// Signs in with another session, and keeps the one before it for
    /// [`Self::take_replaced`].
    pub(super) fn replace_current(&self, person: Person) {
        let mut known = self.known();
        let before = known.current.replace(person);
        known.replaced.extend(before);
    }

    pub(super) fn take_replaced(&self) -> Vec<Person> {
        std::mem::take(&mut self.known().replaced)
    }

    pub(super) fn take_all(&self) -> Vec<Person> {
        let Known { current, replaced } = std::mem::take(&mut *self.known());
        replaced.into_iter().chain(current).collect()
    }

    fn known(&self) -> MutexGuard<'_, Known> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// A one-time code on its way to the server. Dropping this value ends the
/// session that the code brings.
pub(super) struct Exchange {
    service: Arc<Service>,
    /// Shared with the task that waits for the server, so that quitting waits
    /// until both are done with a session that nobody takes.
    delayed_quit: Arc<Mutex<Option<Box<dyn Send>>>>,
    /// How the exchange ended. Whoever takes a session from here owns it.
    pub outcome: oneshot::Receiver<Result<NativeSession, SessionError>>,
}

impl Exchange {
    /// Sends the code on its own, because dropping the request would not stop
    /// the server from issuing a session.
    pub(super) fn start(service: &Arc<Service>, code: String, verifier: String) -> Self {
        let (sender, outcome) = oneshot::channel();
        let running = Arc::clone(service);
        let delayed_quit = Arc::default();
        let shared_delay = Arc::clone(&delayed_quit);
        tauri::async_runtime::spawn(async move {
            let exchanged = running.server.exchange(&code, &verifier).await;
            if let Err(Ok(session)) = sender.send(exchanged) {
                end_on_server(&running, vec![session.into()]);
            }
            // By now a refusal is known, or the request to end the session
            // delays quitting itself.
            drop(shared_delay);
        });
        Self {
            service: Arc::clone(service),
            delayed_quit,
            outcome,
        }
    }
}

impl Drop for Exchange {
    fn drop(&mut self) {
        // Before the task can learn that nobody waits any more.
        *self
            .delayed_quit
            .lock()
            .unwrap_or_else(PoisonError::into_inner) = self.service.delay_quit();
        // From here on the task ends a session itself. One that it has sent
        // before is still in the channel.
        self.outcome.close();
        if let Ok(Ok(session)) = self.outcome.try_recv() {
            end_on_server(&self.service, vec![session.into()]);
        }
    }
}

/// A session that the server has renewed.
pub(super) struct Renewal {
    pub session: NativeSession,
    /// Whether the store has it. Otherwise the vault keeps it.
    pub is_saved: bool,
}

/// Renews a session and saves the result. Dropping the future at any point is
/// safe, because the server still accepts the token that it replaced last.
pub(super) async fn renew(
    service: Arc<Service>,
    stored: StoredSession,
) -> Result<Renewal, SessionError> {
    service.vault.finish_change().await?;
    let session = service.server.renew(&stored.refresh_token).await?;
    let (known, confirmed) = (&stored.identity, &session.stored.identity);
    if (known.project, known.person) != (confirmed.project, confirmed.person) {
        return Err(SessionError::Proxy);
    }
    // The session works even when it cannot be saved now.
    let is_saved = service.vault.save(session.stored.clone()).await.is_ok();
    Ok(Renewal { session, is_saved })
}

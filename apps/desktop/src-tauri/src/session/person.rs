//! The people whose sessions this app has not given up, and their renewal.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::SystemTime;

use super::actor::Service;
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

/// Renews a session and saves the result. Dropping the future at any point is
/// safe, because the server still accepts the token that it replaced last.
pub(super) async fn renew(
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

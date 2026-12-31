//! The signed-in person, and what the app asks the server on their behalf.

use std::sync::Arc;
use std::time::SystemTime;

use super::actor::Service;
use super::{NativeSession, SessionError, StoredSession, Token};

/// The signed-in person. The access token lives here only.
pub(super) struct Person {
    pub stored: StoredSession,
    /// Missing until the server confirmed the session in this run.
    access: Option<Access>,
}

struct Access {
    token: Token,
    expires_at: SystemTime,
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

/// Ends the session of `person` on the server, and tries again until the server
/// answers. A store that refused the removal still holds the refresh token, and
/// only the server can make that token worthless.
///
/// The access token is used once, while it works. Later attempts renew the
/// session first, and store nothing. A refused renewal means that the session
/// has already ended.
pub(super) async fn end_on_server(service: Arc<Service>, person: Person) {
    let server = &service.server;
    let mut working = person
        .access
        .filter(|access| SystemTime::now() < access.expires_at)
        .map(|access| access.token);
    let mut pause = service.retry;
    loop {
        let ended = match working.take() {
            Some(token) => server.sign_out(&token).await,
            None => match server.renew(&person.stored.refresh_token).await {
                Ok(renewed) => server.sign_out(&renewed.access_token).await,
                Err(error) => Err(error),
            },
        };
        if matches!(ended, Ok(()) | Err(SessionError::Rejected)) {
            return;
        }
        tokio::time::sleep(pause.next_delay()).await;
    }
}

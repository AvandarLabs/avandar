//! One attempt to sign in through the browser.

use std::io;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use uuid::Uuid;

use super::{SessionError, Token};

/// How long an attempt lasts from the person's click in the app. The sign-in
/// server keeps an authorization request just as long, its `AuthorizationTTL`,
/// so a longer attempt could not succeed.
const LOGIN_LIFETIME: Duration = Duration::from_secs(10 * 60);

/// Names one attempt. It is no secret.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(transparent)]
pub struct LoginId(Uuid);

/// How an attempt stands. Only `Waiting` and `Finishing` can still bring a
/// session.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LoginStatus {
    /// The person continues in the browser.
    Waiting,
    /// The browser has answered, and the app gets its session.
    Finishing,
    /// The attempt took too long.
    Expired,
    /// The person or the sign-in server refused.
    Refused,
    /// The system could not open the browser.
    BrowserNotOpened,
    /// The browser has answered, but the sign-in server brought no session. It
    /// could not be reached or could not complete the request, or something else
    /// answered in its place.
    ConnectionFailed,
}

/// Why an attempt failed, for the diagnostics only. It names the kind of the
/// failure and never repeats a message, because that can hold the address of the
/// sign-in page.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum LoginFailure {
    /// The system could not open the browser.
    BrowserNotOpened(io::ErrorKind),
    /// The code from the browser brought no session.
    NoSession(SessionError),
}

/// The newest attempt as the app may show it. It never holds a secret.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Login {
    /// Names the attempt.
    pub id: LoginId,
    /// When it ends, in Unix milliseconds.
    pub expires_at: u64,
    /// How it stands.
    pub status: LoginStatus,
}

/// An attempt that waits for its link, as the credential store keeps it. Only
/// the app that holds the verifier can turn the browser's answer into a session.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LoginAttempt {
    id: LoginId,
    /// Comes back in the link, and shows that the link answers this attempt.
    state: Token,
    verifier: Token,
    /// In Unix milliseconds.
    expires_at: u64,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Entry {
    id: LoginId,
    state: String,
    verifier: String,
    expires_at: u64,
}

impl LoginAttempt {
    /// Makes a new attempt that begins at `now`.
    #[must_use]
    pub fn start(now: SystemTime) -> Self {
        Self {
            id: LoginId(Uuid::new_v4()),
            state: random_secret(),
            verifier: random_secret(),
            expires_at: unix_millis(now).saturating_add(millis(LOGIN_LIFETIME)),
        }
    }

    /// The bytes of one credential entry, for a [`super::SessionStore`] only.
    #[must_use]
    pub fn to_entry(&self) -> Vec<u8> {
        serde_json::json!({
            "id": self.id,
            "state": self.state.expose(),
            "verifier": self.verifier.expose(),
            "expiresAt": self.expires_at,
        })
        .to_string()
        .into_bytes()
    }

    /// Reads one credential entry. Bytes in any other form hold no attempt.
    #[must_use]
    pub fn from_entry(bytes: &[u8]) -> Option<Self> {
        let entry: Entry = serde_json::from_slice(bytes).ok()?;
        if entry.state.is_empty() || entry.verifier.is_empty() {
            return None;
        }
        Some(Self {
            id: entry.id,
            state: Token::new(entry.state),
            verifier: Token::new(entry.verifier),
            expires_at: entry.expires_at,
        })
    }

    /// How long the attempt still counts, by the computer's clock. Returns
    /// nothing when it is over. An end that lies further ahead than a whole
    /// attempt means that the clock was set back, and that is over too.
    pub(super) fn time_left(&self, now: SystemTime) -> Option<Duration> {
        let left = self.expires_at.checked_sub(unix_millis(now))?;
        let is_open = left > 0 && left <= millis(LOGIN_LIFETIME);
        is_open.then(|| Duration::from_millis(left))
    }

    /// Whether `state` is the one of this attempt. How long the answer takes
    /// says nothing about the difference.
    pub(super) fn has_state(&self, state: &Token) -> bool {
        let (expected, received) = (self.state.expose(), state.expose());
        expected.as_bytes().ct_eq(received.as_bytes()).into()
    }

    /// The PKCE challenge, from which nobody can work out the verifier.
    pub(super) fn challenge(&self) -> String {
        URL_SAFE_NO_PAD.encode(Sha256::digest(self.verifier.expose()))
    }

    pub(super) const fn id(&self) -> LoginId {
        self.id
    }

    pub(super) const fn state(&self) -> &Token {
        &self.state
    }

    pub(super) fn into_verifier(self) -> Token {
        self.verifier
    }

    pub(super) const fn as_login(&self, status: LoginStatus) -> Login {
        Login {
            id: self.id,
            expires_at: self.expires_at,
            status,
        }
    }
}

/// How a browser sign-in ends when its exchange brings no session.
pub(super) const fn failed_exchange_status(error: SessionError) -> LoginStatus {
    match error {
        SessionError::Rejected => LoginStatus::Refused,
        SessionError::Network
        | SessionError::Timeout
        | SessionError::Proxy
        | SessionError::Server
        | SessionError::NotRunning
        | SessionError::SessionNotConfigured
        | SessionError::StoreLocked
        | SessionError::StoreDenied { .. }
        | SessionError::StoreUnavailable
        | SessionError::AlreadySignedIn
        | SessionError::LinkRefused => LoginStatus::ConnectionFailed,
    }
}

/// 244 random bits in 64 characters, a length that PKCE allows for a verifier.
fn random_secret() -> Token {
    let half = || Uuid::new_v4().simple();
    Token::new(format!("{}{}", half(), half()))
}

fn unix_millis(time: SystemTime) -> u64 {
    // An earlier clock counts as 1970.
    time.duration_since(UNIX_EPOCH).map_or(0, millis)
}

fn millis(duration: Duration) -> u64 {
    u64::try_from(duration.as_millis()).unwrap_or(u64::MAX)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_attempt_counts_for_ten_minutes_of_the_computers_clock() {
        let start = UNIX_EPOCH + Duration::from_secs(1_800_000_000);
        let attempt = LoginAttempt::start(start);
        let left_after = |seconds| attempt.time_left(start + Duration::from_secs(seconds));
        assert_eq!(left_after(0), Some(Duration::from_secs(600)));
        assert_eq!(left_after(599), Some(Duration::from_secs(1)));
        assert_eq!(left_after(600), None);
        assert_eq!(left_after(6000), None);
        for back in [1, 3600] {
            assert_eq!(attempt.time_left(start - Duration::from_secs(back)), None);
        }
    }

    #[test]
    fn an_attempt_survives_as_an_entry_and_is_never_printed() {
        let attempt = LoginAttempt::start(SystemTime::now());
        let entry = attempt.to_entry();
        assert_eq!(LoginAttempt::from_entry(&entry), Some(attempt.clone()));
        assert!(entry.len() < 2560, "Windows keeps no larger entry");
        let shown = format!("{attempt:?}");
        assert!(!shown.contains(attempt.state.expose()));
        assert!(!shown.contains(attempt.verifier.expose()));
    }

    #[test]
    fn every_attempt_has_its_own_secrets() {
        let (one, other) = (
            LoginAttempt::start(SystemTime::now()),
            LoginAttempt::start(SystemTime::now()),
        );
        assert_ne!(one.id, other.id);
        assert!(one.has_state(&one.state) && !one.has_state(&other.state));
        assert!(!one.has_state(&Token::new("")));
        assert_ne!(one.verifier, other.verifier);
        assert_ne!(one.verifier, one.state);
    }
}

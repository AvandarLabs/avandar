//! The session's parts, split by what may be stored.

use std::fmt;
use std::time::SystemTime;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// A secret from the sign-in server. It cannot be serialized or printed.
#[derive(Clone, Eq, PartialEq)]
pub struct Token(String);

impl Token {
    /// Wraps a secret received from the server or the credential store.
    #[must_use]
    pub fn new(secret: impl Into<String>) -> Self {
        Self(secret.into())
    }

    /// The secret itself, for a request header or the credential store only.
    #[must_use]
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for Token {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("Token([hidden])")
    }
}

/// The person this computer knows, also without a connection.
#[derive(Clone, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Identity {
    /// Identifier of the Supabase project that issued the session.
    pub project: Uuid,
    /// The person's user ID in that project.
    pub person: Uuid,
    /// Name to show, or the email address when the account has none.
    pub name: String,
    /// When the server last confirmed the session, in Unix milliseconds.
    pub last_check: u64,
}

impl fmt::Debug for Identity {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Identity")
            .field("project", &self.project)
            .field("person", &self.person)
            .field("last_check", &self.last_check)
            .finish_non_exhaustive()
    }
}

/// Everything the credential store keeps. An access token has no place in it.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct StoredSession {
    /// Renews the session. The server replaces it on each use.
    pub refresh_token: Token,
    /// The person the session belongs to.
    pub identity: Identity,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Entry {
    refresh_token: String,
    identity: Identity,
}

impl StoredSession {
    /// The bytes of one credential entry, for a [`super::SessionStore`] only.
    #[must_use]
    pub fn to_entry(&self) -> Vec<u8> {
        serde_json::json!({
            "refreshToken": self.refresh_token.expose(),
            "identity": self.identity,
        })
        .to_string()
        .into_bytes()
    }

    /// Reads one credential entry. Bytes in any other form hold no session,
    /// and signing in replaces them.
    #[must_use]
    pub fn from_entry(bytes: &[u8]) -> Option<Self> {
        let entry: Entry = serde_json::from_slice(bytes).ok()?;
        if entry.refresh_token.is_empty() {
            return None;
        }
        Some(Self {
            refresh_token: Token(entry.refresh_token),
            identity: entry.identity,
        })
    }
}

/// A live session. Only its [`StoredSession`] outlives the process.
#[derive(Clone, Debug)]
pub struct NativeSession {
    /// Authorizes requests to the project. Kept in memory only.
    pub access_token: Token,
    /// When the access token stops working.
    pub expires_at: SystemTime,
    /// The part that the credential store keeps.
    pub stored: StoredSession,
}

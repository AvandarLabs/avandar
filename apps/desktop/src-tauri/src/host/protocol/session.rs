//! What the window may know about the session. No type here can hold a token.

use std::fmt;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::super::error::HostError;
use super::validation::{
    deserialize_non_negative_safe_int, ensure_payload_size, parse_strict_json,
};
use crate::session::{Identity, SessionState, SessionStatus};

/// Longest name that the window receives, in Unicode scalar values.
const MAX_PERSON_NAME_LENGTH: usize = 256;

/// Payload for a host `session` event. The person is only in a
/// [`SessionSnapshot`], because events also reach problem reports.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostSessionPayload {
    /// How the app stands with the sign-in server.
    pub state: SessionState,
}

/// The person whom this computer knows, for the window only.
#[derive(Clone, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SessionPerson {
    /// The user ID in the project.
    pub person: Uuid,
    /// Name to show, or the email address when the account has none.
    pub name: String,
    /// When the server last confirmed the session, in Unix milliseconds.
    #[serde(deserialize_with = "deserialize_non_negative_safe_int")]
    pub last_check: u64,
}

impl fmt::Debug for SessionPerson {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("SessionPerson")
            .field("last_check", &self.last_check)
            .finish_non_exhaustive()
    }
}

impl From<&Identity> for SessionPerson {
    fn from(identity: &Identity) -> Self {
        Self {
            person: identity.person,
            name: identity.name.chars().take(MAX_PERSON_NAME_LENGTH).collect(),
            last_check: identity.last_check,
        }
    }
}

/// The session as `session_snapshot` returns it.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SessionSnapshot {
    /// Number of the last host event before this was read.
    #[serde(deserialize_with = "deserialize_non_negative_safe_int")]
    pub seq: u64,
    /// How the app stands with the sign-in server.
    pub state: SessionState,
    /// The person, if this computer knows one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub identity: Option<SessionPerson>,
}

impl SessionSnapshot {
    /// Shows `status` as it was after the host event `seq`.
    #[must_use]
    pub fn new(seq: u64, status: &SessionStatus) -> Self {
        Self {
            seq,
            state: status.state,
            identity: status
                .identity
                .as_ref()
                .filter(|_| status.state != SessionState::SignedOut)
                .map(Into::into),
        }
    }
}

/// Parses and validates a wire JSON [`SessionSnapshot`].
///
/// # Errors
///
/// Returns [`crate::host::HostErrorCode::PayloadTooLarge`] or
/// [`crate::host::HostErrorCode::InvalidPayload`].
pub fn parse_session_snapshot_json(raw: &str) -> Result<SessionSnapshot, HostError> {
    ensure_payload_size(raw.len())?;
    let snapshot: SessionSnapshot = parse_strict_json(raw)?;
    if snapshot.state == SessionState::SignedOut && snapshot.identity.is_some() {
        return Err(HostError::invalid_payload());
    }
    Ok(snapshot)
}

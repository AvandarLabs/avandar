//! What the window may know about the session. No type here can hold a token.

use std::fmt;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::super::error::HostError;
use super::validation::{
    deserialize_non_negative_safe_int, ensure_payload_size, parse_strict_json,
};
use crate::session::{Identity, Login, LoginId, LoginStatus, SessionState, SessionStatus};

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

/// The newest sign-in through the browser, for the window only. Its address, its
/// link and every secret in them stay on the native side.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SessionLogin {
    /// Names the sign-in in `session_cancel_login`.
    pub id: LoginId,
    /// When it ends, in Unix milliseconds.
    #[serde(deserialize_with = "deserialize_non_negative_safe_int")]
    pub expires_at: u64,
    /// How it stands.
    pub status: LoginStatus,
}

impl From<Login> for SessionLogin {
    fn from(login: Login) -> Self {
        Self {
            id: login.id,
            expires_at: login.expires_at,
            status: login.status,
        }
    }
}

/// Request envelope accepted by `session_cancel_login`.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SessionCancelLoginRequest {
    /// The sign-in that the person no longer wants.
    pub id: LoginId,
}

/// Parses and validates a wire JSON [`SessionCancelLoginRequest`].
///
/// # Errors
///
/// Returns [`crate::host::HostErrorCode::PayloadTooLarge`] or
/// [`crate::host::HostErrorCode::InvalidPayload`].
pub fn parse_cancel_login_request_json(raw: &str) -> Result<SessionCancelLoginRequest, HostError> {
    ensure_payload_size(raw.len())?;
    parse_strict_json(raw)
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
    /// The newest sign-in through the browser, while nobody is signed in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub login: Option<SessionLogin>,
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
            login: status
                .login
                .filter(|_| can_have_login(status.state))
                .map(Into::into),
        }
    }
}

/// Whether nobody is signed in, and the app knows that.
const fn can_have_login(state: SessionState) -> bool {
    match state {
        SessionState::SignedOut | SessionState::Rejected => true,
        SessionState::Refreshing
        | SessionState::Online
        | SessionState::OfflineKnown
        | SessionState::StoreLocked => false,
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
    let has_wrong_person = snapshot.state == SessionState::SignedOut && snapshot.identity.is_some();
    let has_wrong_login = snapshot.login.is_some() && !can_have_login(snapshot.state);
    if has_wrong_person || has_wrong_login {
        return Err(HostError::invalid_payload());
    }
    Ok(snapshot)
}

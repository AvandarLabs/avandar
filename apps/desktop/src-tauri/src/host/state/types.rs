//! Request, response, diagnostic, and retry-transition types for [`super::HostState`].

use super::super::error::{HostError, HostErrorCode};
use super::super::protocol::{
    HostCloseReplyRequest, HostRetryRequest, HostSetMenuRequest, HostSnapshot, PartState,
    SessionSnapshot,
};
use crate::session::{LoginFailure, LoginId};

/// Redacted diagnostic record containing only static event labels, enum codes, and numeric counters.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct HostDiagnosticEntry {
    /// Static event identifier.
    pub event: &'static str,
    /// Optional structured error code.
    pub code: Option<HostErrorCode>,
    /// Optional host sequence number.
    pub seq: Option<u64>,
    /// Optional numeric count.
    pub count: Option<u64>,
    /// Why a browser sign-in failed, for the event that records it.
    pub login_failure: Option<LoginFailure>,
}

/// Typed host operation request accepted by [`super::HostState::dispatch`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum HostRequest {
    /// Fetch the current ordered snapshot.
    Snapshot,
    /// Retry one failed native subsystem.
    Retry(HostRetryRequest),
    /// Apply localized native menu labels.
    SetMenu(Box<HostSetMenuRequest>),
    /// Reply to a pending close confirmation.
    CloseReply(HostCloseReplyRequest),
    /// Unparsed wire operation name and JSON payload string.
    Raw {
        /// Wire command name.
        operation: String,
        /// Raw JSON payload string.
        payload_json: String,
    },
}

/// Typed host operation response returned by [`super::HostState::dispatch`].
#[derive(Clone, Debug, PartialEq)]
pub enum HostResponse {
    /// Ordered readiness snapshot.
    Snapshot(HostSnapshot),
    /// The session, with the person if one is known.
    Session(SessionSnapshot),
    /// The browser sign-in that the window wants to end.
    CancelLogin(LoginId),
    /// Empty success acknowledgement.
    Ack,
}

/// Resulting state and optional typed error produced when retrying a subsystem.
#[derive(Clone, Debug, PartialEq)]
pub struct PartTransition {
    /// New lifecycle state for the retried subsystem.
    pub state: PartState,
    /// Optional typed [`HostError`] when `state` is [`PartState::Failed`].
    pub error: Option<HostError>,
}

impl PartTransition {
    /// Creates a transition to `state` with no attached [`HostError`].
    #[must_use]
    pub const fn from_state(state: PartState) -> Self {
        Self { state, error: None }
    }

    /// Creates a failed transition carrying a typed [`HostError`].
    #[must_use]
    pub const fn failed(error: HostError) -> Self {
        Self {
            state: PartState::Failed,
            error: Some(error),
        }
    }
}

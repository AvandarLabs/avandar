//! How the session part ends when it cannot go on.

use super::{Identity, SessionError, SessionState};
use crate::host::HostError;

/// Why the session part cannot go on, and what the app shows meanwhile.
pub(super) struct Failure {
    pub part: HostError,
    /// For everyone who still waits for a renewal.
    pub answer: SessionError,
    pub state: SessionState,
    pub identity: Option<Identity>,
}

impl Failure {
    /// The credential store must work before anything else can.
    pub(super) const fn store(error: SessionError, identity: Option<Identity>) -> Self {
        Self {
            part: error.as_part_error(),
            answer: error,
            state: SessionState::StoreLocked,
            identity,
        }
    }

    /// The person is known, but the profile cannot be opened.
    pub(super) const fn profile(error: HostError, identity: Identity) -> Self {
        Self {
            part: error,
            answer: SessionError::NotRunning,
            state: SessionState::OfflineKnown,
            identity: Some(identity),
        }
    }
}

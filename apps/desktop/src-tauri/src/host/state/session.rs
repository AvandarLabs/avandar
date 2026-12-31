//! The session as the window was last told, and the events that tell it.

use super::super::error::HostError;
use super::super::protocol::{HostEventPayload, HostSessionPayload, Part, SessionSnapshot};
use super::HostState;
use crate::session::SessionStatus;

impl HostState {
    /// Follows the session behind `source`, which must only read memory and
    /// must not use the host.
    pub fn set_session_source<F>(&mut self, source: F)
    where
        F: Fn() -> SessionStatus + Send + Sync + 'static,
    {
        self.session_source = Some(Box::new(source));
    }

    /// Takes over the current status and queues its event. Nothing happens
    /// when the window already knows it. The event carries only the state, so
    /// the window reads a [`SessionSnapshot`] to learn who the person is.
    ///
    /// # Errors
    ///
    /// Returns [`crate::host::HostErrorCode::InternalError`] if sequence
    /// numbering overflows, leaving the known status unchanged.
    pub fn sync_session(&mut self) -> Result<(), HostError> {
        let Some(status) = self.session_source.as_ref().map(|source| source()) else {
            return Ok(());
        };
        if status == self.session {
            return Ok(());
        }
        let state = status.state;
        let event = self
            .queue
            .push(HostEventPayload::Session(HostSessionPayload { state }))?;
        self.session = status;
        self.record_diagnostic("session_changed", None, Some(event.seq), None);
        Ok(())
    }

    /// Queues a changed session directly before the outcome of its own part, so
    /// that no reader sees one without the other.
    pub(super) fn sync_session_of(&mut self, part: Part) -> Result<(), HostError> {
        match part {
            Part::Session => self.sync_session(),
            Part::Database | Part::Query => Ok(()),
        }
    }

    /// Returns the session that belongs to the last queued event.
    #[must_use]
    pub fn session_snapshot(&self) -> SessionSnapshot {
        SessionSnapshot::new(self.queue.current_seq(), &self.session)
    }
}

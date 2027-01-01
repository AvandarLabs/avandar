//! The session as the window was last told, and the events that tell it.

use super::super::error::HostError;
use super::super::protocol::{
    HostEvent, HostEventPayload, HostSessionPayload, Part, PartState, SessionSnapshot,
};
use super::HostState;
use crate::session::{SessionChange, SessionError, SessionStatus};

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
    /// when the window already knows it, or when only the failure of the
    /// session part may show it. The event carries only the state, so the
    /// window reads a [`SessionSnapshot`] to learn who the person is.
    ///
    /// A failed session part takes over why a sign-out did not finish, so that
    /// no reader sees the new state with an earlier reason.
    ///
    /// # Errors
    ///
    /// Returns [`crate::host::HostErrorCode::InternalError`] if sequence
    /// numbering overflows. Without its event the known status stays unchanged.
    pub fn sync_session(&mut self) -> Result<(), HostError> {
        match self.current_session() {
            Some(status) if !status.comes_with_failure => self.take_over_session(status),
            Some(_) | None => Ok(()),
        }
    }

    fn current_session(&self) -> Option<SessionStatus> {
        self.session_source.as_ref().map(|source| source())
    }

    fn take_over_session(&mut self, status: SessionStatus) -> Result<(), HostError> {
        if status == self.session {
            return Ok(());
        }
        let (state, sign_out_error) = (status.state, status.sign_out_error);
        let event = self
            .queue
            .push(HostEventPayload::Session(HostSessionPayload { state }))?;
        self.session = status;
        self.record_diagnostic("session_changed", None, Some(event.seq), None);
        // A part that still runs or starts takes it over when it fails.
        if let Some(error) = sign_out_error
            && self.parts.session == PartState::Failed
        {
            self.set_part_failed(Part::Session, error.as_part_error())?;
        }
        Ok(())
    }

    /// Shows a changed session, and starts its part again when a sign-out has
    /// ended without it. Both happen under one host lock, so no reader sees the
    /// signed-out state with the reason why the part had stopped. Why a browser
    /// sign-in failed goes to the diagnostics only.
    ///
    /// The new start replaces one that has already failed and only waits to
    /// report it.
    pub(crate) fn follow_session(&mut self, change: SessionChange) -> Result<(), HostError> {
        self.sync_session()?;
        match change {
            SessionChange::Status => Ok(()),
            SessionChange::SignedOutAlone => {
                self.begin_part_launch(Part::Session, true).map(|_| ())
            }
            SessionChange::LoginFailed(failure) => {
                self.record_login_failure(failure);
                Ok(())
            }
        }
    }

    /// Fails `part` on behalf of one of its attempts. A sign-out beside the
    /// attempt that did not finish outranks the attempt's own reason, because
    /// the next start ends that sign-out first.
    pub(super) fn fail_part_of_attempt(
        &mut self,
        part: Part,
        error: HostError,
    ) -> Result<HostEvent, HostError> {
        let sign_out_error = self
            .session
            .sign_out_error
            .filter(|_| part == Part::Session);
        self.set_part_failed(
            part,
            sign_out_error.map_or(error, SessionError::as_part_error),
        )
    }

    /// Queues a changed session directly before the failure of its own part, so
    /// that no reader sees one without the other.
    pub(super) fn sync_session_of_failed(&mut self, part: Part) -> Result<(), HostError> {
        match (part, self.current_session()) {
            (Part::Session, Some(status)) => self.take_over_session(status),
            (Part::Session, None) | (Part::Database | Part::Query, _) => Ok(()),
        }
    }

    /// Returns the session that belongs to the last queued event.
    #[must_use]
    pub fn session_snapshot(&self) -> SessionSnapshot {
        SessionSnapshot::new(self.queue.current_seq(), &self.session)
    }
}

//! Launch, settlement and retirement of the native parts' attempts.

use std::sync::Arc;

use super::super::error::HostError;
use super::super::protocol::{HostEvent, Part, PartState};
use super::{GuardRelease, GuardReleases, HostState, OwnerTicket};
use crate::window::startup::LaunchedPart;

pub(in crate::host) struct PartLaunchWork {
    pub part: Part,
    pub generation: u64,
    pub run: Box<dyn FnOnce() -> LaunchedPart + Send>,
}

impl HostState {
    /// Configures native work that `ManagedHost` executes outside its state
    /// lock.
    pub fn set_background_launcher<F>(&mut self, launcher: F)
    where
        F: Fn(Part, bool) -> LaunchedPart + Send + Sync + 'static,
    {
        self.background_launcher = Some(Arc::new(launcher));
    }

    /// Enqueues initial independent native launches without performing their
    /// work.
    pub fn start_parts(&mut self) {
        for part in [Part::Session, Part::Database, Part::Query] {
            let _ = self.begin_part_launch(part, false);
        }
    }

    pub(in crate::host) fn invalidate_part(&mut self, part: Part) {
        let generation = self.generations.entry(part).or_default();
        *generation = generation.saturating_add(1);
    }

    pub(in crate::host) fn begin_part_launch(
        &mut self,
        part: Part,
        retry: bool,
    ) -> Result<HostEvent, HostError> {
        if self.closed {
            return Err(HostError::part_not_retryable_with_failed(false));
        }
        let launcher = self
            .background_launcher
            .clone()
            .ok_or_else(HostError::internal)?;
        let event = self.set_part_state(part, PartState::Starting)?;
        self.retire_guard(part);
        let generation = self.generations[&part];
        self.pending_launches.push(PartLaunchWork {
            part,
            generation,
            run: Box::new(move || launcher(part, retry)),
        });
        Ok(event)
    }

    pub(in crate::host) fn take_launches(&mut self) -> Vec<PartLaunchWork> {
        std::mem::take(&mut self.pending_launches)
    }

    /// Takes the retired guards. Drop them only after freeing the host lock.
    pub(in crate::host) fn take_releases(&mut self) -> Vec<GuardRelease> {
        std::mem::take(&mut self.pending_releases)
    }

    /// Shares which attempts still run and which retired guards are not yet
    /// released, so that callers can wait for them without the host lock.
    pub(in crate::host) fn guard_releases(&self) -> Arc<GuardReleases> {
        Arc::clone(&self.guard_releases)
    }

    pub(in crate::host) fn retire_guard(&mut self, part: Part) {
        let guard = self.resources.remove(&part);
        self.queue_release(part, guard);
    }

    /// Only queues the guard, because dropping it may block.
    fn queue_release(&mut self, part: Part, guard: Option<Box<dyn Send>>) {
        self.pending_releases
            .extend(guard.map(|guard| self.guard_releases.begin(part, guard)));
    }

    /// Admits a current attempt and registers it under the same host lock. The
    /// part's next attempt waits until the returned ticket is dropped.
    pub(in crate::host) fn admit_launch(&self, part: Part, generation: u64) -> Option<OwnerTicket> {
        self.accepts_launch(part, generation)
            .then(|| self.guard_releases.begin_attempt(part))
    }

    fn accepts_launch(&self, part: Part, generation: u64) -> bool {
        !self.closed && self.generations.get(&part) == Some(&generation)
    }

    /// Settles one attempt. Returns the part's new generation when the host
    /// accepted the attempt as the part's running service. A later failure
    /// report counts only while that generation lasts.
    pub(crate) fn finish_launch(
        &mut self,
        part: Part,
        generation: u64,
        outcome: LaunchedPart,
    ) -> Result<Option<u64>, HostError> {
        let LaunchedPart {
            transition,
            resource,
            on_accepted: _,
        } = outcome;
        if !self.accepts_launch(part, generation) {
            self.queue_release(part, resource);
            return Ok(None);
        }
        let failure = transition
            .error
            .filter(|_| transition.state == PartState::Failed);
        let settled = match failure {
            Some(error) => self
                .sync_session_of_failed(part)
                .and_then(|()| self.fail_part_of_attempt(part, error)),
            // An actor that has given up by now reports its failure next.
            None => match part {
                Part::Session => self.sync_session(),
                Part::Database | Part::Query => Ok(()),
            }
            .and_then(|()| self.set_part_state(part, transition.state)),
        };
        let is_retained =
            settled.is_ok() && !matches!(transition.state, PartState::Failed | PartState::Inactive);
        let unused = if is_retained {
            resource.and_then(|resource| self.resources.insert(part, resource))
        } else {
            resource
        };
        self.queue_release(part, unused);
        settled.map(|_| is_retained.then(|| self.generations[&part]))
    }

    /// Fails `part` on behalf of an accepted attempt. This changes nothing
    /// once the part left the generation that [`Self::finish_launch`] returned,
    /// because then another attempt or the shutdown owns the part.
    pub(in crate::host) fn fail_attempt(
        &mut self,
        part: Part,
        generation: u64,
        error: HostError,
    ) -> Result<(), HostError> {
        if self.accepts_launch(part, generation) {
            self.sync_session_of_failed(part)?;
            self.fail_part_of_attempt(part, error)?;
        }
        Ok(())
    }

    /// Reject new and unfinished work while active services keep their guards.
    pub(crate) fn stop_launches(&mut self) {
        self.closed = true;
        self.pending_launches.clear();
    }

    /// Invalidates every outstanding attempt and retires current native
    /// resource guards.
    /// This never waits for a launcher that is still running. `ManagedHost`
    /// releases the guards on workers after it frees its state lock.
    ///
    /// # Errors
    /// Returns a redacted sequence-overflow error after ownership is
    /// invalidated.
    pub fn close_parts(&mut self) -> Result<(), HostError> {
        self.stop_launches();
        let parts = [Part::Session, Part::Database, Part::Query];
        for part in parts {
            self.retire_guard(part);
        }
        for part in parts {
            self.set_part_state(part, PartState::Inactive)?;
        }
        Ok(())
    }
}

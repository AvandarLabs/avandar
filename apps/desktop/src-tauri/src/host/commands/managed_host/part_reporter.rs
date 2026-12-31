//! Failure reports of services that outlive their launch.

use std::sync::{Arc, Mutex, Weak};

use super::super::super::state::GuardReleases;
use super::super::super::{HostError, HostState, Part};
use super::{EventSink, ManagedHost, WorkerSpawner};

/// Lets the service behind a launched part report that it failed later.
///
/// It speaks only for the attempt that the host accepted. The report of an
/// attempt that was replaced, or that already failed, changes nothing.
pub struct PartReporter {
    pub(super) state: Weak<Mutex<HostState>>,
    pub(super) guard_releases: Arc<GuardReleases>,
    pub(super) sink: Option<EventSink>,
    pub(super) spawn: WorkerSpawner,
    pub(super) part: Part,
    pub(super) generation: u64,
}

impl PartReporter {
    /// Marks the part failed and sends the queued events. The host then drops
    /// the attempt's resource on a worker, so the caller must already be free
    /// of anything that this drop waits for.
    pub fn fail(self, error: HostError) {
        let Some(state) = self.state.upgrade() else {
            return;
        };
        let host = ManagedHost {
            state,
            guard_releases: self.guard_releases,
            sink: self.sink,
            spawn: self.spawn,
        };
        let _ = host.with_state(|state| {
            state.fail_attempt(self.part, self.generation, error)?;
            if let Some(sink) = &host.sink {
                ManagedHost::emit_queued(state, |event| sink(event));
            }
            Ok(())
        });
    }
}

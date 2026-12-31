//! The work of one part's launch attempt, on its own worker.

use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::{Mutex, Weak};

use tokio::sync::oneshot;

use super::super::super::state::{GuardRelease, PartTransition};
use super::super::super::{HostError, HostState, Part};
use super::{EventSink, ManagedHost, PartReporter, release_guard};
use crate::window::startup::LaunchedPart;

/// Runs one attempt, settles its outcome in the host and releases what it
/// retired. `completed` is sent only if the attempt got that far.
///
/// An accepted attempt hands `attempt` to its service, which reports later
/// failures through it.
pub(super) fn run_launch(
    attempt: PartReporter,
    run: Box<dyn FnOnce() -> LaunchedPart + Send>,
    completed: oneshot::Sender<()>,
) {
    let PartReporter {
        state,
        guard_releases,
        sink,
        spawn,
        part,
        generation,
    } = attempt;
    // The part's previous attempt or guard may still own what this attempt
    // opens, such as a profile lock.
    guard_releases.wait_for_part(part);
    // Dispatch releases the state lock before spawning. Close or replacement
    // may have won the race to start this attempt.
    let admitted = state.upgrade().and_then(|state| {
        let state = state.lock().ok()?;
        state.admit_launch(part, generation)
    });
    let Some(ticket) = admitted else {
        return;
    };
    let mut outcome = catch_unwind(AssertUnwindSafe(run))
        .unwrap_or_else(|_| LaunchedPart::new(PartTransition::failed(HostError::internal())));
    let on_accepted = outcome.on_accepted.take();
    let settled = settle(&state, sink.as_ref(), (part, generation), outcome);
    let Some((accepted, releases)) = settled else {
        return;
    };
    if let (Some(on_accepted), Some(generation)) = (on_accepted, accepted) {
        on_accepted(PartReporter {
            state: Weak::clone(&state),
            guard_releases,
            sink,
            spawn,
            part,
            generation,
        });
    }
    for release in releases {
        release_guard(&state, release);
    }
    drop(ticket);
    let _ = completed.send(());
}

/// Settles the attempt's outcome in the host and sends what that queued.
/// Returns the accepted generation and the guards to release, or nothing if
/// the host is gone.
fn settle(
    state: &Weak<Mutex<HostState>>,
    sink: Option<&EventSink>,
    (part, generation): (Part, u64),
    outcome: LaunchedPart,
) -> Option<(Option<u64>, Vec<GuardRelease>)> {
    let state = state.upgrade()?;
    let mut state = state.lock().ok()?;
    let settled = state.finish_launch(part, generation, outcome);
    if let Some(sink) = sink {
        ManagedHost::emit_queued(&mut state, |event| sink(event));
    }
    Some((settled.ok().flatten(), state.take_releases()))
}

//! Starts one session actor, stops it, and reports its failure to the host.

use std::convert::Infallible;
use std::panic::AssertUnwindSafe;
use std::sync::Arc;
use std::time::Duration;

use futures_util::FutureExt as _;
use tokio::sync::{mpsc, oneshot};

use super::Session;
use super::actor::Actor;
use super::service::Service;
use crate::host::{HostError, PartReporter};

const QUEUED_REQUESTS: usize = 64;
/// Longest wait for an actor to give up its profile. It gives up at once,
/// unless the disk is slow or the store still removes a session.
const STOP_LIMIT: Duration = Duration::from_secs(5);

/// A started actor, for the host to keep. Dropping it stops the actor and
/// waits, within a limit, until the profile is free for the next attempt.
pub(super) struct ActorHandle {
    stop: Option<oneshot::Sender<Infallible>>,
    /// Disconnects when nothing of the actor can hold the profile any more, and
    /// no removal from the store is running.
    released: crossbeam_channel::Receiver<Infallible>,
}

impl Drop for ActorHandle {
    fn drop(&mut self) {
        drop(self.stop.take());
        let _ = self.released.recv_timeout(STOP_LIMIT);
    }
}

/// Starts an actor and blocks until it knows who is signed in and holds that
/// person's profile. Each step has its own limit, so this always returns.
///
/// The returned sender takes the means to report a later failure.
///
/// # Errors
/// Returns why the session part cannot start. Nothing of the actor is left.
pub(super) fn start(
    service: &Arc<Service>,
    session: &Session,
) -> Result<(ActorHandle, oneshot::Sender<PartReporter>), HostError> {
    let (stop, stopped) = oneshot::channel();
    let (holder, released) = crossbeam_channel::bounded(0);
    let (started, outcome) = crossbeam_channel::bounded(1);
    let (reporter, accepted) = oneshot::channel();
    let actor = Actor::new(
        Arc::clone(service),
        session.clone(),
        mpsc::channel(QUEUED_REQUESTS),
        holder,
    );
    let handle = ActorHandle {
        stop: Some(stop),
        released,
    };
    tauri::async_runtime::spawn(supervise(actor, stopped, started, accepted));
    outcome
        .recv()
        .unwrap_or_else(|_| Err(HostError::internal()))
        .map(|()| (handle, reporter))
}

/// Runs `actor` until it is stopped or fails. A failure after the start goes to
/// the host, so that a ready part always has a running actor.
async fn supervise(
    mut actor: Actor,
    stopped: oneshot::Receiver<Infallible>,
    started: crossbeam_channel::Sender<Result<(), HostError>>,
    accepted: oneshot::Receiver<PartReporter>,
) {
    let failure = tokio::select! {
        biased;
        _ = stopped => None,
        ended = AssertUnwindSafe(actor.run(started)).catch_unwind() => {
            ended.unwrap_or_else(|_| Some(HostError::internal()))
        }
    };
    // The host drops the handle when it hears of the failure, and that drop
    // waits for everything that can hold the profile.
    actor.close().await;
    if let Some(error) = failure
        && let Ok(reporter) = accepted.await
    {
        reporter.fail(error);
    }
}

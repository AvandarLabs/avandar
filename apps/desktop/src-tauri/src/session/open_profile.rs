//! The signed-in person's open profile and the signals it brings.

use std::convert::Infallible;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use tokio::sync::mpsc;
use uuid::Uuid;

use super::RefreshReason;
use super::handle::Request;
use crate::host::{HostError, HostErrorCode};
use crate::profile::{Lease, Profile};
use crate::signals::{Signal, SignalBus, SignalKind};

/// Longest wait for the disk while a profile opens.
const OPEN_LIMIT: Duration = Duration::from_secs(10);

/// One person's open profile. Dropping it frees the profile and ends its
/// signals. Fields drop in declaration order.
pub(super) struct OpenProfile {
    person: Uuid,
    _lease: Arc<Lease>,
    /// Ends the thread that forwards this profile's signals.
    _signals: crossbeam_channel::Sender<Infallible>,
    _holder: crossbeam_channel::Sender<Infallible>,
}

impl OpenProfile {
    /// Opens the profile of one project and person off the async threads, and
    /// turns its signals into `requests`. `holder` lives as long as anything
    /// here can still hold the profile, also when nobody waits any more.
    ///
    /// # Errors
    /// Returns why the profile cannot be opened, or a storage error when the
    /// disk does not answer in time.
    pub(super) async fn open(
        root: Result<PathBuf, HostError>,
        (project, person): (Uuid, Uuid),
        signals: Arc<SignalBus>,
        requests: mpsc::Sender<Request>,
        holder: crossbeam_channel::Sender<Infallible>,
    ) -> Result<Self, HostError> {
        let opening = tokio::task::spawn_blocking(move || {
            // Moved in here first, so that a failure drops it after the lease.
            let holder = holder;
            let lease = Arc::new(Profile::open(&root?, project, person)?);
            let received = signals.subscribe_for_lease(&lease);
            let (ends, ended) = crossbeam_channel::bounded(0);
            std::thread::Builder::new()
                .name("avandar-session-signals".into())
                .spawn(move || forward_signals(&received, &ended, &requests))
                .map_err(|_| HostError::internal())?;
            Ok(Self {
                person,
                _lease: lease,
                _signals: ends,
                _holder: holder,
            })
        });
        tokio::time::timeout(OPEN_LIMIT, opening).await.map_or_else(
            |_| Err(HostError::simple(HostErrorCode::StorageUnavailable, true)),
            |opened| opened.unwrap_or_else(|_| Err(HostError::internal())),
        )
    }

    pub(super) const fn person(&self) -> Uuid {
        self.person
    }
}

/// Turns the signals that call for a renewal into requests, until the profile
/// closes or the actor ends.
fn forward_signals(
    signals: &crossbeam_channel::Receiver<Signal>,
    ended: &crossbeam_channel::Receiver<Infallible>,
    requests: &mpsc::Sender<Request>,
) {
    loop {
        let signal = crossbeam_channel::select! {
            recv(signals) -> signal => signal,
            recv(ended) -> _ => return,
        };
        let reason = match signal.map(|signal| signal.kind) {
            Ok(SignalKind::Wake) => RefreshReason::Wake,
            Ok(SignalKind::Network) => RefreshReason::Reconnect,
            Ok(
                SignalKind::Start
                | SignalKind::Foreground
                | SignalKind::BeforeClose
                | SignalKind::BeforeUpdate,
            ) => continue,
            Err(_) => return,
        };
        let request = Request::Refresh {
            reason,
            reply: None,
        };
        if requests.blocking_send(request).is_err() {
            return;
        }
    }
}

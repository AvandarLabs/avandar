//! The signed-in person's open profile and the signals it brings.

use std::convert::Infallible;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use tokio::sync::mpsc;
use uuid::Uuid;

use super::RefreshReason;
use super::request::{Request, forward_signals};
use crate::host::{HostError, HostErrorCode};
use crate::profile::{Lease, Profile};
use crate::signals::{SignalBus, SignalKind};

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
            let ends =
                forward_signals("avandar-session-signals", received, requests, renewal_after)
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

/// The renewal that a signal calls for.
const fn renewal_after(signal: SignalKind) -> Option<Request> {
    let reason = match signal {
        SignalKind::Wake => RefreshReason::Wake,
        SignalKind::Network => RefreshReason::Reconnect,
        SignalKind::Start
        | SignalKind::Foreground
        | SignalKind::BeforeClose
        | SignalKind::BeforeUpdate => return None,
    };
    Some(Request::Refresh {
        reason,
        reply: None,
    })
}

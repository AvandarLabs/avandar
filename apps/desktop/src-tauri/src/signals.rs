//! Ordered native lifecycle events for active native services.

use crate::profile::Lease;
use crossbeam_channel::{Receiver, Sender, TrySendError, bounded};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex, OnceLock, Weak};
use std::time::Instant;

/// Lifecycle transitions understood by native background work.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SignalKind {
    /// Native host has started.
    Start,
    /// Main window became active.
    Foreground,
    /// Operating system resumed from sleep.
    Wake,
    /// Local network interfaces changed.
    Network,
    /// Approved shutdown is beginning.
    BeforeClose,
    /// Approved update is beginning.
    BeforeUpdate,
}
impl SignalKind {
    const fn index(self) -> usize {
        match self {
            Self::Start => 0,
            Self::Foreground => 1,
            Self::Wake => 2,
            Self::Network => 3,
            Self::BeforeClose => 4,
            Self::BeforeUpdate => 5,
        }
    }
}

/// Sequenced event. Gaps mark coalesced duplicates or a full consumer queue.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Signal {
    /// Monotonic source sequence including suppressed events.
    pub seq: u64,
    /// Native lifecycle transition.
    pub kind: SignalKind,
}
struct Subscriber {
    sender: Sender<Signal>,
    lease: Option<Weak<Lease>>,
}
#[derive(Default)]
struct BusState {
    seq: u64,
    last: [Option<u64>; 6],
    subscribers: Vec<Subscriber>,
}

/// Native event broadcaster independent from the sync implementation.
pub struct SignalBus {
    state: Mutex<BusState>,
    started: Instant,
}
impl Default for SignalBus {
    fn default() -> Self {
        Self {
            state: Mutex::new(BusState::default()),
            started: Instant::now(),
        }
    }
}
impl SignalBus {
    fn add_subscriber(&self, lease: Option<Weak<Lease>>) -> Receiver<Signal> {
        let (sender, receiver) = bounded(64);
        if let Ok(mut state) = self.state.lock() {
            state.subscribers.push(Subscriber { sender, lease });
        }
        receiver
    }
    /// Receives lifecycle events only while the lease remains live and owned.
    #[must_use]
    pub fn subscribe_for_lease(&self, lease: &Arc<Lease>) -> Receiver<Signal> {
        self.add_subscriber(Some(Arc::downgrade(lease)))
    }
    /// Receives app-wide native lifecycle events in a bounded queue.
    #[must_use]
    pub fn subscribe(&self) -> Receiver<Signal> {
        self.add_subscriber(None)
    }
    /// Records a native event using the app's monotonic clock.
    pub fn record_now(&self, kind: SignalKind) {
        self.record(
            kind,
            u64::try_from(self.started.elapsed().as_millis()).unwrap_or(u64::MAX),
        );
    }
    /// Records a native event at a monotonic millisecond timestamp.
    /// Duplicate system notifications within 250 ms coalesce without hiding gaps.
    pub fn record(&self, kind: SignalKind, millis: u64) {
        let Ok(mut state) = self.state.lock() else {
            return;
        };
        let Some(seq) = state.seq.checked_add(1) else {
            return;
        };
        state.seq = seq;
        let last = &mut state.last[kind.index()];
        if last.is_some_and(|previous| {
            matches!(
                kind,
                SignalKind::Start | SignalKind::BeforeClose | SignalKind::BeforeUpdate
            ) || millis.saturating_sub(previous) < 250
        }) {
            return;
        }
        *last = Some(millis);
        state.subscribers.retain(|subscriber| {
            if let Some(lease) = &subscriber.lease {
                let Some(lease) = lease.upgrade() else {
                    return false;
                };
                if lease.ensure_active().is_err() {
                    return false;
                }
            }
            // Keep two slots available for the one-shot terminal events.
            if !matches!(kind, SignalKind::BeforeClose | SignalKind::BeforeUpdate)
                && subscriber.sender.len() >= 62
            {
                return true;
            }
            !matches!(
                subscriber.sender.try_send(Signal { seq, kind }),
                Err(TrySendError::Disconnected(_))
            )
        });
    }
}

/// Application-owned native source shared by OS adapters and resource consumers.
#[must_use]
pub fn app_signals() -> &'static Arc<SignalBus> {
    static BUS: OnceLock<Arc<SignalBus>> = OnceLock::new();
    BUS.get_or_init(|| Arc::new(SignalBus::default()))
}
/// Subscribes to the application's production signal source.
#[must_use]
pub fn subscribe_signals() -> Receiver<Signal> {
    app_signals().subscribe()
}

/// Native source tasks retained by the application until shutdown.
pub struct SystemSignals {
    network: tauri::async_runtime::JoinHandle<()>,
    stopped: Arc<std::sync::atomic::AtomicBool>,
}
impl SystemSignals {
    /// Starts OS-backed network and power observation without network requests.
    #[must_use]
    pub fn start() -> Self {
        let stopped = Arc::new(std::sync::atomic::AtomicBool::new(false));
        #[cfg(windows)]
        start_windows_wake(Arc::clone(&stopped));
        let network = tauri::async_runtime::spawn(async {
            use futures_util::StreamExt as _;
            let Ok(mut watcher) = if_watch::tokio::IfWatcher::new() else {
                eprintln!("native network observation unavailable");
                return;
            };
            let mut addresses: std::collections::HashSet<_> = watcher.iter().copied().collect();
            while let Some(Ok(event)) = watcher.next().await {
                let changed = match event {
                    if_watch::IfEvent::Up(address) => addresses.insert(address),
                    if_watch::IfEvent::Down(address) => addresses.remove(&address),
                };
                if changed {
                    app_signals().record_now(SignalKind::Network);
                }
            }
        });
        Self { network, stopped }
    }
    /// Stops source tasks without waiting on an OS run loop during close.
    pub fn stop(&self) {
        self.stopped
            .store(true, std::sync::atomic::Ordering::Release);
        self.network.abort();
    }
}
impl Drop for SystemSignals {
    fn drop(&mut self) {
        self.stop();
    }
}

/// Observes real macOS system wake notifications on Tauri's existing main loop.
/// The caller retains the monitor on the main thread until `App::run` returns.
#[cfg(target_os = "macos")]
#[must_use]
pub fn attach_wake_monitor() -> Option<nsworkspace::Monitor> {
    let (monitor, receiver, stop_sender) = nsworkspace::Monitor::new()?;
    drop(stop_sender);
    monitor.subscribe(nsworkspace::NotificationListener::DidWake);
    std::thread::spawn(move || {
        for event in receiver {
            if matches!(event, nsworkspace::Event::DidWake) {
                app_signals().record_now(SignalKind::Wake);
            }
        }
    });
    Some(monitor)
}

#[cfg(windows)]
fn start_windows_wake(stopped: Arc<std::sync::atomic::AtomicBool>) {
    std::thread::spawn(move || {
        use futures_util::StreamExt as _;
        let Ok(connection) = wmi::WMIConnection::new() else {
            eprintln!("native wake observation unavailable");
            return;
        };
        let Ok(mut events) = connection
            .async_raw_notification::<std::collections::HashMap<String, wmi::Variant>>(
                "SELECT * FROM Win32_PowerManagementEvent WHERE EventType = 18",
            )
        else {
            eprintln!("native wake observation unavailable");
            return;
        };
        let Ok(runtime) = tokio::runtime::Builder::new_current_thread()
            .enable_time()
            .build()
        else {
            return;
        };
        runtime.block_on(async {
            while !stopped.load(std::sync::atomic::Ordering::Acquire) {
                match tokio::time::timeout(std::time::Duration::from_millis(100), events.next())
                    .await
                {
                    Ok(Some(Ok(_))) => app_signals().record_now(SignalKind::Wake),
                    Ok(Some(Err(_)) | None) => break,
                    Err(_) => {}
                }
            }
        });
    });
}

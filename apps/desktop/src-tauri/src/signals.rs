//! Ordered native lifecycle events for active native services.

use crate::backoff::Backoff;
use crate::profile::Lease;
use crossbeam_channel::{Receiver, Sender, TrySendError, bounded};
use futures_util::{FutureExt as _, Stream, StreamExt as _};
use if_watch::{IfEvent, IpNet};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::{Arc, Mutex, OnceLock, Weak};
use std::time::{Duration, Instant};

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
const QUEUE_CAPACITY: usize = 64;
const FIRST_WATCHER_PAUSE: Duration = Duration::from_secs(1);
const LONGEST_WATCHER_PAUSE: Duration = Duration::from_secs(60);
/// A watcher that lasted this long worked, also when no address changed.
const HEALTHY_WATCH: Duration = LONGEST_WATCHER_PAUSE;

struct Subscriber {
    sender: Sender<Signal>,
    lease: Option<Weak<Lease>>,
}
#[derive(Default)]
struct BusState {
    seq: u64,
    /// When each kind was last sent, and for which address change.
    last: [Option<(u64, Option<IfEvent>)>; 6],
    subscribers: Vec<Subscriber>,
    closed: bool,
}

/// Native event broadcaster independent from the sync implementation.
pub struct SignalBus {
    state: Mutex<BusState>,
    started: Instant,
    require_start: bool,
}
impl Default for SignalBus {
    fn default() -> Self {
        Self {
            state: Mutex::new(BusState::default()),
            started: Instant::now(),
            require_start: false,
        }
    }
}
impl SignalBus {
    fn add_subscriber(&self, lease: Option<Weak<Lease>>) -> Receiver<Signal> {
        let (sender, receiver) = bounded(QUEUE_CAPACITY);
        if let Ok(mut state) = self.state.lock()
            && !state.closed
        {
            state.subscribers.push(Subscriber { sender, lease });
        }
        receiver
    }
    /// Queues new events until the last owner drops the lease.
    /// The receiver can drain messages that were queued before that.
    ///
    /// A signal does not prove that the lease still owns the profile. The
    /// receiver calls [`Lease::ensure_active`] before it uses the profile.
    /// Sending touches memory only, and the bus never owns a lease.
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
        self.record(kind, self.millis());
    }

    fn millis(&self) -> u64 {
        u64::try_from(self.started.elapsed().as_millis()).unwrap_or(u64::MAX)
    }

    /// Seal the source and send the terminal suffix as one operation.
    pub(crate) fn finish_close(&self, updating: bool) {
        let Ok(mut state) = self.state.lock() else {
            return;
        };
        if state.closed {
            return;
        }
        state.closed = true;
        let millis = self.millis();
        state.send(SignalKind::BeforeClose, None, millis);
        if updating {
            state.send(SignalKind::BeforeUpdate, None, millis);
        }
    }

    /// Records a native event at a monotonic millisecond timestamp.
    /// Duplicate system notifications within 250 ms coalesce without hiding
    /// gaps.
    pub fn record(&self, kind: SignalKind, millis: u64) {
        self.record_change(kind, None, millis);
    }

    /// Records a change of the local network addresses, or an unknown change
    /// for `None`.
    ///
    /// Only the same change coalesces. A connection that is lost and comes back
    /// within the interval therefore sends both signals, and a receiver that
    /// already handled the first one still learns of the second.
    fn record_network(&self, change: Option<IfEvent>, millis: u64) {
        self.record_change(SignalKind::Network, change, millis);
    }

    fn record_change(&self, kind: SignalKind, change: Option<IfEvent>, millis: u64) {
        let Ok(mut state) = self.state.lock() else {
            return;
        };
        if state.closed
            || (self.require_start
                && kind != SignalKind::Start
                && state.last[SignalKind::Start.index()].is_none())
            || (kind != SignalKind::BeforeUpdate
                && state.last[SignalKind::BeforeClose.index()].is_some())
        {
            return;
        }
        state.send(kind, change, millis);
    }
}

impl BusState {
    fn send(&mut self, kind: SignalKind, change: Option<IfEvent>, millis: u64) {
        let Some(seq) = self.seq.checked_add(1) else {
            return;
        };
        self.seq = seq;
        let last = &mut self.last[kind.index()];
        if last.is_some_and(|(previous, previous_change)| {
            matches!(
                kind,
                SignalKind::Start | SignalKind::BeforeClose | SignalKind::BeforeUpdate
            ) || (change == previous_change && millis.saturating_sub(previous) < 250)
        }) {
            return;
        }
        *last = Some((millis, change));
        self.subscribers.retain(|subscriber| {
            // Every sender waits for this lock, so nothing here may touch the
            // file system. Upgrading could make this the last owner of a lease.
            if subscriber
                .lease
                .as_ref()
                .is_some_and(|lease| lease.strong_count() == 0)
            {
                return false;
            }
            // Ordinary traffic cannot consume the last wake slot. Both
            // terminal events fit even when a wake is already pending.
            let reserve = match kind {
                SignalKind::BeforeClose | SignalKind::BeforeUpdate => 0,
                SignalKind::Wake => 2,
                _ => 3,
            };
            if subscriber.sender.len() >= QUEUE_CAPACITY - reserve {
                return true;
            }
            !matches!(
                subscriber.sender.try_send(Signal { seq, kind }),
                Err(TrySendError::Disconnected(_))
            )
        });
    }
}

/// Application-owned native source shared by OS adapters and resource
/// consumers.
#[must_use]
pub fn app_signals() -> &'static Arc<SignalBus> {
    static BUS: OnceLock<Arc<SignalBus>> = OnceLock::new();
    BUS.get_or_init(|| {
        Arc::new(SignalBus {
            require_start: true,
            ..SignalBus::default()
        })
    })
}
/// Subscribes to the application's production signal source.
#[must_use]
pub fn subscribe_signals() -> Receiver<Signal> {
    app_signals().subscribe()
}

/// Follows one watcher until it fails or ends. Returns whether it worked, which
/// only a real change or a long enough watch proves. A start alone does not.
///
/// The addresses that a watcher starts with are not a change, unless they
/// differ from the ones that an earlier watcher left in `known`.
async fn observe_network<W>(
    mut watcher: W,
    inventory: impl FnOnce(&W) -> HashSet<IpNet>,
    known: &mut Option<HashSet<IpNet>>,
    mut on_change: impl FnMut(Option<IfEvent>),
) -> bool
where
    W: Stream<Item = std::io::Result<IfEvent>> + Unpin,
{
    let started = tokio::time::Instant::now();
    // Windows populates iter() and queues existing addresses on the first
    // poll. If it returns Pending, keep the first future change observable.
    if matches!(watcher.next().now_or_never(), Some(None | Some(Err(_)))) {
        return false;
    }
    let present = inventory(&watcher);
    let was_missed = known.as_ref().is_some_and(|before| *before != present);
    let addresses = known.insert(present);
    if was_missed {
        on_change(None);
    }
    let mut has_changed = false;
    while let Some(Ok(event)) = watcher.next().await {
        let changed = match event {
            IfEvent::Up(address) => addresses.insert(address),
            IfEvent::Down(address) => addresses.remove(&address),
        };
        if changed {
            has_changed = true;
            on_change(Some(event));
        }
    }
    has_changed || started.elapsed() >= HEALTHY_WATCH
}

/// Follows the network for as long as the returned future is polled. After a
/// failure or an unexpected end it starts a new watcher, following a pause that
/// grows until a watcher works again.
async fn observe_with_recovery<W>(
    mut start: impl FnMut() -> std::io::Result<W>,
    mut inventory: impl FnMut(&W) -> HashSet<IpNet>,
    mut on_change: impl FnMut(Option<IfEvent>),
    mut pause: Backoff,
) where
    W: Stream<Item = std::io::Result<IfEvent>> + Unpin,
{
    let mut known = None;
    loop {
        if let Ok(watcher) = start()
            && observe_network(watcher, &mut inventory, &mut known, &mut on_change).await
        {
            pause.reset();
        }
        eprintln!("native network observation interrupted");
        tokio::time::sleep(pause.next_delay()).await;
    }
}

/// Native source tasks retained by the application until shutdown.
pub struct SystemSignals {
    network: tauri::async_runtime::JoinHandle<()>,
    stopped: Arc<std::sync::atomic::AtomicBool>,
}
impl SystemSignals {
    /// Watches local interface addresses and starts the Windows wake observer.
    /// On macOS, attach wake observation with [`attach_wake_monitor`].
    #[must_use]
    pub fn start() -> Self {
        let stopped = Arc::new(std::sync::atomic::AtomicBool::new(false));
        #[cfg(windows)]
        start_windows_wake(Arc::clone(&stopped));
        let network = tauri::async_runtime::spawn(observe_with_recovery(
            if_watch::tokio::IfWatcher::new,
            |watcher| watcher.iter().copied().collect(),
            |change| app_signals().record_network(change, app_signals().millis()),
            Backoff::new(FIRST_WATCHER_PAUSE, LONGEST_WATCHER_PAUSE),
        ));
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    #[tokio::test]
    async fn an_initially_empty_watcher_reports_the_first_later_address() {
        let first = futures_util::stream::once(async {
            tokio::task::yield_now().await;
            Ok(IfEvent::Up("192.0.2.1/24".parse().expect("address")))
        });
        let mut changes = 0;
        observe_network(
            Box::pin(first),
            |_| HashSet::new(),
            &mut None,
            |_| changes += 1,
        )
        .await;
        assert_eq!(changes, 1);
    }

    #[tokio::test]
    async fn first_poll_inventory_is_silent_until_an_address_actually_changes() {
        let first: IpNet = "192.0.2.1/24".parse().expect("first address");
        let second: IpNet = "192.0.2.2/24".parse().expect("second address");
        let polls = Cell::new(0);
        let watcher = futures_util::stream::iter([
            Ok(IfEvent::Up(first)),
            Ok(IfEvent::Up(second)),
            Ok(IfEvent::Down(second)),
            Ok(IfEvent::Down(second)),
            Ok(IfEvent::Up(second)),
        ])
        .inspect(|_| polls.set(polls.get() + 1));
        let mut changes = Vec::new();
        observe_network(
            watcher,
            |_| {
                // Windows fills the full address set on the first poll and
                // queues each Up.
                if polls.get() == 0 {
                    HashSet::new()
                } else {
                    HashSet::from([first, second])
                }
            },
            &mut None,
            |_| changes.push(polls.get()),
        )
        .await;
        assert_eq!(changes, [3, 5]);
    }

    fn address(text: &str) -> IpNet {
        text.parse().expect("address")
    }

    #[test]
    fn a_reconnect_right_after_a_lost_connection_reaches_a_drained_subscriber() {
        let bus = SignalBus::default();
        let receiver = bus.subscribe();
        let home = address("192.0.2.1/24");
        bus.record_network(Some(IfEvent::Down(home)), 100);
        assert_eq!(receiver.try_iter().count(), 1);

        bus.record_network(Some(IfEvent::Up(home)), 200);
        assert_eq!(receiver.try_iter().count(), 1, "the reconnect was lost");

        bus.record_network(Some(IfEvent::Up(home)), 300);
        assert_eq!(receiver.try_iter().count(), 0, "identical notification");
        bus.record(SignalKind::BeforeClose, 310);
        bus.record_network(Some(IfEvent::Down(home)), 320);
        bus.record(SignalKind::BeforeUpdate, 330);
        assert_eq!(
            receiver
                .try_iter()
                .map(|signal| signal.kind)
                .collect::<Vec<_>>(),
            [SignalKind::BeforeClose, SignalKind::BeforeUpdate]
        );
    }

    type TestWatcher = futures_util::stream::BoxStream<'static, std::io::Result<IfEvent>>;

    /// Reports `events` and then stays open without any further change.
    fn open_watcher(events: Vec<IfEvent>) -> TestWatcher {
        futures_util::stream::iter(events.into_iter().map(Ok))
            .chain(futures_util::stream::pending())
            .boxed()
    }

    fn ending_watcher(events: Vec<std::io::Result<IfEvent>>) -> TestWatcher {
        futures_util::stream::iter(events).boxed()
    }

    /// Starts `watchers` in turn, each with the first address in place, and
    /// returns the first reported change.
    async fn first_change(
        watchers: Vec<std::io::Result<TestWatcher>>,
        inventories: Vec<IpNet>,
    ) -> Option<Option<IfEvent>> {
        let (report, mut changes) = tokio::sync::mpsc::unbounded_channel();
        let mut watchers = watchers.into_iter();
        let mut inventories = inventories.into_iter();
        let observation = observe_with_recovery(
            || watchers.next().expect("no further watcher is needed"),
            |_| inventories.next().into_iter().collect(),
            |change| {
                let _ = report.send(change);
            },
            Backoff::new(Duration::from_millis(1), Duration::from_millis(1)),
        );
        let first = async {
            tokio::select! {
                () = observation => None,
                change = changes.recv() => change,
            }
        };
        tokio::time::timeout(Duration::from_secs(5), first)
            .await
            .expect("no change was reported")
    }

    #[tokio::test]
    async fn network_observation_recovers_from_every_watcher_failure() {
        let failure = || std::io::Error::other("PRIVATE_WATCHER_FAILURE");
        let (first, second) = (address("192.0.2.1/24"), address("192.0.2.2/24"));
        let failures: [(&str, std::io::Result<TestWatcher>); 4] = [
            ("startup", Err(failure())),
            (
                "error on the first poll",
                Ok(ending_watcher(vec![Err(failure())])),
            ),
            (
                "failed resync",
                Ok(ending_watcher(vec![Ok(IfEvent::Up(first)), Err(failure())])),
            ),
            (
                "end of the stream",
                Ok(ending_watcher(vec![Ok(IfEvent::Up(first))])),
            ),
        ];
        for (name, failed) in failures {
            // The fresh watcher repeats its inventory before the real change.
            let fresh = open_watcher(vec![
                IfEvent::Up(first),
                IfEvent::Up(first),
                IfEvent::Up(second),
            ]);
            assert_eq!(
                first_change(vec![failed, Ok(fresh)], vec![first, first]).await,
                Some(Some(IfEvent::Up(second))),
                "{name}"
            );
        }
    }

    #[tokio::test]
    async fn a_network_change_during_the_interruption_is_reported() {
        let (first, second) = (address("192.0.2.1/24"), address("192.0.2.2/24"));
        let change = first_change(
            vec![
                Ok(ending_watcher(vec![Ok(IfEvent::Up(first))])),
                Ok(open_watcher(vec![IfEvent::Up(second)])),
            ],
            vec![first, second],
        )
        .await;
        assert_eq!(change, Some(None));
    }

    #[tokio::test(start_paused = true)]
    async fn only_a_watcher_that_worked_shortens_the_next_pause() {
        let failure = || Err(std::io::Error::other("lost"));
        let home = address("192.0.2.1/24");
        // The first event is the inventory, which proves nothing yet.
        let short = || ending_watcher(vec![Ok(IfEvent::Up(home)), failure()]);
        let changing = ending_watcher(vec![
            Ok(IfEvent::Up(home)),
            Ok(IfEvent::Down(home)),
            failure(),
        ]);
        let lasting = futures_util::stream::once(async {
            tokio::time::sleep(LONGEST_WATCHER_PAUSE).await;
            Err(std::io::Error::other("lost"))
        })
        .boxed();
        let mut watchers = [
            short(),
            short(),
            short(),
            changing,
            short(),
            lasting,
            short(),
        ]
        .into_iter();
        let mut starts = Vec::new();
        let observation = observe_with_recovery(
            || {
                starts.push(tokio::time::Instant::now());
                Ok(watchers.next().unwrap_or_else(|| open_watcher(vec![])))
            },
            |_| HashSet::from([home]),
            |_| {},
            Backoff::new(FIRST_WATCHER_PAUSE, LONGEST_WATCHER_PAUSE),
        );
        let long_enough = Duration::from_secs(3600);
        assert!(
            tokio::time::timeout(long_enough, observation)
                .await
                .is_err()
        );
        let between_starts: Vec<_> = starts
            .windows(2)
            .map(|pair| (pair[1] - pair[0]).as_secs())
            .collect();
        assert_eq!(between_starts, [1, 2, 4, 1, 2, 61, 2]);
    }

    #[test]
    fn a_watcher_failure_is_reported_without_its_details() {
        let output = std::process::Command::new(std::env::current_exe().expect("test executable"))
            .args([
                "--exact",
                "signals::tests::network_observation_recovers_from_every_watcher_failure",
                "--nocapture",
            ])
            .output()
            .expect("second process");
        assert!(output.status.success());
        let shown = [output.stdout, output.stderr].concat();
        let shown = String::from_utf8_lossy(&shown);
        assert!(shown.contains("native network observation interrupted"));
        assert!(!shown.contains("PRIVATE_WATCHER_FAILURE"));
    }

    #[tokio::test]
    async fn stopping_during_a_pause_never_restarts_the_watcher() {
        let (started, mut starts) = tokio::sync::mpsc::unbounded_channel();
        let pause = Duration::from_secs(60);
        let mut signals = SystemSignals {
            network: tauri::async_runtime::spawn(observe_with_recovery::<TestWatcher>(
                move || {
                    let _ = started.send(());
                    Err(std::io::Error::other("unavailable"))
                },
                |_| HashSet::new(),
                |_| {},
                Backoff::new(pause, pause),
            )),
            stopped: Arc::default(),
        };
        starts.recv().await.expect("first start");
        assert!(
            tokio::time::timeout(Duration::from_millis(50), &mut signals.network)
                .await
                .is_err(),
            "observation gave up"
        );
        signals.stop();
        assert!((&mut signals.network).await.is_err(), "observation goes on");
        // The ended task dropped its sender, so no later start is possible.
        assert_eq!(starts.recv().await, None);
    }
}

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

//! Native lifecycle delivery and close behavior.

use avandar_desktop::signals::{SignalBus, SignalKind};
use std::sync::Arc;

use super::fixture;

#[test]
fn a_wake_reaches_the_active_lease_once() {
    let (_temp, lease) = fixture();
    let lease = Arc::new(lease);
    let bus = SignalBus::default();
    let receiver = bus.subscribe_for_lease(&lease);
    bus.record(SignalKind::Wake, 100);
    bus.record(SignalKind::Wake, 101);
    assert_eq!(receiver.try_iter().count(), 1);
    drop(lease);
    bus.record(SignalKind::Wake, 1000);
    assert_eq!(receiver.try_iter().count(), 0);
}
#[test]
fn coalesced_signals_retain_sequence_gaps_and_order() {
    let bus = SignalBus::default();
    let receiver = bus.subscribe();
    for (kind, millis) in [
        (SignalKind::Start, 0),
        (SignalKind::Foreground, 10),
        (SignalKind::Foreground, 11),
        (SignalKind::Wake, 20),
        (SignalKind::Wake, 21),
        (SignalKind::Network, 30),
        (SignalKind::Network, 31),
        (SignalKind::BeforeClose, 40),
        (SignalKind::BeforeUpdate, 50),
    ] {
        bus.record(kind, millis);
    }
    let observed: Vec<_> = receiver.try_iter().collect();
    assert_eq!(
        observed.iter().map(|event| event.kind).collect::<Vec<_>>(),
        [
            SignalKind::Start,
            SignalKind::Foreground,
            SignalKind::Wake,
            SignalKind::Network,
            SignalKind::BeforeClose,
            SignalKind::BeforeUpdate
        ]
    );
    assert_eq!(
        observed.iter().map(|event| event.seq).collect::<Vec<_>>(),
        [1, 2, 4, 6, 8, 9]
    );
}

#[test]
fn normal_close_drains_tasks_before_releasing_active_parts() {
    use avandar_desktop::host::{
        CloseReason, ManagedHost, Part, PartState, PartTransition, TrustedOriginPolicy,
    };
    use avandar_desktop::profile::Lease;
    use avandar_desktop::window::startup::LaunchedPart;
    use avandar_desktop::window::{ManagedWindowState, PartLauncher, build_host_state};
    use std::sync::Mutex;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::Duration;

    struct OwnedLauncher(Mutex<Option<Arc<Lease>>>);
    impl PartLauncher for OwnedLauncher {
        fn launch(&self, _: Part) -> PartTransition {
            PartTransition::from_state(PartState::Ready)
        }
        fn launch_owned(&self, part: Part) -> LaunchedPart {
            if part == Part::Database {
                LaunchedPart::with_resource(
                    self.launch(part),
                    self.0
                        .lock()
                        .expect("resource")
                        .take()
                        .expect("owned lease"),
                )
            } else {
                LaunchedPart::new(self.launch(part))
            }
        }
    }
    let (_temp, lease) = fixture();
    let lease = Arc::new(lease);
    let weak = Arc::downgrade(&lease);
    let bus = SignalBus::default();
    let receiver = bus.subscribe_for_lease(&lease);
    let window = ManagedWindowState::new(None);
    let drained = Arc::new(AtomicBool::new(false));
    let observed = Arc::clone(&drained);
    let active = weak.clone();
    window.add_close_task(move |_| {
        assert!(
            active.upgrade().is_some(),
            "lease remains live while draining"
        );
        assert_eq!(
            receiver
                .recv_timeout(Duration::from_millis(50))
                .expect("terminal signal")
                .kind,
            SignalKind::BeforeClose
        );
        observed.store(true, Ordering::Release);
        true
    });
    let (ready_tx, ready_rx) = std::sync::mpsc::channel();
    let host = ManagedHost::with_event_sink(
        build_host_state(
            Arc::new(OwnedLauncher(Mutex::new(Some(lease)))),
            TrustedOriginPolicy::for_runtime(None, false, false),
        ),
        move |event| {
            if let avandar_desktop::host::HostEventPayload::Parts(parts) = &event.payload {
                if parts.parts().database == PartState::Ready {
                    let _ = ready_tx.send(());
                }
            }
            Ok(())
        },
    );
    ready_rx
        .recv_timeout(Duration::from_secs(2))
        .expect("resource startup");
    window.finish_native_close(&host, &bus, CloseReason::Quit);
    assert!(
        drained.load(Ordering::Acquire),
        "native close must deliver and drain before releasing parts"
    );
    assert!(
        weak.upgrade().is_none(),
        "active resource closes after draining"
    );
}

#[test]
fn a_blocked_close_task_does_not_exceed_the_shutdown_budget() {
    use avandar_desktop::host::{CloseReason, ManagedHost, TrustedOriginPolicy};
    use avandar_desktop::window::{DefaultPartLauncher, ManagedWindowState, build_host_state};
    use std::time::{Duration, Instant};
    let window = ManagedWindowState::new(None);
    window.add_close_task(|cancelled| {
        while !cancelled.load(std::sync::atomic::Ordering::Acquire) {
            std::thread::sleep(Duration::from_millis(5));
        }
        false
    });
    let host = ManagedHost::new(build_host_state(
        Arc::new(DefaultPartLauncher),
        TrustedOriginPolicy::for_runtime(None, false, false),
    ));
    let started = Instant::now();
    window.finish_native_close(&host, &SignalBus::default(), CloseReason::Quit);
    assert!(started.elapsed() < Duration::from_secs(3));
}

#[test]
fn a_full_signal_queue_preserves_both_shutdown_notifications() {
    let bus = SignalBus::default();
    let receiver = bus.subscribe();
    for index in 0..100 {
        bus.record(SignalKind::Wake, index * 250);
    }
    bus.record(SignalKind::BeforeClose, 26000);
    bus.record(SignalKind::BeforeUpdate, 26001);
    let observed: Vec<_> = receiver.try_iter().collect();
    assert_eq!(observed[observed.len() - 2].kind, SignalKind::BeforeClose);
    assert_eq!(
        observed.last().expect("terminal event").kind,
        SignalKind::BeforeUpdate
    );
    assert_eq!(observed.last().expect("sequence").seq, 102);
}

#[test]
fn ordinary_backlog_retains_a_wake_for_the_active_lease_and_both_terminal_events() {
    let (_temp, lease) = fixture();
    let lease = Arc::new(lease);
    let bus = SignalBus::default();
    let receiver = bus.subscribe_for_lease(&lease);
    for index in 0..50 {
        bus.record(SignalKind::Foreground, index * 250);
        bus.record(SignalKind::Network, index * 250);
    }
    bus.record(SignalKind::Wake, 13000);
    receiver.try_recv().expect("consumer resumes");
    bus.record(SignalKind::Wake, 13001);
    bus.record(SignalKind::BeforeClose, 13002);
    bus.record(SignalKind::BeforeUpdate, 13003);
    let events: Vec<_> = receiver.try_iter().map(|s| (s.kind, s.seq)).collect();
    assert_eq!(
        events
            .iter()
            .filter(|(kind, _)| *kind == SignalKind::Wake)
            .count(),
        1
    );
    assert!(events.ends_with(&[
        (SignalKind::Wake, 101),
        (SignalKind::BeforeClose, 103),
        (SignalKind::BeforeUpdate, 104)
    ]));
}

#[test]
fn native_callbacks_during_and_after_drain_cannot_follow_the_terminal_pair() {
    use avandar_desktop::host::{CloseReason, HostState, ManagedHost};
    use avandar_desktop::window::ManagedWindowState;
    let host = ManagedHost::new(HostState::default());
    let bus = Arc::new(SignalBus::default());
    let receiver = bus.subscribe();
    let window = ManagedWindowState::new(None);
    let callback = Arc::clone(&bus);
    let (sent, confirmation) = std::sync::mpsc::channel();
    window.add_close_task(move |_| {
        callback.record_now(SignalKind::Network);
        callback.record_now(SignalKind::Wake);
        sent.send(()).expect("cleanup callback");
        true
    });
    window.finish_native_close(&host, &bus, CloseReason::Update);
    confirmation.try_recv().expect("callback ran during drain");
    bus.record_now(SignalKind::Foreground);
    window.finish_native_close(&host, &bus, CloseReason::Quit);
    assert_eq!(
        receiver
            .try_iter()
            .map(|s| (s.kind, s.seq))
            .collect::<Vec<_>>(),
        [(SignalKind::BeforeClose, 1), (SignalKind::BeforeUpdate, 2)]
    );
}

#[test]
fn start_is_the_first_application_event_even_when_a_callback_arrives_early() {
    use avandar_desktop::signals::{app_signals, subscribe_signals};
    let receiver = subscribe_signals();
    app_signals().record_now(SignalKind::Foreground);
    app_signals().record_now(SignalKind::Start);
    app_signals().record_now(SignalKind::Foreground);
    assert_eq!(
        receiver
            .try_iter()
            .map(|s| (s.kind, s.seq))
            .collect::<Vec<_>>(),
        [(SignalKind::Start, 1), (SignalKind::Foreground, 2)]
    );
}

#[test]
fn one_failed_cleanup_does_not_skip_other_active_services() {
    use avandar_desktop::host::{CloseReason, ManagedHost, TrustedOriginPolicy};
    use avandar_desktop::window::{DefaultPartLauncher, ManagedWindowState, build_host_state};
    use std::sync::atomic::{AtomicBool, Ordering};
    let window = ManagedWindowState::new(None);
    let attempted = Arc::new(AtomicBool::new(false));
    let observed = Arc::clone(&attempted);
    window.add_close_task(|_| false);
    window.add_close_task(move |_| {
        observed.store(true, Ordering::Release);
        true
    });
    let host = ManagedHost::new(build_host_state(
        Arc::new(DefaultPartLauncher),
        TrustedOriginPolicy::for_runtime(None, false, false),
    ));
    window.finish_native_close(&host, &SignalBus::default(), CloseReason::Quit);
    assert!(attempted.load(Ordering::Acquire));
}

//! Native command settlement and background execution failure behavior.

use super::*;
use crate::host::{HostEventPayload, Part, PartState, PartTransition};
use crate::window::startup::LaunchedPart;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::time::Duration;

fn caller() -> CallerContext {
    CallerContext {
        window_label: "main".into(),
        webview_label: "main".into(),
        origin_url: if cfg!(windows) {
            "https://tauri.localhost/"
        } else {
            "tauri://localhost/"
        }
        .into(),
        is_main_frame: true,
    }
}

fn failed_host() -> HostState {
    let mut state = HostState::default();
    state
        .set_part_failed(
            Part::Database,
            HostError::simple(HostErrorCode::InternalError, true),
        )
        .expect("initial failure");
    state.drain_events();
    state
}

#[tokio::test]
async fn failed_spawn_emits_a_redacted_terminal_event_to_the_attached_sink() {
    let events = Arc::new(Mutex::new(Vec::new()));
    let recorded = Arc::clone(&events);
    let mut state = failed_host();
    state.set_background_launcher(|_, _| panic!("failed spawn cannot run work"));
    let host = ManagedHost::from_state_with_spawner(
        state,
        Some(Arc::new(move |event| {
            recorded.lock().expect("events").push(event.clone());
            Ok(())
        })),
        |_| Err(io::Error::other("PRIVATE_SPAWN_FAILURE")),
    );
    host.retry(
        &caller(),
        &tauri::ipc::InvokeBody::Json(serde_json::json!({"part":"database"})),
    )
    .await
    .expect("accepted retry settles");
    let events = events.lock().expect("events").clone();
    let states: Vec<_> = events
        .iter()
        .filter_map(|event| match &event.payload {
            HostEventPayload::Parts(parts) => Some(parts.parts().database),
            _ => None,
        })
        .collect();
    assert_eq!(states, vec![PartState::Starting, PartState::Failed]);
    assert!(events.windows(2).all(|pair| pair[0].seq < pair[1].seq));
    let snapshot = host
        .with_state(|state| Ok(state.snapshot()))
        .expect("snapshot");
    assert_eq!(snapshot.part_errors[&Part::Database], HostError::internal());
    let diagnostics = host
        .with_state(|state| Ok(state.diagnostics()))
        .expect("diagnostics");
    assert!(
        diagnostics
            .iter()
            .any(|entry| entry.event == "part_launch_spawn_failed"
                && entry.code == Some(HostErrorCode::InternalError))
    );
    assert!(
        !serde_json::to_string(&events[..])
            .expect("event json")
            .contains("PRIVATE_SPAWN_FAILURE")
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn retry_ack_follows_settlement_even_when_the_final_event_is_lost() {
    let (release_tx, release_rx) = std::sync::mpsc::channel();
    let release = Arc::new(Mutex::new(release_rx));
    let (started_tx, started_rx) = std::sync::mpsc::channel();
    let final_event = Arc::new(AtomicBool::new(false));
    let recorded_final = Arc::clone(&final_event);
    let mut state = failed_host();
    state.set_background_launcher(move |_, _| {
        started_tx.send(()).expect("started");
        release
            .lock()
            .expect("gate")
            .recv_timeout(Duration::from_secs(10))
            .expect("release");
        LaunchedPart::new(PartTransition::from_state(PartState::Ready))
    });
    let host = Arc::new(ManagedHost::with_event_sink(state, move |event| {
        if let HostEventPayload::Parts(parts) = &event.payload {
            if parts.parts().database == PartState::Ready {
                recorded_final.store(true, Ordering::SeqCst);
                return Err(HostError::internal());
            }
        }
        Ok(())
    }));
    let retry_host = Arc::clone(&host);
    let mut retry = tokio::spawn(async move {
        retry_host
            .retry(
                &caller(),
                &tauri::ipc::InvokeBody::Json(serde_json::json!({"part":"database"})),
            )
            .await
    });
    started_rx
        .recv_timeout(Duration::from_secs(2))
        .expect("background work starts");
    let acked_early = tokio::time::timeout(Duration::from_millis(100), &mut retry)
        .await
        .is_ok();
    assert_eq!(
        host.with_state(|state| Ok(state.snapshot().parts.database))
            .expect("responsive snapshot"),
        PartState::Starting
    );
    host.with_state(|state| state.set_part_state(Part::Query, PartState::Ready))
        .expect("independent part");
    release_tx.send(()).expect("release work");
    if !acked_early {
        retry
            .await
            .expect("retry task")
            .expect("retry acknowledgement");
    }
    assert!(
        !acked_early,
        "retry ACK must wait for its background settlement"
    );
    assert!(
        final_event.load(Ordering::SeqCst),
        "terminal emission precedes ACK"
    );
    assert_eq!(
        host.with_state(|state| Ok(state.snapshot().parts.database))
            .expect("recovery snapshot"),
        PartState::Ready
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn accepted_quit_does_not_wait_for_an_awaited_retry() {
    let (release_tx, release_rx) = std::sync::mpsc::channel();
    let release = Arc::new(Mutex::new(release_rx));
    let (started_tx, started_rx) = std::sync::mpsc::channel();
    let mut state = failed_host();
    state.set_background_launcher(move |_, _| {
        started_tx.send(()).expect("started");
        release
            .lock()
            .expect("gate")
            .recv_timeout(Duration::from_secs(10))
            .expect("release");
        LaunchedPart::new(PartTransition::from_state(PartState::Ready))
    });
    let host = Arc::new(ManagedHost::new(state));
    let retry_host = Arc::clone(&host);
    let retry = tokio::spawn(async move {
        retry_host
            .retry(
                &caller(),
                &tauri::ipc::InvokeBody::Json(serde_json::json!({"part":"database"})),
            )
            .await
    });
    started_rx
        .recv_timeout(Duration::from_secs(2))
        .expect("retry is waiting");
    let start = std::time::Instant::now();
    host.with_state(|state| state.enqueue_close_request(1, crate::host::CloseReason::Quit))
        .expect("request quit");
    host.with_state(|state| {
        state.dispatch_raw(&caller(), "host_close_reply", r#"{"id":1,"allow":true}"#)
    })
    .expect("accept quit");
    crate::window::ManagedWindowState::new(None).finish_native_close(
        &host,
        &crate::signals::SignalBus::default(),
        crate::host::CloseReason::Quit,
    );
    assert!(start.elapsed() < Duration::from_secs(2));
    assert_eq!(
        host.with_state(|state| Ok(state.snapshot().parts.database))
            .expect("closed snapshot"),
        PartState::Inactive
    );
    release_tx.send(()).expect("release late attempt");
    retry.await.expect("retry task").expect("late settlement");
    assert_eq!(
        host.with_state(|state| Ok(state.snapshot().parts.database))
            .expect("settled snapshot"),
        PartState::Inactive
    );
}

#[test]
fn a_late_attempt_cannot_install_its_resource_while_current_services_drain() {
    use crate::host::CloseReason;
    use crate::signals::SignalBus;
    use crate::window::ManagedWindowState;

    let (started, waiting) = mpsc::channel();
    let (release, resume) = mpsc::channel();
    let resume = Mutex::new(resume);
    let mut state = failed_host();
    state.set_background_launcher(move |_, _| {
        let resource = Arc::new(());
        started.send(Arc::downgrade(&resource)).expect("attempt");
        resume
            .lock()
            .expect("gate")
            .recv_timeout(Duration::from_secs(5))
            .expect("resume attempt");
        LaunchedPart::with_resource(PartTransition::from_state(PartState::Ready), resource)
    });
    let host = Arc::new(ManagedHost::new(state));
    let (_, mut attempts) = host
        .with_state_and_completions(|state| {
            state.dispatch_raw(&caller(), "host_retry", r#"{"part":"database"}"#)
        })
        .expect("retry accepted");
    let resource = waiting
        .recv_timeout(Duration::from_secs(2))
        .expect("attempt started");
    let window = ManagedWindowState::new(None);
    let (report, observed) = mpsc::channel();
    let draining = Arc::clone(&host);
    window.add_close_task(move |_| {
        release.send(()).expect("release late launch");
        attempts
            .pop()
            .expect("attempt")
            .blocking_recv()
            .expect("attempt settled");
        let snapshot = draining
            .with_state(|state| Ok(state.snapshot()))
            .expect("snapshot");
        report
            .send((resource.upgrade().is_some(), snapshot.parts.database))
            .expect("observed");
        true
    });
    window.finish_native_close(&host, &SignalBus::default(), CloseReason::Quit);
    let (retained, status) = observed.try_recv().expect("cleanup ran");
    assert!(!retained, "late resource was retained during cleanup");
    assert_ne!(status, PartState::Ready);
}

#[test]
fn a_new_retry_during_drain_is_rejected_before_any_work_starts() {
    let launched = Arc::new(AtomicBool::new(false));
    let started = Arc::clone(&launched);
    let mut state = failed_host();
    state.set_background_launcher(move |_, _| {
        started.store(true, Ordering::Release);
        LaunchedPart::new(PartTransition::from_state(PartState::Ready))
    });
    let host = Arc::new(ManagedHost::new(state));
    let draining = Arc::clone(&host);
    let window = crate::window::ManagedWindowState::new(None);
    let (report, observed) = std::sync::mpsc::channel();
    window.add_close_task(move |_| {
        let result = draining.with_state(|state| {
            state.dispatch_raw(&caller(), "host_retry", r#"{"part":"database"}"#)
        });
        report.send(result.err().map(|e| e.code)).expect("observed");
        true
    });
    window.finish_native_close(
        &host,
        &crate::signals::SignalBus::default(),
        crate::host::CloseReason::Quit,
    );
    assert_eq!(
        observed.try_recv().expect("cleanup ran"),
        Some(HostErrorCode::PartNotRetryable)
    );
    assert!(!launched.load(Ordering::Acquire));
}

#[test]
fn a_queued_worker_cannot_start_after_close_wins_admission() {
    let launched = Arc::new(AtomicBool::new(false));
    let started = Arc::clone(&launched);
    let mut state = failed_host();
    state.set_background_launcher(move |_, _| {
        started.store(true, Ordering::Release);
        LaunchedPart::new(PartTransition::from_state(PartState::Ready))
    });
    state
        .dispatch_raw(&caller(), "host_retry", r#"{"part":"database"}"#)
        .expect("retry");
    let work = state.take_launches();
    let host = ManagedHost::new(state);
    crate::window::ManagedWindowState::new(None).finish_native_close(
        &host,
        &crate::signals::SignalBus::default(),
        crate::host::CloseReason::Quit,
    );
    let mut pending = host.spawn_launches(work);
    let _ = pending.pop().expect("one pending worker").blocking_recv();
    assert!(!launched.load(Ordering::Acquire));
}

#[derive(Debug, Eq, PartialEq)]
enum Step {
    OldReleased,
    NewLaunched,
    OtherLaunched,
}

/// Guard whose release waits until the test resumes it or ends.
struct BlockedGuard {
    entered: mpsc::Sender<()>,
    resume: mpsc::Receiver<()>,
    steps: mpsc::Sender<Step>,
}

impl Drop for BlockedGuard {
    fn drop(&mut self) {
        let _ = self.entered.send(());
        let _ = self.resume.recv_timeout(Duration::from_secs(5));
        let _ = self.steps.send(Step::OldReleased);
    }
}

fn retryable() -> HostError {
    HostError::simple(HostErrorCode::InternalError, true)
}

/// Settles one admitted database attempt that carries `guard`.
fn settle_with_guard<T: Send + 'static>(
    state: &mut HostState,
    transition: PartTransition,
    guard: T,
) -> Result<(), HostError> {
    state.begin_part_launch(Part::Database, false)?;
    let attempt = state.take_launches().pop().expect("one queued attempt");
    state.finish_launch(
        Part::Database,
        attempt.generation,
        LaunchedPart::with_resource(transition, guard),
    )
}

fn fail_ready_part<T: Send + 'static>(state: &mut HostState, guard: T) -> Result<(), HostError> {
    settle_with_guard(state, PartTransition::from_state(PartState::Ready), guard)?;
    state
        .set_part_failed(Part::Database, retryable())
        .map(|_| ())
}

fn reporting_host(steps: mpsc::Sender<Step>) -> HostState {
    let mut state = HostState::default();
    state.set_background_launcher(move |part, _| {
        let _ = steps.send(if part == Part::Database {
            Step::NewLaunched
        } else {
            Step::OtherLaunched
        });
        LaunchedPart::new(PartTransition::from_state(PartState::Ready))
    });
    state
}

/// Host whose previous database guard is stuck in its release.
struct BlockedRelease {
    host: Arc<ManagedHost>,
    resume: mpsc::Sender<()>,
    steps: mpsc::Receiver<Step>,
    returned: mpsc::Receiver<()>,
}

impl BlockedRelease {
    fn start(retire: fn(&mut HostState, BlockedGuard) -> Result<(), HostError>) -> Self {
        let (steps_tx, steps) = mpsc::channel();
        let (entered, releasing) = mpsc::channel();
        let (resume, resumed) = mpsc::channel();
        let (returned_tx, returned) = mpsc::channel();
        let host = Arc::new(ManagedHost::new(reporting_host(steps_tx.clone())));
        let guard = BlockedGuard {
            entered,
            resume: resumed,
            steps: steps_tx,
        };
        let retiring = Arc::clone(&host);
        std::thread::spawn(move || {
            retiring
                .with_state(|state| retire(state, guard))
                .expect("guard retired");
            let _ = returned_tx.send(());
        });
        releasing
            .recv_timeout(Duration::from_secs(2))
            .expect("release starts");
        Self {
            host,
            resume,
            steps,
            returned,
        }
    }

    fn host_snapshot_within(&self, limit: Duration) -> bool {
        let (answered, answer) = mpsc::channel();
        let host = Arc::clone(&self.host);
        std::thread::spawn(move || {
            let _ = answered.send(host.with_state(|state| Ok(state.snapshot())));
        });
        answer
            .recv_timeout(limit)
            .is_ok_and(|snapshot| snapshot.is_ok())
    }

    fn retry(&self) -> std::thread::JoinHandle<()> {
        let host = Arc::clone(&self.host);
        std::thread::spawn(move || {
            host.with_state(|state| {
                state.dispatch_raw(&caller(), "host_retry", r#"{"part":"database"}"#)
            })
            .expect("retry accepted");
        })
    }
}

fn replace_part_with_blocked_guard() -> BlockedRelease {
    BlockedRelease::start(fail_ready_part)
}

struct RetriedRelease(Vec<Step>);

impl RetriedRelease {
    fn order(&self) -> &[Step] {
        &self.0
    }
}

fn retry_while_releasing() -> RetriedRelease {
    let blocked = replace_part_with_blocked_guard();
    let retry = blocked.retry();
    // A launch that does not wait for the guard reports here.
    let mut order: Vec<_> = blocked
        .steps
        .recv_timeout(Duration::from_millis(250))
        .into_iter()
        .collect();
    blocked.resume.send(()).expect("resume release");
    while order.len() < 2 {
        order.push(
            blocked
                .steps
                .recv_timeout(Duration::from_secs(2))
                .expect("release and launch"),
        );
    }
    retry.join().expect("retry caller");
    RetriedRelease(order)
}

#[test]
fn a_slow_guard_release_leaves_snapshots_responsive() {
    let blocked = replace_part_with_blocked_guard();
    assert!(blocked.host_snapshot_within(Duration::from_millis(250)));
}

#[test]
fn a_retry_waits_until_the_old_guard_is_released() {
    assert_eq!(
        retry_while_releasing().order(),
        [Step::OldReleased, Step::NewLaunched]
    );
}

#[test]
fn every_way_to_retire_a_guard_leaves_the_host_and_its_caller_responsive() {
    type Retire = fn(&mut HostState, BlockedGuard) -> Result<(), HostError>;
    let paths: [(&str, Retire); 6] = [
        ("replacement launch", |state, guard| {
            settle_with_guard(state, PartTransition::from_state(PartState::Ready), guard)?;
            state.begin_part_launch(Part::Database, false).map(|_| ())
        }),
        ("inactive part", |state, guard| {
            settle_with_guard(state, PartTransition::from_state(PartState::Ready), guard)?;
            state
                .set_part_state(Part::Database, PartState::Inactive)
                .map(|_| ())
        }),
        ("failed part", fail_ready_part),
        ("superseded attempt", |state, guard| {
            state.begin_part_launch(Part::Database, false)?;
            let superseded = state.take_launches().pop().expect("queued attempt");
            state.set_part_state(Part::Database, PartState::Ready)?;
            state.finish_launch(
                Part::Database,
                superseded.generation,
                LaunchedPart::with_resource(PartTransition::from_state(PartState::Ready), guard),
            )
        }),
        ("failed attempt", |state, guard| {
            settle_with_guard(state, PartTransition::failed(retryable()), guard)
        }),
        ("close", |state, guard| {
            settle_with_guard(state, PartTransition::from_state(PartState::Ready), guard)?;
            state.close_parts()
        }),
    ];
    for (path, retire) in paths {
        let blocked = BlockedRelease::start(retire);
        assert!(
            blocked.host_snapshot_within(Duration::from_millis(250)),
            "{path} blocks snapshots"
        );
        assert!(
            blocked
                .returned
                .recv_timeout(Duration::from_millis(250))
                .is_ok(),
            "{path} blocks its caller"
        );
    }
}

#[test]
fn a_waiting_retry_shows_starting_while_other_parts_launch() {
    let blocked = replace_part_with_blocked_guard();
    blocked.retry().join().expect("retry caller");
    blocked
        .host
        .with_state(|state| state.begin_part_launch(Part::Query, false))
        .expect("other part");
    assert_eq!(
        blocked.steps.recv_timeout(Duration::from_secs(2)),
        Ok(Step::OtherLaunched)
    );
    assert_eq!(
        blocked
            .host
            .with_state(|state| Ok(state.snapshot().parts.database))
            .expect("snapshot"),
        PartState::Starting
    );
}

#[test]
fn a_guard_that_panics_during_release_does_not_block_the_next_launch() {
    struct PanickingGuard;
    impl Drop for PanickingGuard {
        fn drop(&mut self) {
            panic!("guard release failed");
        }
    }
    let (steps_tx, steps) = mpsc::channel();
    let host = ManagedHost::new(reporting_host(steps_tx));
    host.with_state(|state| fail_ready_part(state, PanickingGuard))
        .expect("guard retired");
    host.with_state(|state| state.dispatch_raw(&caller(), "host_retry", r#"{"part":"database"}"#))
        .expect("retry accepted");
    assert_eq!(
        steps.recv_timeout(Duration::from_secs(2)),
        Ok(Step::NewLaunched)
    );
}

#[test]
fn a_guard_is_released_even_when_no_worker_can_start() {
    let guard = Arc::new(());
    let retained = Arc::downgrade(&guard);
    let (steps, _launched) = mpsc::channel();
    let host = ManagedHost::from_state_with_spawner(reporting_host(steps), None, |_| {
        Err(io::Error::other("no worker"))
    });
    host.with_state(|state| fail_ready_part(state, guard))
        .expect("guard retired");
    assert!(retained.upgrade().is_none());
}

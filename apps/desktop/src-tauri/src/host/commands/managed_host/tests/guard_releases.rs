//! Guard retirement, release workers, and release failure behavior.

use super::*;
use crate::host::{HostDiagnosticEntry, HostEventQueue, MAX_SAFE_WIRE_INT};
use std::sync::mpsc;

#[derive(Debug, Eq, PartialEq)]
enum Step {
    OldLaunched,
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
    )?;
    Ok(())
}

fn fail_ready_part<T: Send + 'static>(state: &mut HostState, guard: T) -> Result<(), HostError> {
    settle_with_guard(state, PartTransition::from_state(PartState::Ready), guard)?;
    state
        .set_part_failed(Part::Database, retryable())
        .map(|_| ())
}

fn retry_database(host: &ManagedHost) {
    host.with_state(|state| state.dispatch_raw(&caller(), "host_retry", r#"{"part":"database"}"#))
        .expect("retry accepted");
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
            retry_database(&host);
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
fn a_retry_waits_until_a_superseded_attempt_has_released_its_guard() {
    struct ReportingGuard(mpsc::Sender<Step>);
    impl Drop for ReportingGuard {
        fn drop(&mut self) {
            let _ = self.0.send(Step::OldReleased);
        }
    }
    let (steps_tx, steps) = mpsc::channel();
    let (finish, finished) = mpsc::channel::<()>();
    let first_attempt = Mutex::new(Some(finished));
    let mut state = failed_host();
    state.set_background_launcher(move |_, _| {
        let ready = PartTransition::from_state(PartState::Ready);
        let Some(finished) = first_attempt.lock().expect("attempts").take() else {
            let _ = steps_tx.send(Step::NewLaunched);
            return LaunchedPart::new(ready);
        };
        let guard = ReportingGuard(steps_tx.clone());
        let _ = steps_tx.send(Step::OldLaunched);
        let _ = finished.recv_timeout(Duration::from_secs(5));
        LaunchedPart::with_resource(ready, guard)
    });
    let host = ManagedHost::new(state);
    retry_database(&host);
    assert_eq!(
        steps.recv_timeout(Duration::from_secs(2)),
        Ok(Step::OldLaunched)
    );
    host.with_state(|state| state.set_part_failed(Part::Database, retryable()))
        .expect("running attempt superseded");
    retry_database(&host);
    assert_eq!(
        steps.recv_timeout(Duration::from_millis(250)),
        Err(mpsc::RecvTimeoutError::Timeout),
        "the retry launched beside the running attempt"
    );
    assert_eq!(
        host.with_state(|state| Ok(state.snapshot().parts.database))
            .expect("snapshot"),
        PartState::Starting
    );
    finish.send(()).expect("finish superseded attempt");
    for expected in [Step::OldReleased, Step::NewLaunched] {
        assert_eq!(steps.recv_timeout(Duration::from_secs(2)), Ok(expected));
    }
}

#[test]
fn every_way_to_retire_a_guard_leaves_the_host_and_its_caller_responsive() {
    type Retire = fn(&mut HostState, BlockedGuard) -> Result<(), HostError>;
    let paths: [(&str, Retire); 8] = [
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
            )?;
            Ok(())
        }),
        ("failed attempt", |state, guard| {
            settle_with_guard(state, PartTransition::failed(retryable()), guard)
        }),
        ("inactive attempt", |state, guard| {
            settle_with_guard(
                state,
                PartTransition::from_state(PartState::Inactive),
                guard,
            )
        }),
        ("attempt without a free event sequence", |state, guard| {
            state.begin_part_launch(Part::Database, false)?;
            let attempt = state.take_launches().pop().expect("queued attempt");
            state.queue = HostEventQueue::with_capacity_and_seq(4, MAX_SAFE_WIRE_INT);
            state
                .finish_launch(
                    Part::Database,
                    attempt.generation,
                    LaunchedPart::with_resource(
                        PartTransition::from_state(PartState::Ready),
                        guard,
                    ),
                )
                .expect_err("sequence overflow");
            Ok(())
        }),
        ("close", |state, guard| {
            settle_with_guard(state, PartTransition::from_state(PartState::Ready), guard)?;
            state.close_parts()
        }),
    ];
    let limit = Duration::from_secs(2);
    let blocking: Vec<_> = paths
        .into_iter()
        .filter(|(_, retire)| {
            let blocked = BlockedRelease::start(*retire);
            !blocked.host_snapshot_within(limit) || blocked.returned.recv_timeout(limit).is_err()
        })
        .map(|(path, _)| path)
        .collect();
    assert!(blocking.is_empty(), "blocked by: {blocking:?}");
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

struct PanickingGuard;

impl Drop for PanickingGuard {
    fn drop(&mut self) {
        panic!("PRIVATE_RELEASE_FAILURE");
    }
}

fn release_failures(host: &ManagedHost) -> Vec<HostDiagnosticEntry> {
    host.with_state(|state| Ok(state.diagnostics()))
        .expect("diagnostics")
        .into_iter()
        .filter(|entry| entry.event.starts_with("guard_release"))
        .collect()
}

const fn failure(event: &'static str, count: Option<u64>) -> HostDiagnosticEntry {
    HostDiagnosticEntry {
        event,
        code: Some(HostErrorCode::InternalError),
        seq: None,
        count,
        login_failure: None,
    }
}

#[test]
fn a_guard_that_panics_during_release_is_recorded_and_does_not_block_the_next_launch() {
    let (steps_tx, steps) = mpsc::channel();
    let host = ManagedHost::new(reporting_host(steps_tx));
    host.with_state(|state| fail_ready_part(state, PanickingGuard))
        .expect("guard retired");
    retry_database(&host);
    assert_eq!(
        steps.recv_timeout(Duration::from_secs(2)),
        Ok(Step::NewLaunched)
    );
    assert_eq!(
        release_failures(&host),
        [failure("guard_release_panicked", None)]
    );
}

#[test]
fn a_failed_attempt_whose_guard_panics_still_settles_and_is_recorded() {
    let mut state = failed_host();
    state.set_background_launcher(|_, _| {
        LaunchedPart::with_resource(PartTransition::failed(retryable()), PanickingGuard)
    });
    let host = ManagedHost::new(state);
    let (_, mut attempts) = host
        .with_state_and_completions(|state| {
            state.dispatch_raw(&caller(), "host_retry", r#"{"part":"database"}"#)
        })
        .expect("retry accepted");
    let settled = attempts.pop().expect("attempt").blocking_recv();
    assert_eq!(
        release_failures(&host),
        [failure("guard_release_panicked", None)]
    );
    assert!(settled.is_ok(), "attempt never reports that it settled");
}

#[test]
fn a_guard_without_a_worker_is_released_and_the_failure_is_recorded() {
    let guard = Arc::new(());
    let retained = Arc::downgrade(&guard);
    let (steps, _launched) = mpsc::channel();
    let host = ManagedHost::from_state_with_spawner(reporting_host(steps), None, |_| {
        Err(io::Error::from_raw_os_error(35))
    });
    host.with_state(|state| fail_ready_part(state, guard))
        .expect("guard retired");
    assert!(retained.upgrade().is_none());
    assert_eq!(
        release_failures(&host),
        [failure("guard_release_spawn_failed", Some(35))]
    );
}

#[test]
fn a_panicking_guard_without_a_worker_is_contained_and_both_failures_are_recorded() {
    let (steps, _launched) = mpsc::channel();
    let host = ManagedHost::from_state_with_spawner(reporting_host(steps), None, |_| {
        Err(io::Error::other("PRIVATE_SPAWN_FAILURE"))
    });
    let retired = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        host.with_state(|state| fail_ready_part(state, PanickingGuard))
    }));
    assert!(
        matches!(retired, Ok(Ok(()))),
        "the panic reached the caller"
    );
    assert_eq!(
        release_failures(&host),
        [
            failure("guard_release_panicked", None),
            failure("guard_release_spawn_failed", None),
        ]
    );
}

fn missed_deadlines(host: &ManagedHost) -> Vec<&'static str> {
    host.wait_for_guard_releases(Instant::now());
    host.with_state(|state| Ok(state.diagnostics()))
        .expect("diagnostics")
        .into_iter()
        .map(|entry| entry.event)
        .filter(|event| event.ends_with("_timed_out"))
        .collect()
}

#[test]
fn a_missed_deadline_names_a_guard_only_when_one_is_left() {
    let host = ManagedHost::new(HostState::default());
    assert!(missed_deadlines(&host).is_empty());
    let _delay = host.guard_releases.begin_quit_delay(Part::Session);
    assert_eq!(missed_deadlines(&host), ["quit_delay_timed_out"]);

    let blocked = replace_part_with_blocked_guard();
    let _delay = blocked.host.guard_releases.begin_quit_delay(Part::Session);
    assert_eq!(missed_deadlines(&blocked.host), ["guard_release_timed_out"]);
}

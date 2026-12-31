//! Failure reports of accepted, replaced, and refused attempts.

use super::*;
use std::sync::{Weak, mpsc};

fn failure() -> PartTransition {
    PartTransition::failed(HostError::simple(HostErrorCode::StorageUnavailable, true))
}

/// What one launch left behind: its resource and, if accepted, its reporter.
type Launched = (Weak<()>, mpsc::Receiver<PartReporter>);

/// Host whose database attempts each hold a resource and share a reporter.
struct ReportingHost {
    host: ManagedHost,
    launches: mpsc::Receiver<Launched>,
    /// Lets one launch finish. Every launch waits for it.
    finish: mpsc::Sender<()>,
}

impl ReportingHost {
    fn new() -> Self {
        let (report, launches) = mpsc::channel();
        let (finish, finishing) = mpsc::channel();
        let finishing = Mutex::new(finishing);
        let mut state = HostState::default();
        state.set_background_launcher(move |_, _| {
            let resource = Arc::new(());
            let (accepted, reporter) = mpsc::channel();
            report
                .send((Arc::downgrade(&resource), reporter))
                .expect("observed launch");
            finishing
                .lock()
                .expect("gate")
                .recv_timeout(Duration::from_secs(5))
                .expect("finish launch");
            LaunchedPart::with_resource(PartTransition::from_state(PartState::Ready), resource)
                .on_accepted(move |reporter| {
                    let _ = accepted.send(reporter);
                })
        });
        Self {
            host: ManagedHost::new(state),
            launches,
            finish,
        }
    }

    fn begin(&self) -> Launched {
        self.host
            .with_state(|state| state.begin_part_launch(Part::Database, false))
            .expect("queued launch");
        self.launches
            .recv_timeout(Duration::from_secs(2))
            .expect("launch starts")
    }

    fn launch(&self) -> (Weak<()>, PartReporter) {
        let (resource, reporter) = self.begin();
        self.finish.send(()).expect("finish launch");
        let reporter = reporter
            .recv_timeout(Duration::from_secs(2))
            .expect("accepted launch");
        (resource, reporter)
    }

    fn state(&self) -> PartState {
        self.host
            .with_state(|state| Ok(state.snapshot().parts.database))
            .expect("snapshot")
    }

    /// Replaces the part's attempt from outside, as a new launch does.
    fn retire(&self) {
        self.host
            .with_state(|state| state.set_part_state(Part::Database, PartState::Inactive))
            .expect("retired attempt");
    }
}

#[test]
fn a_running_service_can_fail_its_part_and_a_retry_starts_a_new_one() {
    let reporting = ReportingHost::new();
    let (resource, reporter) = reporting.launch();
    assert!(resource.upgrade().is_some());
    reporter.fail(failure().error.expect("typed failure"));
    assert_eq!(reporting.state(), PartState::Failed);
    reporting
        .host
        .with_state(|state| state.dispatch_raw(&caller(), "host_retry", r#"{"part":"database"}"#))
        .expect("retryable failure");
    reporting
        .launches
        .recv_timeout(Duration::from_secs(2))
        .expect("retry launches");
    assert!(resource.upgrade().is_none(), "the failed service was kept");
    reporting.finish.send(()).expect("finish launch");
}

#[test]
fn a_replaced_attempt_cannot_fail_the_service_that_followed_it() {
    let reporting = ReportingHost::new();
    let (_, replaced) = reporting.launch();
    let (resource, _reporter) = reporting.launch();
    replaced.fail(HostError::internal());
    assert_eq!(reporting.state(), PartState::Ready);
    assert!(resource.upgrade().is_some(), "ready part lost its service");
}

#[test]
fn a_replaced_attempt_cannot_cancel_a_waiting_launch() {
    let reporting = ReportingHost::new();
    let (_, replaced) = reporting.launch();
    let (resource, reporter) = reporting.begin();
    replaced.fail(HostError::internal());
    assert_eq!(reporting.state(), PartState::Starting);
    reporting.finish.send(()).expect("finish launch");
    reporter
        .recv_timeout(Duration::from_secs(2))
        .expect("the waiting launch was refused");
    assert!(resource.upgrade().is_some());
    assert_eq!(reporting.state(), PartState::Ready);
}

#[test]
fn a_refused_or_closed_attempt_reports_nothing() {
    let reporting = ReportingHost::new();
    let (_, refused) = reporting.begin();
    reporting.retire();
    reporting.finish.send(()).expect("finish launch");
    assert_eq!(
        refused.recv_timeout(Duration::from_secs(2)).err(),
        Some(mpsc::RecvTimeoutError::Disconnected),
        "a refused attempt received a reporter"
    );

    let (_, closed) = reporting.launch();
    reporting
        .host
        .with_state(HostState::close_parts)
        .expect("close");
    closed.fail(HostError::internal());
    assert_eq!(reporting.state(), PartState::Inactive);
}

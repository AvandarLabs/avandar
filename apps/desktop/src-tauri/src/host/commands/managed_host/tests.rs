//! Native command settlement and background execution failure behavior.

use super::*;
use crate::host::{HostEventPayload, Part, PartState, PartTransition};
use crate::window::startup::LaunchedPart;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

mod guard_releases;
mod part_reports;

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
        if let HostEventPayload::Parts(parts) = &event.payload
            && parts.parts().database == PartState::Ready
        {
            recorded_final.store(true, Ordering::SeqCst);
            return Err(HostError::internal());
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
    use std::sync::mpsc;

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

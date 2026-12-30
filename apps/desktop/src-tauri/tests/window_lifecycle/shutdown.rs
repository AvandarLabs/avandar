//! Shutdown coordinator, bounded cleanup, close confirmation, and replay tests.

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Condvar, Mutex, mpsc};
use std::time::{Duration, Instant};

use avandar_desktop::host::{
    CloseReason, HostCloseReplyRequest, HostErrorCode, HostEventPayload, HostRequest, HostResponse,
    HostState, ManagedHost, MenuAction, Part, PartState, PartTransition, TrustedOriginPolicy,
};
use avandar_desktop::signals::SignalBus;
use avandar_desktop::window::startup::LaunchedPart;
use avandar_desktop::window::{
    CleanupOutcome, CloseAction, CloseExitMode, DEFAULT_CLEANUP_TIMEOUT, ManagedWindowState,
    PartLauncher, ShutdownCoordinator, build_host_state, deliver_close_request_with,
    exit_mode_for_reason, handle_main_document_load_start, restore_bounds, run_bounded_cleanup,
};

use super::support::{
    assert_pending_close, assert_reemit_suppressed, assert_single_close_event,
    deliver_and_collect_close_events, dirty_import, main_frame, make_host_wired_to_window_state,
    offscreen, primary, reemit_and_collect_close_events, reply_stay_and_assert_cleared, visible,
};

#[test]
fn stay_preserves_work_and_rejects_stale_answers() {
    let mut h = dirty_import();
    let id = h.request_quit();
    assert_eq!(h.reply(id, false), CloseAction::Stay);
    assert_eq!(h.reply(id, true), CloseAction::Stay);
    assert!(h.import_running());
    assert!(h.editor_dirty());
    assert!(visible(restore_bounds(offscreen(), &[primary()])));
}

#[test]
fn shutdown_coordinator_permits_single_close_and_deduplicates_guarded_requests_across_reasons() {
    for reason in [
        CloseReason::Window,
        CloseReason::Quit,
        CloseReason::Restart,
        CloseReason::Update,
    ] {
        // Clean state proceeds immediately and permits only one close.
        let mut clean = ShutdownCoordinator::new();
        assert_eq!(
            clean.request_close(reason, false, false),
            CloseAction::Proceed(reason)
        );
        assert!(clean.is_closing());
        assert_eq!(
            clean.request_close(CloseReason::Quit, false, false),
            CloseAction::Stay
        );

        let cleanup_calls = Arc::new(AtomicUsize::new(0));
        let cleanup_calls_clone = Arc::clone(&cleanup_calls);
        assert_eq!(clean.begin_cleanup(), Some(reason));
        assert_eq!(clean.begin_cleanup(), None);
        let outcome = run_bounded_cleanup(Duration::from_millis(200), move |_| {
            cleanup_calls_clone.fetch_add(1, Ordering::SeqCst);
            true
        });
        assert_eq!(outcome, CleanupOutcome::Completed);
        assert_eq!(clean.mark_close_permitted(), Some(reason));
        assert!(clean.is_close_permitted());
        assert_eq!(clean.mark_close_permitted(), None);
        assert_eq!(cleanup_calls.load(Ordering::SeqCst), 1);

        // Dirty or importing keeps one in-flight confirmation and re-asks with the same ID and reason.
        let mut guarded = ShutdownCoordinator::new();
        let first_id = match guarded.request_close(reason, true, false) {
            CloseAction::Ask { id, reason: r } => {
                assert_eq!(r, reason);
                id
            }
            other => panic!("expected Ask for {reason:?}, got {other:?}"),
        };
        assert_eq!(
            guarded.request_close(CloseReason::Quit, true, true),
            CloseAction::Ask {
                id: first_id,
                reason,
            }
        );
        assert_eq!(guarded.pending().map(|p| p.id), Some(first_id));

        // Wrong reply ID is ignored without clearing the active confirmation.
        assert_eq!(guarded.finish_close(first_id + 99, true), CloseAction::Stay);
        assert_eq!(guarded.pending().map(|p| p.id), Some(first_id));

        // Approval proceeds once; duplicate approval is rejected.
        assert_eq!(
            guarded.finish_close(first_id, true),
            CloseAction::Proceed(reason)
        );
        assert_eq!(guarded.finish_close(first_id, true), CloseAction::Stay);
        assert_eq!(
            guarded.request_close(CloseReason::Quit, false, false),
            CloseAction::Stay
        );
    }
}

#[test]
fn unresponsive_cleanup_times_out_within_budget_and_still_permits_single_close() {
    let release = Arc::new((Mutex::new(false), Condvar::new()));
    let release_worker = Arc::clone(&release);
    let (cancel_tx, cancel_rx) = mpsc::sync_channel::<bool>(1);

    let mut coordinator = ShutdownCoordinator::new();
    let id = match coordinator.request_close(CloseReason::Quit, true, false) {
        CloseAction::Ask { id, .. } => id,
        other => panic!("expected Ask, got {other:?}"),
    };
    assert_eq!(
        coordinator.finish_close(id, true),
        CloseAction::Proceed(CloseReason::Quit)
    );

    let started = Instant::now();
    assert_eq!(coordinator.begin_cleanup(), Some(CloseReason::Quit));
    assert_eq!(coordinator.begin_cleanup(), None);
    let outcome = run_bounded_cleanup(Duration::from_millis(40), move |cancelled| {
        let (lock, condvar) = &*release_worker;
        let mut guard = lock.lock().expect("test lock must succeed");
        while !*guard {
            guard = condvar.wait(guard).expect("condvar wait must succeed");
        }
        drop(guard);
        let _ = cancel_tx.send(cancelled.load(Ordering::Acquire));
        true
    });
    let elapsed = started.elapsed();

    assert_eq!(outcome, CleanupOutcome::TimedOut);
    assert!(
        elapsed < Duration::from_secs(1),
        "unresponsive cleanup must time out promptly, took {elapsed:?}"
    );
    assert_eq!(coordinator.mark_close_permitted(), Some(CloseReason::Quit));
    assert!(coordinator.is_close_permitted());
    assert_eq!(coordinator.mark_close_permitted(), None);

    // Release the blocked test thread so no worker leaks at process exit.
    {
        let (lock, condvar) = &*release;
        *lock.lock().expect("test lock must succeed") = true;
        condvar.notify_all();
    }
    assert_eq!(cancel_rx.recv_timeout(Duration::from_secs(1)), Ok(true));

    // Direct helper check for failing cleanup.
    assert_eq!(
        run_bounded_cleanup(Duration::from_millis(100), |_| false),
        CleanupOutcome::Failed
    );
}

#[test]
fn host_state_close_reply_preserves_work_on_stay_and_rejects_stale_approval() {
    let coordinator = Arc::new(Mutex::new(ShutdownCoordinator::new()));
    let mut host = HostState::default();

    let coordinator_for_reply = Arc::clone(&coordinator);
    let approved_reasons = Arc::new(Mutex::new(Vec::<CloseReason>::new()));
    let approved_reasons_for_reply = Arc::clone(&approved_reasons);
    host.set_close_reply_handler(move |id, allow| {
        let action = coordinator_for_reply
            .lock()
            .expect("coordinator lock must succeed")
            .finish_close(id, allow);
        if let CloseAction::Proceed(reason) = action {
            approved_reasons_for_reply
                .lock()
                .expect("reasons lock must succeed")
                .push(reason);
        }
        Ok(())
    });

    let close_action = coordinator
        .lock()
        .expect("coordinator lock must succeed")
        .request_close(CloseReason::Update, true, true);
    let id = match close_action {
        CloseAction::Ask { id, .. } => id,
        other => panic!("expected Ask, got {other:?}"),
    };
    let close_event = host
        .enqueue_close_request(id, CloseReason::Update)
        .expect("enqueue close request must succeed");
    assert!(matches!(
        close_event.payload,
        HostEventPayload::Close(payload) if payload.id == id && payload.reason == CloseReason::Update
    ));

    host.dispatch(
        &main_frame(),
        HostRequest::CloseReply(HostCloseReplyRequest { id, allow: false }),
    )
    .expect("Stay reply must succeed");
    assert!(
        approved_reasons
            .lock()
            .expect("reasons lock must succeed")
            .is_empty()
    );
    assert_eq!(
        host.dispatch(
            &main_frame(),
            HostRequest::CloseReply(HostCloseReplyRequest { id, allow: true }),
        )
        .expect_err("stale approval after Stay must be rejected")
        .code,
        HostErrorCode::CloseReplyUnknown
    );
}

#[test]
fn close_emit_failure_and_pre_mount_dirty_close_never_wedge_coordinator() {
    let window_state = ManagedWindowState::new(None);
    let host = ManagedHost::new(HostState::default());

    // Before renderer mounts, dirty close refuses entering Pending so nothing wedges.
    window_state.set_work_flags(true, false);
    assert_eq!(
        window_state.request_close(CloseReason::Quit),
        CloseAction::Stay
    );
    assert_eq!(window_state.pending_close(), None);

    // Clean close still proceeds before renderer mounts so failed startup can close.
    let clean_pre_mount = ManagedWindowState::new(None);
    assert_eq!(
        clean_pre_mount.request_close(CloseReason::Window),
        CloseAction::Proceed(CloseReason::Window)
    );

    // Once renderer is ready, emit failure rolls back both HostState and ShutdownCoordinator.
    assert!(!window_state.mark_renderer_ready());
    let first_id = match window_state.request_close(CloseReason::Window) {
        CloseAction::Ask { id, reason } => {
            assert_eq!(reason, CloseReason::Window);
            id
        }
        other => panic!("expected Ask, got {other:?}"),
    };
    let emitted = deliver_close_request_with(
        &host,
        &window_state,
        first_id,
        CloseReason::Window,
        |_event| -> Result<(), &'static str> { Err("simulated_emit_failure") },
    );
    assert!(!emitted);
    assert_eq!(window_state.pending_close(), None);
    assert_eq!(
        host.with_state(|state| Ok(state.pending_close_id()))
            .expect("host state readable"),
        None
    );
    assert!(
        host.with_state(|state| Ok(state.diagnostics()))
            .expect("diagnostics readable")
            .iter()
            .any(|entry| entry.event == "event_emit_failed")
    );

    // A subsequent close request succeeds cleanly because nothing stayed wedged.
    let retry_id = match window_state.request_close(CloseReason::Quit) {
        CloseAction::Ask { id, reason } => {
            assert_eq!(reason, CloseReason::Quit);
            id
        }
        other => panic!("expected fresh Ask after emit rollback, got {other:?}"),
    };
    assert!(retry_id > first_id);
    assert!(deliver_close_request_with(
        &host,
        &window_state,
        retry_id,
        CloseReason::Quit,
        |_event| -> Result<(), ()> { Ok(()) },
    ));
    assert_eq!(
        window_state.pending_close().map(|pending| pending.id),
        Some(retry_id)
    );
    assert_eq!(
        host.with_state(|state| Ok(state.pending_close_id()))
            .expect("host state readable"),
        Some(retry_id)
    );
}

#[test]
fn restart_and_update_use_request_restart_for_single_instance_cleanup() {
    assert_eq!(
        exit_mode_for_reason(CloseReason::Window),
        CloseExitMode::DestroyMainWindow
    );
    assert_eq!(
        exit_mode_for_reason(CloseReason::Quit),
        CloseExitMode::ExitApp
    );
    assert_eq!(
        exit_mode_for_reason(CloseReason::Restart),
        CloseExitMode::RequestRestart
    );
    assert_eq!(
        exit_mode_for_reason(CloseReason::Update),
        CloseExitMode::RequestRestart
    );
}

#[test]
fn lost_close_prompt_recovers_on_repeated_request_and_post_snapshot_without_livelock() {
    let window_state = Arc::new(ManagedWindowState::new(None));
    let host = make_host_wired_to_window_state(&window_state, false);
    assert!(!window_state.mark_renderer_ready());
    window_state.set_work_flags(true, false);

    let id1 = match window_state.request_close(CloseReason::Quit) {
        CloseAction::Ask { id, reason } => {
            assert_eq!(reason, CloseReason::Quit);
            id
        }
        other => panic!("expected Ask for dirty quit, got {other:?}"),
    };
    let (initial_delivered, _) =
        deliver_and_collect_close_events(&host, &window_state, id1, CloseReason::Quit);
    assert!(initial_delivered);

    // Simulate a later About event at seq 2, then a snapshot at seq 2.
    let about_event = host
        .with_state(|state| {
            let event = state.enqueue_menu_action(MenuAction::About)?;
            let _ = state.drain_events();
            Ok(event)
        })
        .expect("About event must enqueue");
    assert_eq!(about_event.seq, 2);
    let snap = match host
        .with_state(|state| state.dispatch(&main_frame(), HostRequest::Snapshot))
        .expect("snapshot must succeed")
    {
        HostResponse::Snapshot(snapshot) => snapshot,
        HostResponse::Ack => panic!("expected Snapshot response"),
    };
    assert_eq!(snap.seq, 2);

    // Post-snapshot re-emission emits close(id1) at seq 3; immediate seq 3 check does not re-emit.
    let (did_reemit, reemitted) = reemit_and_collect_close_events(&host, &window_state, snap.seq);
    assert!(did_reemit);
    assert_single_close_event(&reemitted, 3, id1, CloseReason::Quit);
    assert_reemit_suppressed(&host, &window_state, 3);

    // A fresh main document load clears only the replay guard, preserving pending close and work flags.
    handle_main_document_load_start(&host);
    assert_pending_close(&host, &window_state, id1, CloseReason::Quit);
    let (did_reload_reemit, reload_reemitted) =
        reemit_and_collect_close_events(&host, &window_state, 3);
    assert!(did_reload_reemit);
    assert_single_close_event(&reload_reemitted, 4, id1, CloseReason::Quit);

    // An immediate same-document follow-up at seq 4 remains suppressed.
    assert_reemit_suppressed(&host, &window_state, 4);

    // Repeated Quit re-asks with id1 at seq 5; a failing re-emit preserves pending state.
    assert_eq!(
        window_state.request_close(CloseReason::Quit),
        CloseAction::Ask {
            id: id1,
            reason: CloseReason::Quit,
        }
    );
    let (repeated_ok, repeated) =
        deliver_and_collect_close_events(&host, &window_state, id1, CloseReason::Quit);
    assert!(repeated_ok);
    assert_single_close_event(&repeated, 5, id1, CloseReason::Quit);

    assert!(!deliver_close_request_with(
        &host,
        &window_state,
        id1,
        CloseReason::Quit,
        |_event| -> Result<(), &'static str> { Err("simulated_reemit_failure") },
    ));
    assert_pending_close(&host, &window_state, id1, CloseReason::Quit);

    // Stay clears both coordinator and host; stale delivery or reload cannot resurrect pending_close_id.
    reply_stay_and_assert_cleared(&host, &window_state, id1);
    handle_main_document_load_start(&host);
    assert_reemit_suppressed(&host, &window_state, 5);
    let (stale_ok, stale_events) =
        deliver_and_collect_close_events(&host, &window_state, id1, CloseReason::Quit);
    assert!(!stale_ok);
    assert!(stale_events.is_empty());
    assert_eq!(
        host.with_state(|state| Ok(state.pending_close_id()))
            .expect("host state readable"),
        None
    );

    let id2 = match window_state.request_close(CloseReason::Quit) {
        CloseAction::Ask { id, reason } => {
            assert_eq!(reason, CloseReason::Quit);
            id
        }
        other => panic!("expected fresh Ask after Stay, got {other:?}"),
    };
    assert!(id2 > id1);
}

#[test]
fn restart_dispatch_uses_the_single_instance_cleanup_request() {
    let source = std::fs::read_to_string(
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/window/runtime/handlers.rs"),
    )
    .expect("handlers");
    let handler = source
        .split("fn execute_single_close")
        .nth(1)
        .expect("close handler")
        .split("fn start_bounded_shutdown")
        .next()
        .expect("close body");
    let wired = |text: &str| {
        text.contains("CloseExitMode::RequestRestart => {\n            app.request_restart();")
    };
    assert!(wired(handler));
    assert!(!wired(&handler.replace("app.request_restart();", "")));
    assert_eq!(
        avandar_desktop::window::exit_mode_for_reason(CloseReason::Restart),
        avandar_desktop::window::CloseExitMode::RequestRestart
    );
    assert_eq!(
        avandar_desktop::window::exit_mode_for_reason(CloseReason::Update),
        avandar_desktop::window::CloseExitMode::RequestRestart
    );
}

/// Guard whose release waits until the test resumes it or ends.
struct BlockedGuard {
    entered: mpsc::Sender<()>,
    resume: mpsc::Receiver<()>,
    released: mpsc::Sender<()>,
}

impl Drop for BlockedGuard {
    fn drop(&mut self) {
        let _ = self.entered.send(());
        let _ = self.resume.recv_timeout(Duration::from_secs(5));
        let _ = self.released.send(());
    }
}

struct GuardLauncher(Mutex<Option<BlockedGuard>>);

impl PartLauncher for GuardLauncher {
    fn launch(&self, _: Part) -> PartTransition {
        PartTransition::from_state(PartState::Ready)
    }

    fn launch_owned(&self, part: Part) -> LaunchedPart {
        let transition = self.launch(part);
        if part != Part::Database {
            return LaunchedPart::new(transition);
        }
        let guard = self.0.lock().expect("guard").take().expect("one launch");
        LaunchedPart::with_resource(transition, guard)
    }
}

/// Host whose ready database part holds a guard that is slow to release.
struct GuardedHost {
    host: ManagedHost,
    releasing: mpsc::Receiver<()>,
    resume: mpsc::Sender<()>,
    released: mpsc::Receiver<()>,
}

fn host_with_blocked_guard() -> GuardedHost {
    let (entered, releasing) = mpsc::channel();
    let (resume, resumed) = mpsc::channel();
    let (released_tx, released) = mpsc::channel();
    let (ready_tx, ready) = mpsc::channel();
    let launcher = GuardLauncher(Mutex::new(Some(BlockedGuard {
        entered,
        resume: resumed,
        released: released_tx,
    })));
    let host = ManagedHost::with_event_sink(
        build_host_state(
            Arc::new(launcher),
            TrustedOriginPolicy::for_runtime(None, false, true),
        ),
        move |event| {
            if let HostEventPayload::Parts(parts) = &event.payload {
                if parts.parts().database == PartState::Ready {
                    let _ = ready_tx.send(());
                }
            }
            Ok(())
        },
    );
    ready
        .recv_timeout(Duration::from_secs(2))
        .expect("guarded part starts");
    GuardedHost {
        host,
        releasing,
        resume,
        released,
    }
}

struct BlockedClose {
    elapsed: Duration,
    _guarded: GuardedHost,
}

impl BlockedClose {
    const fn close_elapsed(&self) -> Duration {
        self.elapsed
    }
}

/// Closes with a task that uses the whole budget and a guard that never ends.
fn close_with_blocked_guard() -> BlockedClose {
    let guarded = host_with_blocked_guard();
    let window = ManagedWindowState::new(None);
    window.add_close_task(|cancelled| {
        while !cancelled.load(Ordering::Acquire) {
            std::thread::sleep(Duration::from_millis(5));
        }
        false
    });
    let started = Instant::now();
    window.finish_native_close(&guarded.host, &SignalBus::default(), CloseReason::Quit);
    BlockedClose {
        elapsed: started.elapsed(),
        _guarded: guarded,
    }
}

#[test]
fn quit_finishes_within_the_shutdown_deadline() {
    let blocked = close_with_blocked_guard();
    assert!(blocked.close_elapsed() < DEFAULT_CLEANUP_TIMEOUT + Duration::from_millis(500));
}

#[test]
fn quit_waits_for_a_guard_that_is_released_in_time() {
    let GuardedHost {
        host,
        releasing,
        resume,
        released,
    } = host_with_blocked_guard();
    let resumer = std::thread::spawn(move || {
        releasing
            .recv_timeout(Duration::from_secs(2))
            .expect("release starts");
        // Leave a close that does not wait enough time to return first.
        std::thread::sleep(Duration::from_millis(200));
        resume.send(()).expect("resume release");
    });
    ManagedWindowState::new(None).finish_native_close(
        &host,
        &SignalBus::default(),
        CloseReason::Quit,
    );
    assert!(released.try_recv().is_ok(), "close returned too early");
    resumer.join().expect("resumer");
}

//! Guard releases within the shared shutdown deadline.

use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex, mpsc};
use std::time::{Duration, Instant};

use avandar_desktop::host::{
    CloseReason, HostEventPayload, ManagedHost, Part, PartState, PartTransition,
    TrustedOriginPolicy,
};
use avandar_desktop::signals::SignalBus;
use avandar_desktop::window::startup::LaunchedPart;
use avandar_desktop::window::{
    DEFAULT_CLEANUP_TIMEOUT, ManagedWindowState, PartLauncher, build_host_state,
};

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

fn has_recorded_a_missed_deadline(host: &ManagedHost) -> bool {
    host.with_state(|state| Ok(state.diagnostics()))
        .expect("diagnostics")
        .iter()
        .any(|entry| entry.event == "guard_release_timed_out")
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
    guarded: GuardedHost,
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
        guarded,
    }
}

#[test]
fn quit_finishes_within_the_shutdown_deadline() {
    let blocked = close_with_blocked_guard();
    assert!(blocked.close_elapsed() < DEFAULT_CLEANUP_TIMEOUT + Duration::from_millis(500));
}

#[test]
fn quit_records_a_guard_that_misses_the_deadline() {
    let blocked = close_with_blocked_guard();
    assert!(has_recorded_a_missed_deadline(&blocked.guarded.host));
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
    assert!(!has_recorded_a_missed_deadline(&host));
    resumer.join().expect("resumer");
}

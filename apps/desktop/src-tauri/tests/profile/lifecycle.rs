//! Native profile lease lifetime while background parts start and retry.

use super::*;

#[test]
fn ready_transitions_keep_a_starting_launchs_profile_lease() {
    use avandar_desktop::host::HostState;
    use avandar_desktop::window::startup::LaunchedPart;
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let launch_root = root.clone();
    let (project, person) = ids();
    let mut state = HostState::default();
    state.set_background_launcher(move |part, _| {
        if part == Part::Database {
            LaunchedPart::with_resource(
                PartTransition::from_state(PartState::Starting),
                Profile::open(&launch_root, project, person).expect("launch owns profile"),
            )
        } else {
            LaunchedPart::new(PartTransition::from_state(PartState::Inactive))
        }
    });
    state.start_parts();
    let (tx, rx) = mpsc::channel();
    let host = ManagedHost::with_event_sink(state, move |event| {
        if event.seq == 6 {
            tx.send(()).expect("observe settled startup");
        }
        Ok(())
    });
    rx.recv_timeout(Duration::from_secs(2))
        .expect("startup settles");
    for _ in 0..2 {
        host.with_state(|state| state.set_part_state(Part::Database, PartState::Ready))
            .expect("ready transition");
        assert_eq!(
            Profile::open(&root, project, person)
                .err()
                .expect("ready part retains its lease")
                .code,
            HostErrorCode::ProfileInUse
        );
    }
    avandar_desktop::window::ManagedWindowState::new(None).finish_native_close(
        &host,
        &avandar_desktop::signals::SignalBus::default(),
        CloseReason::Quit,
    );
    Profile::open(&root, project, person)
        .expect("close releases ownership")
        .close();
}

struct DelayedLauncher {
    startup: bool,
    gate: (Mutex<bool>, Condvar),
    entered: mpsc::Sender<()>,
}

impl DelayedLauncher {
    fn release(&self) {
        *self.gate.0.lock().expect("gate") = true;
        self.gate.1.notify_all();
    }

    fn wait(&self) {
        let _ = self.entered.send(());
        let released = self.gate.0.lock().expect("gate");
        let _ = self
            .gate
            .1
            .wait_timeout_while(released, Duration::from_secs(10), |value| !*value)
            .expect("bounded wait");
    }
}

impl PartLauncher for DelayedLauncher {
    fn launch(&self, part: Part) -> PartTransition {
        if part == Part::Database {
            if self.startup {
                self.wait();
            } else {
                return PartTransition::failed(HostError::simple(
                    HostErrorCode::InternalError,
                    true,
                ));
            }
        }
        PartTransition::from_state(PartState::Ready)
    }

    fn retry(&self, _part: Part) -> PartTransition {
        self.wait();
        PartTransition::from_state(PartState::Ready)
    }
}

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

#[test]
fn delayed_startup_returns_content_state_before_two_seconds() {
    let (entered, started) = mpsc::channel();
    let launcher = Arc::new(DelayedLauncher {
        startup: true,
        gate: (Mutex::new(false), Condvar::new()),
        entered,
    });
    let worker_launcher = Arc::clone(&launcher);
    let (tx, rx) = mpsc::channel();
    let worker = std::thread::spawn(move || {
        let state = build_host_state(
            worker_launcher,
            TrustedOriginPolicy::for_runtime(None, false, true),
        );
        tx.send(state).expect("return state");
    });
    let result = rx.recv_timeout(Duration::from_secs(2));
    if result.is_err() {
        launcher.release();
    }
    worker.join().expect("startup worker");
    let state = result.expect("startup must return content state while a native part is waiting");
    assert_eq!(state.snapshot().parts.database, PartState::Starting);
    let host = ManagedHost::new(state);
    assert_responsive_while_waiting(&host, &started);
    launcher.release();
}

#[test]
fn scheduling_retry_releases_host_lock_during_a_delayed_launch() {
    let (entered, started) = mpsc::channel();
    let launcher = Arc::new(DelayedLauncher {
        startup: false,
        gate: (Mutex::new(false), Condvar::new()),
        entered,
    });
    let (failed_tx, failed_rx) = mpsc::channel();
    let host = Arc::new(ManagedHost::with_event_sink(
        build_host_state(
            Arc::clone(&launcher),
            TrustedOriginPolicy::for_runtime(None, false, true),
        ),
        move |event| {
            if let avandar_desktop::host::HostEventPayload::Parts(parts) = &event.payload {
                if parts.parts().database == PartState::Failed {
                    let _ = failed_tx.send(());
                }
            }
            Ok(())
        },
    ));
    failed_rx
        .recv_timeout(Duration::from_secs(2))
        .expect("initial failure must settle");
    let (tx, rx) = mpsc::channel();
    let retry_host = Arc::clone(&host);
    let worker = std::thread::spawn(move || {
        let result = retry_host.with_state(|state| {
            state.dispatch_raw(&caller(), "host_retry", r#"{"part":"database"}"#)
        });
        tx.send(result).expect("retry result");
    });
    let result = rx.recv_timeout(Duration::from_secs(2));
    if result.is_err() {
        launcher.release();
    }
    worker.join().expect("retry worker");
    result
        .expect("dispatch must schedule without waiting for native work")
        .expect("retry accepted");
    assert_responsive_while_waiting(&host, &started);
    launcher.release();
}

fn assert_responsive_while_waiting(host: &ManagedHost, entered: &mpsc::Receiver<()>) {
    entered
        .recv_timeout(Duration::from_secs(2))
        .expect("native work must enter the gate");
    let started = Instant::now();
    host.with_state(|state| state.dispatch(&caller(), HostRequest::Snapshot))
        .expect("snapshot works during native wait");
    host.with_state(|state| state.set_part_state(Part::Query, PartState::Ready))
        .expect("second part works during native wait");
    host.with_state(|state| state.enqueue_close_request(1, CloseReason::Quit))
        .expect("quit works during native wait");
    host.with_state(|state| {
        state.dispatch_raw(&caller(), "host_close_reply", r#"{"id":1,"allow":true}"#)
    })
    .expect("close works during native wait");
    avandar_desktop::window::ManagedWindowState::new(None).finish_native_close(
        host,
        &avandar_desktop::signals::SignalBus::default(),
        CloseReason::Quit,
    );
    assert!(started.elapsed() < Duration::from_secs(2));
    assert_eq!(
        host.with_state(|state| Ok(state.snapshot().parts.database))
            .expect("closed snapshot"),
        PartState::Inactive
    );
}

#[test]
fn a_late_completion_cannot_revive_a_closed_lease() {
    use avandar_desktop::window::startup::LaunchedPart;
    struct OwnedLauncher {
        root: std::path::PathBuf,
        release: Mutex<mpsc::Receiver<()>>,
        started: mpsc::Sender<()>,
        dropped: mpsc::Sender<()>,
    }
    struct OwnedLease(Option<avandar_desktop::profile::Lease>, mpsc::Sender<()>);
    impl Drop for OwnedLease {
        fn drop(&mut self) {
            self.0.take().expect("owned lease").close();
            let _ = self.1.send(());
        }
    }
    impl PartLauncher for OwnedLauncher {
        fn launch(&self, _: Part) -> PartTransition {
            PartTransition::from_state(PartState::Inactive)
        }
        fn launch_owned(&self, part: Part) -> LaunchedPart {
            if part != Part::Database {
                return LaunchedPart::new(self.launch(part));
            }
            self.started.send(()).expect("notify launch");
            self.release
                .lock()
                .expect("release gate")
                .recv_timeout(Duration::from_secs(10))
                .expect("release launch");
            let (project, person) = ids();
            let lease = Profile::open(&self.root, project, person).expect("late native open");
            LaunchedPart::with_resource(
                PartTransition::from_state(PartState::Ready),
                OwnedLease(Some(lease), self.dropped.clone()),
            )
        }
    }
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let (release_tx, release_rx) = mpsc::channel();
    let (started_tx, started_rx) = mpsc::channel();
    let (dropped_tx, dropped_rx) = mpsc::channel();
    let host = ManagedHost::new(build_host_state(
        Arc::new(OwnedLauncher {
            root: root.clone(),
            release: Mutex::new(release_rx),
            started: started_tx,
            dropped: dropped_tx,
        }),
        TrustedOriginPolicy::for_runtime(None, false, true),
    ));
    started_rx
        .recv_timeout(Duration::from_secs(2))
        .expect("launch waits");
    host.with_state(avandar_desktop::host::HostState::close_parts)
        .expect("close without waiting");
    release_tx.send(()).expect("finish late launch");
    dropped_rx
        .recv_timeout(Duration::from_secs(2))
        .expect("late lease released");
    assert_eq!(
        host.with_state(|state| Ok(state.snapshot().parts.database))
            .expect("snapshot"),
        PartState::Inactive
    );
    let (project, person) = ids();
    Profile::open(&root, project, person)
        .expect("closed lease cannot retain ownership")
        .close();
}

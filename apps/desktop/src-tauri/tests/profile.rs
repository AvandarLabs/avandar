//! Real filesystem and process ownership checks for private local storage.

use std::fs;
use std::process::Command;

use avandar_desktop::profile::Profile;
use tempfile::TempDir;
use uuid::Uuid;

const fn ids() -> (Uuid, Uuid) {
    (Uuid::from_u128(1), Uuid::from_u128(2))
}

#[test]
fn a_second_process_cannot_claim_a_live_profile() {
    let temp = TempDir::new().expect("create fixture");
    let root = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("first open");
    let child = Command::new(std::env::current_exe().expect("test executable"))
        .args(["--ignored", "--exact", "profile_child", "--nocapture"])
        .env("AVANDAR_PROFILE_TEST_ROOT", &root)
        .output()
        .expect("child process");
    assert!(child.status.success(), "child fixture must run");
    assert!(
        String::from_utf8_lossy(&child.stdout).contains("profile_in_use"),
        "the second process must receive profile_in_use"
    );
    lease.close();
    Profile::open(&root, project, person)
        .expect("reopen after close")
        .close();
}

#[test]
#[ignore = "subprocess fixture"]
fn profile_child() {
    let root = std::env::var_os("AVANDAR_PROFILE_TEST_ROOT").expect("fixture root");
    let (project, person) = ids();
    match Profile::open(std::path::Path::new(&root), project, person) {
        Ok(lease) => {
            println!("opened");
            lease.close();
        }
        Err(error) => println!("{}", serde_json::to_string(&error).expect("safe error")),
    }
}

#[test]
fn a_different_user_has_a_different_directory() {
    let temp = TempDir::new().expect("create fixture");
    let root = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    let first = Profile::open(&root, project, person).expect("first person");
    let second = Profile::open(&root, project, Uuid::from_u128(3)).expect("second person");
    let other_project = Profile::open(&root, Uuid::from_u128(4), person).expect("other project");
    assert_ne!(first.root(), second.root());
    assert_ne!(first.root(), other_project.root());
    assert!(first.root().is_dir());
}

#[test]
fn interrupted_deletion_finishes_before_reuse() {
    let temp = TempDir::new().expect("create fixture");
    let root = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    fs::create_dir_all(lease.root()).expect("fixture directory");
    fs::write(lease.root().join("old-data"), b"private fixture").expect("fixture bytes");
    lease.close();
    // A durable external marker represents a process killed during deletion.
    let marker = root
        .join(project.to_string())
        .join(format!(".{person}.delete"));
    fs::write(&marker, b"").expect("interrupted removal marker");
    let reopened = Profile::open(&root, project, person).expect("recover");
    assert!(!reopened.root().join("old-data").exists());
    assert!(!marker.exists());
}

#[test]
fn directory_deletion_marker_preserves_existing_data() {
    assert_malformed_marker_preserves_data(true);
}

#[test]
fn nonempty_deletion_marker_preserves_existing_data() {
    assert_malformed_marker_preserves_data(false);
}

fn assert_malformed_marker_preserves_data(directory_marker: bool) {
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open profile");
    let saved = lease.root().join("keep");
    fs::write(&saved, b"saved profile").expect("saved bytes");
    lease.close();
    let marker = root
        .join(project.to_string())
        .join(format!(".{person}.delete"));
    if directory_marker {
        fs::create_dir(&marker).expect("malformed directory marker");
    } else {
        fs::write(&marker, b"not a deletion request").expect("malformed marker contents");
    }
    let result = Profile::open(&root, project, person);
    assert_eq!(fs::read(&saved).ok(), Some(b"saved profile".to_vec()));
    let error = result.err().expect("malformed intent must be rejected");
    assert_eq!(error.code, HostErrorCode::InvalidPayload);
    assert!(!error.retryable);
    assert_eq!(
        serde_json::to_value(error).expect("safe error")["details"],
        serde_json::json!({})
    );
    assert!(
        marker.exists(),
        "invalid intent is preserved for explicit repair"
    );
}

#[cfg(unix)]
#[test]
fn lost_lock_name_cannot_allow_another_process_to_open_live_data() {
    assert_lost_lock_preserves_child_contention(false);
}

#[cfg(unix)]
#[test]
fn lost_lock_name_cannot_allow_another_process_to_recover_live_data() {
    assert_lost_lock_preserves_child_contention(true);
}

#[cfg(unix)]
fn assert_lost_lock_preserves_child_contention(recovery: bool) {
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("first owner");
    let saved = lease.root().join("keep");
    fs::write(&saved, b"live profile").expect("live bytes");
    let project_root = root.join(project.to_string());
    fs::remove_file(project_root.join(format!(".{person}.lock"))).expect("lost lock name");
    if recovery {
        fs::write(project_root.join(format!(".{person}.delete")), b"").expect("pending removal");
    }
    let child = Command::new(std::env::current_exe().expect("test executable"))
        .args(["--ignored", "--exact", "profile_child", "--nocapture"])
        .env("AVANDAR_PROFILE_TEST_ROOT", &root)
        .output()
        .expect("competing process");
    assert!(child.status.success());
    assert!(
        String::from_utf8_lossy(&child.stdout).contains("profile_in_use"),
        "the live directory remains exclusively owned after lock-name loss"
    );
    assert_eq!(
        fs::read(&saved).expect("retained live data"),
        b"live profile"
    );
    let error = lease
        .account_path()
        .expect_err("lost lock refuses continued use");
    assert_eq!(error.code, HostErrorCode::ProfileLeaseLost);
    assert!(!error.retryable);
    assert!(error.details.is_empty());
    lease.close();
    let reopened = Profile::open(&root, project, person).expect("released owner can recover");
    assert_eq!(reopened.root().join("keep").exists(), !recovery);
}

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
    host.with_state(HostState::close_parts).expect("close");
    Profile::open(&root, project, person)
        .expect("close releases ownership")
        .close();
}

#[test]
fn a_live_profile_cannot_be_deleted_by_another_open() {
    let temp = TempDir::new().expect("create fixture");
    let root = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    fs::create_dir_all(lease.root()).expect("fixture directory");
    fs::write(lease.root().join("keep"), b"private fixture").expect("fixture bytes");
    fs::write(
        root.join(project.to_string())
            .join(format!(".{person}.delete")),
        b"",
    )
    .expect("pending marker");
    assert!(Profile::open(&root, project, person).is_err());
    assert!(lease.root().join("keep").exists());
}

#[test]
fn accented_names_and_spaces_reopen_and_explicit_deletion_removes_data() {
    let temp = TempDir::new().expect("create fixture");
    let root = temp
        .path()
        .canonicalize()
        .expect("canonical fixture")
        .join("données privées");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    fs::create_dir_all(lease.root()).expect("fixture directory");
    fs::write(lease.root().join("keep"), b"complete").expect("fixture bytes");
    lease.close();
    let reopened = Profile::open(&root, project, person).expect("reopen");
    assert_eq!(
        fs::read(reopened.root().join("keep")).expect("saved data"),
        b"complete"
    );
    let path = reopened.root().to_owned();
    reopened.request_delete().expect("delete");
    assert!(!path.exists());
}

#[cfg(unix)]
#[test]
fn profile_directories_are_owner_only_and_links_are_refused() {
    use std::os::unix::fs::{PermissionsExt, symlink};
    let temp = TempDir::new().expect("create fixture");
    let root = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    assert_eq!(
        fs::metadata(lease.root())
            .expect("directory")
            .permissions()
            .mode()
            & 0o777,
        0o700
    );
    lease.close();
    let other = TempDir::new().expect("other root");
    let linked = root.join("linked");
    symlink(other.path(), &linked).expect("fixture link");
    assert!(Profile::open(&linked, project, person).is_err());
    assert!(Profile::open(&root.join("../escape"), project, person).is_err());
}

use avandar_desktop::host::{
    CallerContext, CloseReason, HostError, HostErrorCode, HostRequest, ManagedHost, Part,
    PartState, PartTransition, TrustedOriginPolicy,
};
use avandar_desktop::window::{PartLauncher, build_host_state};
use std::sync::{Arc, Condvar, Mutex, mpsc};
use std::time::{Duration, Instant};

struct DelayedLauncher {
    startup: bool,
    gate: (Mutex<bool>, Condvar),
    waiting: std::sync::atomic::AtomicBool,
}

impl DelayedLauncher {
    fn release(&self) {
        *self.gate.0.lock().expect("gate") = true;
        self.gate.1.notify_all();
    }

    fn wait(&self) {
        self.waiting
            .store(true, std::sync::atomic::Ordering::SeqCst);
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
    let launcher = Arc::new(DelayedLauncher {
        startup: true,
        gate: (Mutex::new(false), Condvar::new()),
        waiting: std::sync::atomic::AtomicBool::new(false),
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
    assert_responsive_while_waiting(&host, &launcher);
    launcher.release();
}

#[test]
fn scheduling_retry_releases_host_lock_during_a_delayed_launch() {
    let launcher = Arc::new(DelayedLauncher {
        startup: false,
        gate: (Mutex::new(false), Condvar::new()),
        waiting: std::sync::atomic::AtomicBool::new(false),
    });
    let host = Arc::new(ManagedHost::new(build_host_state(
        Arc::clone(&launcher),
        TrustedOriginPolicy::for_runtime(None, false, true),
    )));
    let deadline = Instant::now() + Duration::from_secs(2);
    while host
        .with_state(|state| Ok(state.snapshot().parts.database))
        .expect("snapshot")
        != PartState::Failed
    {
        assert!(Instant::now() < deadline, "initial failure must settle");
        std::thread::sleep(Duration::from_millis(1));
    }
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
    assert_responsive_while_waiting(&host, &launcher);
    launcher.release();
}

fn assert_responsive_while_waiting(host: &ManagedHost, launcher: &DelayedLauncher) {
    let deadline = Instant::now() + Duration::from_secs(2);
    while !launcher.waiting.load(std::sync::atomic::Ordering::SeqCst) {
        assert!(Instant::now() < deadline, "native work must enter the gate");
        std::thread::yield_now();
    }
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
fn preferences_keep_only_locale_and_panel_sizes_and_refuse_lost_ownership() {
    use avandar_desktop::settings::{Preferences, load_preferences, save_preferences};
    let temp = TempDir::new().expect("create fixture");
    let root = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    let preferences = Preferences {
        locale: "fr".into(),
        panel_sizes: std::collections::BTreeMap::from([("sidebar".into(), 280)]),
    };
    save_preferences(&lease, &preferences).expect("save preferences");
    assert_eq!(
        load_preferences(&lease).expect("read preferences"),
        Some(preferences)
    );
    assert!(
        serde_json::from_str::<Preferences>(
            r#"{"locale":"fr","panel_sizes":{},"access_token":"private"}"#
        )
        .is_err()
    );
    let lock_path = root
        .join(project.to_string())
        .join(format!(".{person}.lock"));
    #[cfg(unix)]
    {
        fs::remove_file(&lock_path).expect("simulate lost lock identity");
        assert_eq!(
            lease
                .request_delete()
                .expect_err("lost ownership cannot delete")
                .code,
            HostErrorCode::ProfileLeaseLost
        );
    }
    #[cfg(windows)]
    {
        assert!(
            fs::remove_file(&lock_path).is_err(),
            "live lock name cannot be replaced"
        );
        lease
            .ensure_active()
            .expect("protected lock remains active");
        let child = Command::new(std::env::current_exe().expect("test executable"))
            .args(["--ignored", "--exact", "profile_child", "--nocapture"])
            .env("AVANDAR_PROFILE_TEST_ROOT", &root)
            .output()
            .expect("competing process");
        assert!(child.status.success());
        assert!(String::from_utf8_lossy(&child.stdout).contains("profile_in_use"));
    }
    assert!(
        root.join(project.to_string())
            .join(person.to_string())
            .join("preferences.json")
            .exists()
    );
}

#[test]
fn storage_layout_is_isolated_by_application_project_person_and_workspace() {
    let temp = TempDir::new().expect("create fixture");
    let base = temp.path().canonicalize().expect("canonical fixture");
    let configs = application_configs();
    let production = Profile::app_root(&base, &configs[0].0);
    let development = Profile::app_root(&base, &configs[1].0);
    let test = Profile::app_root(&base, &configs[2].0);
    assert_ne!(production, development);
    assert_ne!(production, test);
    assert_ne!(development, test);
    let (project, person) = ids();
    let lease = Profile::open(&test, project, person).expect("open test profile");
    assert_eq!(
        lease.root(),
        test.join(project.to_string()).join(person.to_string())
    );
    assert_eq!(
        lease.account_path().expect("account"),
        lease.root().join("account.sqlite")
    );
    assert_eq!(
        lease.workspace_path(Uuid::from_u128(5)).expect("workspace"),
        lease
            .root()
            .join("workspaces/00000000-0000-0000-0000-000000000005/data.sqlite")
    );
    assert!(Profile::open(&test, Uuid::nil(), person).is_err());
}

fn application_configs() -> Vec<(tauri::Config, &'static str)> {
    let production: tauri::Config =
        serde_json::from_str(include_str!("../tauri.conf.json")).expect("installed config");
    let development_overlay: serde_json::Value =
        serde_json::from_str(include_str!("../tauri.dev.conf.json")).expect("development config");
    let mut development = production.clone();
    development.identifier = development_overlay["identifier"]
        .as_str()
        .expect("development identifier")
        .into();
    let mut driver = production.clone();
    driver.identifier = format!("{}.test", production.identifier);
    let mut crash_driver = production.clone();
    crash_driver.identifier = format!("{}.test.crash", production.identifier);
    vec![
        (production, "com.avandarlabs.desktop"),
        (development, "com.avandarlabs.desktop.dev"),
        (driver, "com.avandarlabs.desktop.test"),
        (crash_driver, "com.avandarlabs.desktop.test.crash"),
    ]
}

#[test]
fn configured_app_roots_remain_distinct_without_opening_signed_out_profiles() {
    let temp = TempDir::new().expect("create fixture");
    let base = temp.path().canonicalize().expect("canonical fixture");
    let mut roots = std::collections::HashSet::new();
    for (config, identifier) in application_configs() {
        let root = Profile::app_root(&base, &config);
        let expected = base.join(identifier);
        #[cfg(target_os = "macos")]
        let expected = expected.join("profiles.noindex");
        assert_eq!(root, expected);
        assert!(
            roots.insert(root.clone()),
            "each application has its own root"
        );
        assert!(
            !root.exists(),
            "resolving a signed-out root must not create it"
        );
    }
    assert_eq!(fs::read_dir(&base).expect("fixture directory").count(), 0);
}

#[cfg(target_os = "macos")]
#[test]
fn profile_is_excluded_from_system_backup_and_search() {
    let temp = TempDir::new().expect("create fixture");
    let base = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    for (config, identifier) in application_configs() {
        let root = Profile::app_root(&base, &config);
        let lease = Profile::open(&root, project, person).expect("open");
        assert_eq!(
            lease.root(),
            base.join(identifier)
                .join("profiles.noindex")
                .join(project.to_string())
                .join(person.to_string())
        );
        assert!(lease.root().is_dir());
        let result = Command::new("/usr/bin/tmutil")
            .arg("isexcluded")
            .arg(lease.root())
            .output()
            .expect("query backup exclusion");
        assert!(result.status.success());
        assert!(String::from_utf8_lossy(&result.stdout).starts_with("[Excluded]"));
    }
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

#[cfg(unix)]
#[test]
fn blocked_deletion_retains_its_marker_and_finishes_on_next_open() {
    use std::os::unix::fs::PermissionsExt;
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    let blocked = lease.root().join("blocked");
    fs::create_dir(&blocked).expect("blocked directory");
    fs::write(blocked.join("old-data"), b"private fixture").expect("old bytes");
    fs::set_permissions(&blocked, fs::Permissions::from_mode(0o500)).expect("hold removal");
    let failure = lease
        .request_delete()
        .expect_err("cannot remove held contents");
    assert_eq!(failure.code, HostErrorCode::StorageUnavailable);
    let marker = root
        .join(project.to_string())
        .join(format!(".{person}.delete"));
    assert!(marker.is_file());
    fs::set_permissions(&blocked, fs::Permissions::from_mode(0o700)).expect("release removal");
    let reopened = Profile::open(&root, project, person).expect("recover pending deletion");
    assert!(!reopened.root().join("blocked").exists());
    assert!(!marker.exists());
}

#[cfg(windows)]
#[test]
fn windows_locked_file_deletion_finishes_after_the_handle_is_released() {
    use std::os::windows::fs::OpenOptionsExt;
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    let path = lease.root().join("held");
    let held = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .share_mode(0)
        .open(&path)
        .expect("held file");
    assert_eq!(
        lease
            .request_delete()
            .expect_err("locked contents defer removal")
            .code,
        HostErrorCode::StorageUnavailable
    );
    assert!(
        root.join(project.to_string())
            .join(format!(".{person}.delete"))
            .exists()
    );
    drop(held);
    Profile::open(&root, project, person)
        .expect("finish pending removal")
        .close();
    assert!(!path.exists());
}

#[cfg(windows)]
#[test]
fn windows_profile_has_only_the_current_account_access_and_no_indexing() {
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    let script = "$a=Get-Acl -LiteralPath $env:AVANDAR_PROFILE_TEST_ROOT; $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User; $rules=$a.GetAccessRules($true,$true,[System.Security.Principal.SecurityIdentifier]); $ok=$a.AreAccessRulesProtected -and $rules.Count -eq 1 -and $rules[0].IdentityReference -eq $sid -and $rules[0].AccessControlType -eq 'Allow' -and (($rules[0].FileSystemRights -band [System.Security.AccessControl.FileSystemRights]::FullControl) -eq [System.Security.AccessControl.FileSystemRights]::FullControl) -and (([System.IO.File]::GetAttributes($env:AVANDAR_PROFILE_TEST_ROOT) -band [System.IO.FileAttributes]::NotContentIndexed) -ne 0); if($ok){exit 0}else{exit 1}";
    let result = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .env("AVANDAR_PROFILE_TEST_ROOT", lease.root())
        .output()
        .expect("query ACL");
    assert!(
        result.status.success(),
        "only the current account may access the profile"
    );
}

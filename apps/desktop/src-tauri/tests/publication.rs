//! Filesystem publication faults and native lifecycle observation.
#[cfg(debug_assertions)]
use avandar_desktop::files::PublishBoundary;
use avandar_desktop::files::{self, Digest, FileId};
use avandar_desktop::host::HostErrorCode;
use avandar_desktop::profile::{Lease, Profile};
use avandar_desktop::signals::{SignalBus, SignalKind};
use std::fs;
#[cfg(debug_assertions)]
use std::io;
use std::io::Write;
use std::sync::Arc;
use tempfile::TempDir;
use uuid::Uuid;
const WORKSPACE: Uuid = Uuid::from_u128(3);
const BYTES: &[u8] = b"complete private fixture";
fn fixture() -> (TempDir, Lease) {
    let temp = TempDir::new().expect("fixture");
    let root = temp
        .path()
        .canonicalize()
        .expect("canonical fixture")
        .join("José space");
    let lease = Profile::open(&root, Uuid::from_u128(1), Uuid::from_u128(2)).expect("lease");
    (temp, lease)
}
fn path(lease: &Lease, id: FileId) -> std::path::PathBuf {
    lease
        .root()
        .join("workspaces")
        .join(WORKSPACE.to_string())
        .join(id.name())
}
#[cfg(debug_assertions)]
#[test]
fn each_interrupted_publish_has_only_old_or_complete_bytes() {
    let results = [
        PublishBoundary::BeforeVerify,
        PublishBoundary::Verified,
        PublishBoundary::FileSynced,
        PublishBoundary::Renamed,
        PublishBoundary::DirectorySynced,
    ]
    .map(|boundary| {
        let (_temp, lease) = fixture();
        let mut staged = files::stage(&lease, WORKSPACE).expect("stage");
        let id = staged.id();
        staged.write_all(BYTES).expect("write");
        let result = files::publish_with_fault(
            staged,
            BYTES.len() as u64,
            Digest::of(BYTES),
            boundary,
            io::ErrorKind::Interrupted,
        );
        let visible = fs::read(path(&lease, id)).ok();
        let expected_visible = matches!(
            boundary,
            PublishBoundary::Renamed | PublishBoundary::DirectorySynced
        );
        result.is_err()
            && visible.as_deref().is_none_or(|bytes| bytes == BYTES)
            && visible.is_some() == expected_visible
    });
    assert!(
        results.into_iter().all(|valid| valid),
        "every named interruption must be reached and leave only complete bytes or no file"
    );
}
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
fn complete_publication_preserves_existing_names_and_delete_is_retryable() {
    let (_temp, lease) = fixture();
    let mut staged = files::stage(&lease, WORKSPACE).expect("stage");
    staged.write_all(BYTES).expect("write");
    let id = files::publish(staged, BYTES.len() as u64, Digest::of(BYTES)).expect("publish");
    assert_eq!(fs::read(path(&lease, id)).expect("published"), BYTES);
    files::remove(&lease, id).expect("remove");
    files::remove(&lease, id).expect("retry remove");
    let mut staged = files::stage(&lease, WORKSPACE).expect("stage collision");
    let id = staged.id();
    fs::write(path(&lease, id), b"old complete").expect("existing immutable");
    staged.write_all(BYTES).expect("write");
    assert!(files::publish(staged, BYTES.len() as u64, Digest::of(BYTES)).is_err());
    assert_eq!(
        fs::read(path(&lease, id)).expect("old remains"),
        b"old complete"
    );
    let blob = path(&lease, id);
    let mut entries = fs::read_dir(blob.parent().expect("workspace")).expect("entries");
    assert_eq!(entries.next().expect("blob").expect("file").path(), blob);
    assert!(entries.next().is_none(), "collision left staging behind");
}
#[test]
fn wrong_length_or_digest_never_publish_a_file() {
    let (_temp, lease) = fixture();
    for (len, digest) in [
        (1, Digest::of(BYTES)),
        (BYTES.len() as u64, Digest::of(b"wrong")),
    ] {
        let mut staged = files::stage(&lease, WORKSPACE).expect("stage");
        let id = staged.id();
        staged.write_all(BYTES).expect("write");
        assert!(files::publish(staged, len, digest).is_err());
        assert!(!path(&lease, id).exists());
    }
    assert!(files::free_bytes(&lease).expect("available bytes") > 0);
}

#[cfg(debug_assertions)]
#[test]
fn insufficient_space_before_rename_never_publishes_a_file() {
    let (_temp, lease) = fixture();
    let mut staged = files::stage(&lease, WORKSPACE).expect("stage");
    let id = staged.id();
    staged.write_all(BYTES).expect("write");
    let error = files::publish_with_fault(
        staged,
        BYTES.len() as u64,
        Digest::of(BYTES),
        PublishBoundary::FileSynced,
        io::ErrorKind::StorageFull,
    )
    .expect_err("full volume");
    assert_eq!(error.code, HostErrorCode::InsufficientSpace);
    assert!(!path(&lease, id).exists());
}
#[test]
fn opaque_identifiers_refuse_paths_and_symlink_workspaces() {
    let (_temp, lease) = fixture();
    for invalid in [
        "../escape",
        "/tmp/escape",
        "a/b",
        "",
        "00000000-0000-0000-0000-000000000000",
    ] {
        assert!(FileId::parse(WORKSPACE, invalid).is_err());
    }
    assert!(files::stage(&lease, Uuid::nil()).is_err());
    #[cfg(unix)]
    {
        let outside = TempDir::new().expect("outside");
        std::os::unix::fs::symlink(
            outside.path(),
            lease.root().join("workspaces").join(WORKSPACE.to_string()),
        )
        .expect("symlink");
        assert!(files::stage(&lease, WORKSPACE).is_err());
    }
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
    use avandar_desktop::window::startup::LaunchedPart;
    use avandar_desktop::window::{ManagedWindowState, PartLauncher, build_host_state};
    use std::sync::Mutex;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::{Duration, Instant};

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
    let host = ManagedHost::new(build_host_state(
        Arc::new(OwnedLauncher(Mutex::new(Some(lease)))),
        TrustedOriginPolicy::for_runtime(None, false, false),
    ));
    let deadline = Instant::now() + Duration::from_secs(2);
    while host
        .with_state(|state| Ok(state.snapshot().parts.database))
        .expect("snapshot")
        != PartState::Ready
    {
        assert!(Instant::now() < deadline, "resource startup");
        std::thread::yield_now();
    }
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
#[ignore = "requires an explicitly provisioned disposable volume at most 128 MiB"]
fn a_real_full_disposable_volume_never_publishes() {
    let mount = std::env::var_os("AVANDAR_DISPOSABLE_TEST_VOLUME")
        .expect("explicit disposable-volume path");
    let mount = std::path::Path::new(&mount)
        .canonicalize()
        .expect("mounted test volume");
    let total = fs2::total_space(&mount).expect("volume capacity");
    assert!(
        (1024 * 1024..=128 * 1024 * 1024).contains(&total),
        "refusing to fill a general or oversized volume"
    );
    let owned = tempfile::tempdir_in(mount).expect("owned volume fixture");
    let lease = Profile::open(owned.path(), Uuid::from_u128(1), Uuid::from_u128(2)).expect("lease");
    let mut staged = files::stage(&lease, WORKSPACE).expect("reserve stage before filling");
    let id = staged.id();
    // A failed write on another descriptor need not exhaust this file's
    // allocation. Exercise ordinary staged writes, bounded by the volume size.
    let chunk = vec![0_u8; 65536];
    let error = (0..=total / 65536)
        .find_map(|_| staged.write_bytes(&chunk).err())
        .expect("staging must exhaust the disposable volume");
    assert_eq!(error.code, HostErrorCode::InsufficientSpace);
    assert!(!path(&lease, id).exists());
    drop(staged);
}

#[test]
fn a_blocked_close_task_cannot_prevent_resource_shutdown() {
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

//! Which of the profile's receivers still hear signals.

use std::sync::Arc;

use avandar_desktop::host::HostErrorCode;
use avandar_desktop::profile::Profile;
use avandar_desktop::signals::{SignalBus, SignalKind};
use uuid::Uuid;

/// Any person: only the profile's lock file matters here.
const PERSON: Uuid = Uuid::from_u128(7);

#[cfg(unix)]
#[test]
fn a_signal_needs_no_proof_of_ownership_but_the_profile_does() {
    let folder = tempfile::TempDir::new().expect("folder");
    let root = folder.path().canonicalize().expect("root").join("profiles");
    let project = Uuid::from_u128(1);
    let lease = Arc::new(Profile::open(&root, project, PERSON).expect("profile"));
    let bus = SignalBus::default();
    let receiver = bus.subscribe_for_lease(&lease);
    std::fs::remove_file(
        root.join(project.to_string())
            .join(format!(".{PERSON}.lock")),
    )
    .expect("removed lock file");
    for kind in [
        SignalKind::Wake,
        SignalKind::BeforeClose,
        SignalKind::BeforeUpdate,
    ] {
        bus.record_now(kind);
    }
    assert_eq!(
        receiver
            .try_iter()
            .map(|signal| (signal.seq, signal.kind))
            .collect::<Vec<_>>(),
        [
            (1, SignalKind::Wake),
            (2, SignalKind::BeforeClose),
            (3, SignalKind::BeforeUpdate),
        ]
    );
    assert_eq!(
        lease.account_path().err().map(|error| error.code),
        Some(HostErrorCode::ProfileLeaseLost)
    );
}

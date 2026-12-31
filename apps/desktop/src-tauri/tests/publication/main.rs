//! Filesystem publication fault and durability checks.

mod lifecycle;

#[cfg(debug_assertions)]
use avandar_desktop::files::PublishBoundary;
use avandar_desktop::files::{self, Digest, FileId, WorkspaceId};
use avandar_desktop::host::HostErrorCode;
use avandar_desktop::profile::{Lease, Profile};
use std::fs;
#[cfg(debug_assertions)]
use std::io;
use std::io::Write;
use tempfile::TempDir;
use uuid::Uuid;
const WORKSPACE: Uuid = Uuid::from_u128(3);

fn workspace() -> WorkspaceId {
    WorkspaceId::try_from(WORKSPACE).expect("workspace fixture")
}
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
fn interruptions_leave_no_publication_before_rename_and_complete_bytes_afterward() {
    for boundary in [
        PublishBoundary::BeforeVerify,
        PublishBoundary::Verified,
        PublishBoundary::FileSynced,
        PublishBoundary::Renamed,
        PublishBoundary::DirectorySynced,
    ] {
        let (_temp, lease) = fixture();
        let mut staged = files::stage(&lease, workspace()).expect("stage");
        let id = staged.id();
        staged.write_all(BYTES).expect("write");
        let result = files::publish_with_fault(
            staged,
            BYTES.len() as u64,
            Digest::of(BYTES),
            boundary,
            io::ErrorKind::Interrupted,
        );
        assert!(result.is_err(), "fault at {boundary:?} must be reached");
        let visible = fs::read(path(&lease, id));
        match boundary {
            PublishBoundary::Renamed | PublishBoundary::DirectorySynced => {
                assert_eq!(visible.expect("published contents"), BYTES, "{boundary:?}");
            }
            PublishBoundary::BeforeVerify
            | PublishBoundary::Verified
            | PublishBoundary::FileSynced => {
                assert_eq!(
                    visible.expect_err("no publication before rename").kind(),
                    io::ErrorKind::NotFound,
                    "{boundary:?}"
                );
            }
        }
    }
}
#[test]
fn complete_publication_preserves_existing_names_and_delete_is_retryable() {
    let (_temp, lease) = fixture();
    let mut staged = files::stage(&lease, workspace()).expect("stage");
    staged.write_all(BYTES).expect("write");
    let id = files::publish(staged, BYTES.len() as u64, Digest::of(BYTES)).expect("publish");
    assert_eq!(fs::read(path(&lease, id)).expect("published"), BYTES);
    files::remove(&lease, id).expect("remove");
    files::remove(&lease, id).expect("retry remove");
    let mut staged = files::stage(&lease, workspace()).expect("stage collision");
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
        let mut staged = files::stage(&lease, workspace()).expect("stage");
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
    let mut staged = files::stage(&lease, workspace()).expect("stage");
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
    for invalid in [
        "../escape",
        "/tmp/escape",
        "a/b",
        "",
        "00000000-0000-0000-0000-000000000000",
    ] {
        assert!(FileId::parse(workspace(), invalid).is_err());
    }
    assert!(WorkspaceId::try_from(Uuid::nil()).is_err());
    #[cfg(unix)]
    {
        let (_temp, lease) = fixture();
        let outside = TempDir::new().expect("outside");
        std::os::unix::fs::symlink(
            outside.path(),
            lease.root().join("workspaces").join(WORKSPACE.to_string()),
        )
        .expect("symlink");
        assert!(files::stage(&lease, workspace()).is_err());
    }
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
    let mut staged = files::stage(&lease, workspace()).expect("reserve stage before filling");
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

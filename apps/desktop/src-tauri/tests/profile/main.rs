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

mod lifecycle;
mod settings;
#[cfg(unix)]
mod signals;
#[cfg(windows)]
mod windows;

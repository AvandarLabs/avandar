//! Deterministic recovery interleavings at the validated deletion-marker boundary.

use std::sync::mpsc;
use std::time::Duration;

use super::*;
use tempfile::TempDir;

#[test]
fn absent_profile_recovery_cannot_remove_a_new_owners_data() {
    assert_new_owner_survives_recovery(false);
}

#[test]
fn existing_profile_recovery_cannot_remove_a_replacement_identity() {
    assert_new_owner_survives_recovery(true);
}

fn assert_new_owner_survives_recovery(existing_profile: bool) {
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let project = Uuid::from_u128(1);
    let person = Uuid::from_u128(2);
    let project_root = root.join(project.to_string());
    let profile_root = project_root.join(person.to_string());
    let archived_root = project_root.join("previous-profile");
    ensure_private_directory(&project_root).expect("provision parent");
    if existing_profile {
        let lease = Profile::open(&root, project, person).expect("previous profile");
        fs::write(lease.root().join("previous-data"), b"previous bytes").expect("previous bytes");
        lease.close();
    }
    let marker = project_root.join(format!(".{person}.delete"));
    fs::write(&marker, b"").expect("valid interrupted deletion marker");
    let (validated_tx, validated_rx) = mpsc::channel();
    let (resume_tx, resume_rx) = mpsc::channel();
    let recovery_root = root.clone();
    let recovering = std::thread::spawn(move || {
        Profile::open_with_recovery(&recovery_root, project, person, || {
            validated_tx.send(()).expect("validated marker");
            resume_rx
                .recv_timeout(Duration::from_secs(10))
                .expect("resume recovery");
        })
    });
    validated_rx
        .recv_timeout(Duration::from_secs(2))
        .expect("recovery paused after validation");
    if existing_profile {
        fs::rename(&profile_root, &archived_root).expect("move observed directory identity");
    }
    assert!(
        !profile_root.exists(),
        "second opener observes no old profile"
    );
    fs::remove_file(project_root.join(format!(".{person}.lock"))).expect("lost external lock name");
    let current =
        Profile::open(&root, project, person).expect("new owner recovers interrupted marker");
    let saved = current.root().join("new-data");
    fs::write(&saved, b"new owner's bytes").expect("new owner's data");
    assert!(!marker.exists(), "new owner cleaned the old marker");
    resume_tx.send(()).expect("resume older recovery");
    let result = recovering.join().expect("recovery worker");
    assert_eq!(fs::read(&saved).ok(), Some(b"new owner's bytes".to_vec()));
    current
        .ensure_active()
        .expect("new owner retains its live lease");
    current
        .account_path()
        .expect("new owner still has native storage access");
    let error = result
        .err()
        .expect("older recovery cannot acquire the new live profile");
    assert!(error.details.is_empty(), "recovery error remains private");
    if existing_profile {
        assert_eq!(error.code, HostErrorCode::ProfileLeaseLost);
        assert!(!error.retryable);
        assert_eq!(
            fs::read(archived_root.join("previous-data")).expect("old identity retained"),
            b"previous bytes"
        );
    }
    assert_eq!(
        Profile::open(&root, project, person)
            .err()
            .expect("current owner remains exclusive")
            .code,
        HostErrorCode::ProfileInUse
    );
    current.close();
    Profile::open(&root, project, person)
        .expect("reopen current data after release")
        .close();
    assert_eq!(
        fs::read(saved).expect("new data remains durable"),
        b"new owner's bytes"
    );
}

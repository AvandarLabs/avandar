//! Deterministic recovery interleavings during deletion.

use std::fs;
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

#[test]
fn a_second_opener_is_refused_after_recovery_captures_the_current_directory() {
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let project = Uuid::from_u128(1);
    let person = Uuid::from_u128(2);
    let project_root = root.join(project.to_string());
    let previous = Profile::open(&root, project, person).expect("previous profile");
    let profile_root = previous.root().to_owned();
    fs::write(profile_root.join("previous-data"), b"previous bytes").expect("previous bytes");
    previous.close();
    let archived = project_root.join("previous-profile");
    let marker = project_root.join(format!(".{person}.delete"));
    fs::write(&marker, b"").expect("interrupted deletion marker");

    let mut contender = None;
    let recovery = Profile::open_with_recovery(
        &root,
        project,
        person,
        || {},
        || {
            fs::rename(&profile_root, &archived).expect("move the captured directory");
            fs::remove_file(project_root.join(format!(".{person}.lock"))).expect("lost lock name");
            let attempt = Profile::open(&root, project, person);
            if let Ok(owner) = &attempt {
                fs::write(owner.root().join("new-data"), b"new bytes").expect("new owner's bytes");
            }
            contender = Some(attempt);
        },
    );

    let attempt = contender.expect("recovery reached the directory identity check");
    if let Ok(owner) = &attempt {
        assert_eq!(
            fs::read(owner.root().join("new-data")).ok(),
            Some(b"new bytes".to_vec())
        );
    }
    let busy = attempt
        .err()
        .expect("the recovery guard excludes a new owner");
    assert_eq!(busy.code, HostErrorCode::ProfileInUse);
    assert!(busy.retryable && busy.details.is_empty());
    let lost = recovery.err().expect("lost lock prevents deletion");
    assert_eq!(lost.code, HostErrorCode::ProfileLeaseLost);
    assert!(!lost.retryable && lost.details.is_empty());
    assert_eq!(
        fs::read(archived.join("previous-data")).expect("retained data"),
        b"previous bytes"
    );
    assert!(marker.is_file());
    Profile::open(&root, project, person)
        .expect("recover after release")
        .close();
    assert!(!marker.exists());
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
        Profile::open_with_recovery(
            &recovery_root,
            project,
            person,
            || {
                validated_tx.send(()).expect("validated marker");
                resume_rx
                    .recv_timeout(Duration::from_secs(10))
                    .expect("resume recovery");
            },
            || {},
        )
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

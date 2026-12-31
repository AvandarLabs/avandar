//! Clearing and removing records, and what a damaged file does to both.

use std::fs;
use std::time::{Duration, Instant};

use rusqlite::Connection;
use serde_json::json;
use sync_core::{LocalRecordError, LocalRecords};

use super::{
    CONSENT, Computer, PERSON_A, PERSON_B, WORKSPACE_ONE, WORKSPACE_TWO, is_on_disk, list_keys,
    open_synced_store, scope,
};

#[test]
fn clearing_a_log_reaches_every_file_of_one_person_and_no_other_record() {
    let computer = Computer::new();
    computer.seed_log(PERSON_A);
    computer.seed_log(PERSON_B);
    let records = computer.open(PERSON_A);
    records
        .write(
            &scope(PERSON_A, Some(WORKSPACE_ONE)),
            "Thread/1",
            &json!({}),
        )
        .expect("write another model");

    records
        .remove_all(&scope(PERSON_A, None), CONSENT)
        .expect("clear log");

    assert_eq!(
        list_keys(&records, &scope(PERSON_A, None), ""),
        ["Thread/1"]
    );
    assert_eq!(
        list_keys(&computer.open(PERSON_B), &scope(PERSON_B, None), CONSENT).len(),
        3
    );
}

#[test]
fn removed_records_leave_no_text_on_disk() {
    let computer = Computer::new();
    let profile = computer.profile(PERSON_A);
    let file = profile.workspace_files[&WORKSPACE_ONE].clone();
    // The synced store keeps the same file open, so closing a connection does
    // not tidy up.
    let _core = open_synced_store(&file, PERSON_A);
    let records = LocalRecords::open(profile);
    let in_workspace = scope(PERSON_A, Some(WORKSPACE_ONE));
    let secret = "approved wording ".repeat(500);
    records
        .write(&in_workspace, "Thread/1", &json!({ "text": secret }))
        .expect("write");
    assert!(is_on_disk(&file, "approved wording"));

    records
        .remove_all(&scope(PERSON_A, None), "Thread/")
        .expect("clear");

    assert!(!is_on_disk(&file, "approved wording"));
}

#[test]
fn clearing_does_not_wait_for_a_reader_and_the_next_clear_empties_the_log() {
    let computer = Computer::new();
    let profile = computer.profile(PERSON_A);
    let file = profile.workspace_files[&WORKSPACE_ONE].clone();
    let records = LocalRecords::open(profile);
    let in_workspace = scope(PERSON_A, Some(WORKSPACE_ONE));
    records
        .write(
            &in_workspace,
            "Thread/1",
            &json!({ "text": "approved wording" }),
        )
        .expect("write");
    let reader = Connection::open(&file).expect("open reader");
    reader
        .execute_batch("BEGIN; SELECT count(*) FROM local_records;")
        .expect("start reading");

    let started = Instant::now();
    records.remove(&in_workspace, "Thread/1").expect("remove");

    // Other connections wait up to five seconds for a busy file.
    assert!(started.elapsed() < Duration::from_secs(4));
    assert_eq!(list_keys(&records, &in_workspace, ""), [""; 0]);
    assert!(
        is_on_disk(&file, "approved wording"),
        "the reader still needs the log"
    );

    reader.execute_batch("COMMIT").expect("stop reading");
    records.remove_all(&in_workspace, "").expect("clear");
    assert!(!is_on_disk(&file, "approved wording"));
}

#[test]
fn an_expired_record_is_removed_by_key_wherever_it_lives() {
    let computer = Computer::new();
    computer.seed_log(PERSON_A);
    let records = computer.open(PERSON_A);
    let everywhere = scope(PERSON_A, None);
    let key = format!("{CONSENT}2");

    records
        .remove(&scope(PERSON_A, Some(WORKSPACE_ONE)), &key)
        .expect("remove from a workspace that does not hold it");
    assert_eq!(
        records.read(&everywhere, &key).expect("read"),
        Some(json!({ "id": "2" }))
    );

    records.remove(&everywhere, &key).expect("remove");
    records.remove(&everywhere, &key).expect("remove again");

    assert_eq!(
        list_keys(&records, &everywhere, CONSENT),
        [format!("{CONSENT}1"), format!("{CONSENT}a")]
    );
}

#[test]
fn removing_a_workspace_folder_removes_its_records_for_good() {
    let computer = Computer::new();
    computer.seed_log(PERSON_A);
    let mut profile = computer.profile(PERSON_A);
    let records = LocalRecords::open(profile.clone());
    let removed = scope(PERSON_A, Some(WORKSPACE_ONE));
    let folder = computer.workspace_dir(PERSON_A, WORKSPACE_ONE);
    fs::remove_dir_all(&folder).expect("remove workspace folder");

    assert_eq!(
        list_keys(&records, &scope(PERSON_A, None), CONSENT),
        [format!("{CONSENT}2"), format!("{CONSENT}a")]
    );
    assert!(matches!(
        records.write(&removed, "Thread/late", &json!({})),
        Err(LocalRecordError::Storage(_))
    ));
    assert!(!folder.exists(), "a late write does not restore the folder");

    profile.workspace_files.remove(&WORKSPACE_ONE);
    let records = LocalRecords::open(profile);
    assert!(matches!(
        records.list(&removed, CONSENT),
        Err(LocalRecordError::UnknownWorkspace)
    ));
    assert!(matches!(
        records.write(&removed, "Thread/late", &json!({})),
        Err(LocalRecordError::UnknownWorkspace)
    ));
}

#[test]
fn a_damaged_file_is_an_error_and_does_not_stop_clearing_the_others() {
    let computer = Computer::new();
    computer.seed_log(PERSON_A);
    let damaged = computer.profile(PERSON_A).workspace_files[&WORKSPACE_ONE].clone();
    fs::write(&damaged, "not a database ".repeat(500)).expect("damage a file");
    let records = computer.open(PERSON_A);
    let everywhere = scope(PERSON_A, None);

    let error = records
        .list(&everywhere, CONSENT)
        .expect_err("a damaged file is not an empty one");
    assert!(matches!(error, LocalRecordError::Storage(_)));
    assert!(!error.to_string().contains("data.sqlite"));

    assert!(records.remove_all(&everywhere, CONSENT).is_err());
    assert_eq!(
        list_keys(&records, &scope(PERSON_A, Some(WORKSPACE_TWO)), CONSENT),
        [""; 0]
    );
}

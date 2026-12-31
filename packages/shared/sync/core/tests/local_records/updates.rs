//! Changing a record in place.

use std::thread;
use std::time::Duration;

use rusqlite::Connection;
use serde_json::json;
use sync_core::{LocalRecordError, LocalRecords};

use super::{Computer, PERSON_A, WORKSPACE_ONE, list_keys, scope};

#[test]
fn concurrent_updates_of_one_record_keep_every_change() {
    let computer = Computer::new();
    let records = computer.open(PERSON_A);
    let in_workspace = scope(PERSON_A, Some(WORKSPACE_ONE));
    let key = "Thread/1";
    records
        .write(&in_workspace, key, &json!({}))
        .expect("write");

    thread::scope(|threads| {
        for column in ["a", "b", "c", "d"] {
            let (records, in_workspace) = (&records, &in_workspace);
            threads.spawn(move || {
                records
                    .update(in_workspace, key, |current| {
                        let mut row = current.expect("current row");
                        row[column] = json!(true);
                        Some(row)
                    })
                    .expect("update");
            });
        }
    });

    assert_eq!(
        records.read(&in_workspace, key).expect("read"),
        Some(json!({ "a": true, "b": true, "c": true, "d": true }))
    );
}

#[test]
fn an_update_holds_the_write_lock_while_it_changes_the_value() {
    let computer = Computer::new();
    let profile = computer.profile(PERSON_A);
    let file = profile.workspace_files[&WORKSPACE_ONE].clone();
    let records = LocalRecords::open(profile);
    let in_workspace = scope(PERSON_A, Some(WORKSPACE_ONE));

    records
        .update(&in_workspace, "Thread/1", |current| {
            let other = Connection::open(&file).expect("open second writer");
            other.busy_timeout(Duration::ZERO).expect("refuse to wait");
            assert!(
                other.execute_batch("BEGIN IMMEDIATE").is_err(),
                "another connection must not write during an update"
            );
            current
        })
        .expect("update");
}

#[test]
fn a_write_replaces_a_value_that_is_not_valid_json() {
    let computer = Computer::new();
    let profile = computer.profile(PERSON_A);
    let file = profile.workspace_files[&WORKSPACE_ONE].clone();
    let records = LocalRecords::open(profile);
    let in_workspace = scope(PERSON_A, Some(WORKSPACE_ONE));
    records
        .write(&in_workspace, "Thread/1", &json!({}))
        .expect("write");
    Connection::open(&file)
        .expect("open raw connection")
        .execute("UPDATE local_records SET value = '{broken'", [])
        .expect("corrupt the value");
    assert!(matches!(
        records.read(&in_workspace, "Thread/1"),
        Err(LocalRecordError::CorruptRecord(_))
    ));
    assert!(matches!(
        records.update(&in_workspace, "Thread/1", |current| current),
        Err(LocalRecordError::CorruptRecord(_))
    ));

    records
        .write(&in_workspace, "Thread/1", &json!({ "text": "new" }))
        .expect("replace the corrupt value");

    assert_eq!(
        records.read(&in_workspace, "Thread/1").expect("read"),
        Some(json!({ "text": "new" }))
    );
}

#[test]
fn an_update_that_returns_nothing_leaves_the_record_alone() {
    let computer = Computer::new();
    let records = computer.open(PERSON_A);
    let in_workspace = scope(PERSON_A, Some(WORKSPACE_ONE));

    records
        .update(&in_workspace, "Thread/1", |current| current)
        .expect("update an absent record");

    assert_eq!(list_keys(&records, &in_workspace, ""), [""; 0]);
}

//! Records that stay on this computer: whose they are, where they live, and that nothing
//! sends them.

use std::cell::Cell;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

use rusqlite::Connection;
use serde_json::{Value, json};
use sync_core::{
    Catalog, Core, DeliveryError, Files, Host, LocalProfile, LocalRecordError, LocalRecords,
    LocalScope, Read, Route, StubFiles, SyncError, Transport, send_next,
};
use tempfile::TempDir;
use uuid::Uuid;

const PROJECT: &str = "project-1";
const PERSON_A: Uuid = Uuid::from_u128(0xaaaa);
const PERSON_B: Uuid = Uuid::from_u128(0xbbbb);
const WORKSPACE_ONE: Uuid = Uuid::from_u128(0x1111);
const WORKSPACE_TWO: Uuid = Uuid::from_u128(0x2222);
const CONSENT: &str = "ConsentAuditEntry/";

/// The profile folders of everybody who uses one computer.
struct Computer {
    root: TempDir,
}

impl Computer {
    fn new() -> Self {
        Self {
            root: TempDir::new().expect("tempdir"),
        }
    }

    fn workspace_dir(&self, person: Uuid, workspace: Uuid) -> PathBuf {
        self.root
            .path()
            .join(person.to_string())
            .join("workspaces")
            .join(workspace.to_string())
    }

    /// Creates the folders of a person with two workspaces and names their files.
    fn profile(&self, person: Uuid) -> LocalProfile {
        let workspace_files = [WORKSPACE_ONE, WORKSPACE_TWO]
            .into_iter()
            .map(|workspace| {
                let dir = self.workspace_dir(person, workspace);
                fs::create_dir_all(&dir).expect("create workspace folder");
                (workspace, dir.join("data.sqlite"))
            })
            .collect::<BTreeMap<_, _>>();
        LocalProfile {
            project: PROJECT.to_owned(),
            person,
            account_file: self
                .root
                .path()
                .join(person.to_string())
                .join("account.sqlite"),
            workspace_files,
        }
    }

    fn open(&self, person: Uuid) -> LocalRecords {
        LocalRecords::open(self.profile(person))
    }

    /// Writes one consent entry per file, `a` in the account file, `1` and `2` in the
    /// workspace files.
    fn seed_log(&self, person: Uuid) {
        let records = self.open(person);
        for (scope, id) in [
            (scope(person, None), "a"),
            (scope(person, Some(WORKSPACE_ONE)), "1"),
            (scope(person, Some(WORKSPACE_TWO)), "2"),
        ] {
            records
                .write(&scope, &format!("{CONSENT}{id}"), &json!({ "id": id }))
                .expect("seed consent entry");
        }
    }
}

fn scope(person: Uuid, workspace: Option<Uuid>) -> LocalScope {
    LocalScope {
        project: PROJECT.to_owned(),
        person: Some(person),
        workspace,
    }
}

fn list_keys(records: &LocalRecords, scope: &LocalScope, prefix: &str) -> Vec<String> {
    records
        .list(scope, prefix)
        .expect("list records")
        .into_iter()
        .map(|record| record.key)
        .collect()
}

/// Whether a `SQLite` file or its write-ahead log contains `text`.
fn is_on_disk(file: &Path, text: &str) -> bool {
    ["", "-wal"].iter().any(|suffix| {
        let mut path = file.as_os_str().to_owned();
        path.push(suffix);
        fs::read(PathBuf::from(path)).is_ok_and(|bytes| {
            bytes
                .windows(text.len())
                .any(|window| window == text.as_bytes())
        })
    })
}

fn open_synced_store(file: &Path, person: Uuid) -> Core {
    let bytes = include_bytes!("../../../../../shared/sync/catalog.gen.json");
    let catalog = Catalog::parse(bytes, WORKSPACE_ONE, person).expect("generated catalog");
    Core::open(file, catalog).expect("open synced store")
}

/// Counts requests and never delivers one.
#[derive(Default)]
struct TransportSpy {
    request_count: Cell<usize>,
}

impl Transport for TransportSpy {
    fn request(&self, _route: Route, _bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        self.request_count.set(self.request_count.get() + 1);
        Err(DeliveryError::never_sent("the spy has no server"))
    }
}

#[test]
fn a_local_write_never_reaches_the_queue() {
    let computer = Computer::new();
    let profile = computer.profile(PERSON_A);
    let mut core = open_synced_store(&profile.workspace_files[&WORKSPACE_ONE], PERSON_A);
    let transport = TransportSpy::default();
    let records = LocalRecords::open(profile);
    let in_workspace = scope(PERSON_A, Some(WORKSPACE_ONE));

    for scope in [&in_workspace, &scope(PERSON_A, None)] {
        records
            .write(scope, "Thread/1", &json!({ "text": "draft" }))
            .expect("write");
        records
            .write(scope, "Thread/1", &json!({ "text": "final" }))
            .expect("replace");
        records
            .write(scope, "Thread/2", &json!({}))
            .expect("write another");
        records.remove(scope, "Thread/2").expect("remove");
    }

    assert_eq!(
        records.read(&in_workspace, "Thread/1").expect("read"),
        Some(json!({ "text": "final" }))
    );
    let host: &dyn Host = &core;
    assert!(host.list_operations().expect("operations").is_empty());
    assert_eq!(host.status().expect("status").waiting_count, 0);
    assert_eq!(host.change_seq(), 0);
    assert!(host.changes_since(0).is_empty());
    assert!(matches!(
        host.read(Read::table("local_records")),
        Err(SyncError::UnknownTable { .. })
    ));
    send_next(&mut core, &transport).expect("nothing to send");
    assert_eq!(transport.request_count.get(), 0);
}

#[test]
fn changing_account_hides_the_previous_persons_rows() {
    let computer = Computer::new();
    computer.seed_log(PERSON_A);

    let other = computer.open(PERSON_B);

    assert_eq!(
        list_keys(&other, &scope(PERSON_B, None), ""),
        [""; 0],
        "a new person starts with nothing"
    );
    assert_eq!(
        list_keys(&other, &scope(PERSON_A, None), ""),
        [""; 0],
        "naming the previous person does not help"
    );
    assert_eq!(
        other
            .read(&scope(PERSON_A, None), &format!("{CONSENT}a"))
            .expect("read"),
        None
    );
    assert_eq!(
        list_keys(&computer.open(PERSON_A), &scope(PERSON_A, None), CONSENT).len(),
        3,
        "the previous person finds everything again"
    );
}

#[test]
fn a_scope_of_another_person_or_project_changes_nothing() {
    let computer = Computer::new();
    computer.seed_log(PERSON_A);
    let records = computer.open(PERSON_A);
    let key = format!("{CONSENT}a");
    let other_project = LocalScope {
        project: "project-2".to_owned(),
        ..scope(PERSON_A, None)
    };

    for foreign in [&scope(PERSON_B, None), &other_project] {
        assert_eq!(records.read(foreign, &key).expect("read"), None);
        assert_eq!(list_keys(&records, foreign, ""), [""; 0]);
        for refused in [
            records.write(foreign, &key, &json!({})),
            records.remove(foreign, &key),
            records.remove_all(foreign, CONSENT),
        ] {
            assert!(matches!(refused, Err(LocalRecordError::WrongPerson)));
        }
    }
    assert_eq!(
        list_keys(&records, &scope(PERSON_A, None), CONSENT).len(),
        3
    );
}

#[test]
fn nobody_signed_in_holds_nothing_and_saves_nothing() {
    let records = LocalRecords::signed_out();
    let nobody: LocalScope =
        serde_json::from_value(json!({ "project": PROJECT })).expect("scope without a person");
    assert_eq!(nobody.person, None);

    assert_eq!(records.read(&nobody, "Thread/1").expect("read"), None);
    assert_eq!(list_keys(&records, &nobody, ""), [""; 0]);
    for refused in [
        records.write(&nobody, "Thread/1", &json!({})),
        records.remove(&nobody, "Thread/1"),
        records.remove_all(&nobody, ""),
    ] {
        assert!(matches!(refused, Err(LocalRecordError::NoPerson)));
    }
}

#[test]
fn lists_one_workspace_or_every_file_by_literal_prefix_in_key_order() {
    let computer = Computer::new();
    let records = computer.open(PERSON_A);
    let everywhere = scope(PERSON_A, None);
    for (workspace, key) in [
        (Some(WORKSPACE_TWO), "Thread/a"),
        (None, "Thread/c"),
        (Some(WORKSPACE_ONE), "Thread/b"),
        (Some(WORKSPACE_ONE), "Thread_b"),
        (Some(WORKSPACE_ONE), "thread/b"),
    ] {
        records
            .write(&scope(PERSON_A, workspace), key, &json!(key))
            .expect("write");
    }

    assert_eq!(
        list_keys(&records, &everywhere, "Thread/"),
        ["Thread/a", "Thread/b", "Thread/c"]
    );
    assert_eq!(
        list_keys(&records, &scope(PERSON_A, Some(WORKSPACE_ONE)), "Thread/"),
        ["Thread/b"]
    );
    assert_eq!(list_keys(&records, &everywhere, "Thread_"), ["Thread_b"]);
    assert_eq!(list_keys(&records, &everywhere, "%"), [""; 0]);
}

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
    // The synced store keeps the same file open, so closing a connection does not tidy up.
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
fn records_survive_a_restart_and_share_a_file_with_the_synced_store() {
    let computer = Computer::new();
    computer.seed_log(PERSON_A);
    let profile = computer.profile(PERSON_A);
    let file = profile.workspace_files[&WORKSPACE_ONE].clone();

    drop(open_synced_store(&file, PERSON_A));
    let _core = open_synced_store(&file, PERSON_A);

    assert_eq!(
        LocalRecords::open(profile)
            .read(
                &scope(PERSON_A, Some(WORKSPACE_ONE)),
                &format!("{CONSENT}1")
            )
            .expect("read after restart"),
        Some(json!({ "id": "1" }))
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
fn byte_fields_hold_the_id_of_a_file_and_the_table_refuses_bytes() {
    let computer = Computer::new();
    let profile = computer.profile(PERSON_A);
    let file = profile.workspace_files[&WORKSPACE_ONE].clone();
    let records = LocalRecords::open(profile);
    let in_workspace = scope(PERSON_A, Some(WORKSPACE_ONE));
    let mut files = StubFiles::new(1024);
    let parquet = files
        .publish_complete(Uuid::new_v4(), b"PAR1 rows PAR1", "digest")
        .expect("store bytes");
    let row = json!({ "parquetData": parquet.file_id, "sourceBytes": Value::Null });

    records
        .write(&in_workspace, "LocalDataset/1", &row)
        .expect("write");

    assert_eq!(
        records.read(&in_workspace, "LocalDataset/1").expect("read"),
        Some(row)
    );
    assert!(!is_on_disk(&file, "PAR1"));
    let raw = Connection::open(&file).expect("open raw connection");
    assert!(
        raw.execute(
            "UPDATE local_records SET value = ?1",
            [b"PAR1 rows PAR1".as_slice()]
        )
        .is_err()
    );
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

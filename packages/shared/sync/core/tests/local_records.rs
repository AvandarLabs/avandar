//! Records that stay on this computer: whose they are, where they live, and
//! that nothing sends them.

#[path = "local_records/removal.rs"]
mod removal;

#[path = "local_records/updates.rs"]
mod updates;

use std::cell::Cell;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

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

    /// Creates the folders of a person with two workspaces and names their
    /// files.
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

    /// Writes one consent entry per file, `a` in the account file, `1` and `2`
    /// in the workspace files.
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
    Core::open(file, catalog.for_workspace()).expect("open synced store")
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
            records.update(foreign, &key, |current| current),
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
        records.update(&nobody, "Thread/1", |current| current),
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

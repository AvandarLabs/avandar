//! Snapshot pulls through the public core interface.

#[path = "support/comparison_server.rs"]
mod comparison_server;
#[path = "support/server_edits.rs"]
mod server_edits;

#[path = "pull/comparison.rs"]
mod comparison;

#[path = "pull/held_request.rs"]
mod held_request;

#[path = "pull/removal.rs"]
mod removal;

#[path = "pull/stores.rs"]
mod stores;

#[path = "pull/values.rs"]
mod values;

use std::path::PathBuf;

use serde_json::{Map, Value, json};
use sync_core::{
    Catalog, Change, ChangeEvent, Core, DeliveryError, Operation, OperationState, Read, Route, Row,
    SyncError, Transport, pull, send_next,
};
use tempfile::TempDir;
use uuid::Uuid;

use comparison_server::{ComparisonServer, ServerRows};

const WORKSPACE_ID: &str = "22222222-2222-4222-8222-222222222222";
const PERSON_ID: &str = "11111111-1111-4111-8111-111111111111";

fn uuid(raw: &str) -> Uuid {
    Uuid::parse_str(raw).expect("test UUID")
}

/// Stable row ID, so that a failure names the same row in every run.
fn id(number: u128) -> String {
    Uuid::from_u128(0x4000_0000_0000_0000_8000_0000_0000_0000 | number).to_string()
}

fn column(name: &str, column_type: &str, write_policy: &str) -> Value {
    json!({"name": name, "columnType": column_type, "nullable": false,
        "writePolicy": write_policy})
}

fn catalog_json() -> Value {
    let mut kind = column("kind", "text", "insert_optional_updatable");
    kind["enumValues"] = json!(["plain", "shared"]);
    kind["defaultValue"] = json!({"kind": "literal", "value": "plain"});
    json!({"contract": 1, "tables": [
        {"name": "folders", "primaryKey": "id", "writable": true, "deletable": false,
            "scope": {"column": "workspace_id"},
            "columns": [
                column("id", "uuid", "insert_optional"),
                column("workspace_id", "uuid", "insert_optional"),
                column("title", "text", "insert_required_updatable"),
                kind,
            ]},
        {"name": "labels", "primaryKey": "id", "writable": true, "deletable": false,
            "scope": {"column": "workspace_id"},
            "columns": [
                column("id", "uuid", "insert_optional"),
                column("workspace_id", "uuid", "insert_optional"),
                column("folder_id", "uuid", "insert_required"),
                column("text", "text", "insert_required_updatable"),
            ]},
    ]})
}

fn catalog_from(json: &Value) -> Catalog {
    let bytes = serde_json::to_vec(json).expect("catalog JSON");
    Catalog::parse(&bytes, uuid(WORKSPACE_ID), uuid(PERSON_ID)).expect("valid catalog")
}

fn folder(number: u128, title: &str) -> Value {
    json!({"id": id(number), "workspace_id": WORKSPACE_ID, "title": title, "kind": "plain"})
}

fn label(number: u128, folder: u128, text: &str) -> Value {
    json!({"id": id(number), "workspace_id": WORKSPACE_ID, "folder_id": id(folder), "text": text})
}

fn edit(table: &str, number: u128, column: &str, value: &str) -> Operation {
    let data = Map::from_iter([(column.to_owned(), json!(value))]);
    Operation::new(
        Uuid::new_v4(),
        Some(uuid(WORKSPACE_ID)),
        vec![Change::update(table, uuid(&id(number)), data)],
    )
}

/// One computer's store file, reopened as often as a test needs.
struct Computer {
    _dir: TempDir,
    path: PathBuf,
    catalog: Catalog,
}

impl Computer {
    fn new(catalog: Catalog) -> Self {
        let dir = TempDir::new().expect("tempdir");
        Self {
            path: dir.path().join("data.sqlite"),
            _dir: dir,
            catalog,
        }
    }

    fn workspace() -> Self {
        Self::new(catalog_from(&catalog_json()))
    }

    fn open(&self) -> Core {
        Core::open(&self.path, self.catalog.clone()).expect("open store")
    }
}

fn rows(core: &Core, table: &str) -> Vec<Value> {
    core.read(Read::table(table).order_by("id", sync_core::SortDirection::Asc))
        .expect("read downloaded rows")
        .into_iter()
        .map(|row: Row| json!(row))
        .collect()
}

/// A downloaded workspace, the server it came from and its store file.
fn downloaded() -> (Core, ComparisonServer, Computer) {
    let server = seeded_server();
    let computer = Computer::workspace();
    let mut core = computer.open();
    pull(&mut core, &server).expect("first complete pull");
    server.take_requests();
    (core, server, computer)
}

/// Answers every request with the next scripted reply.
struct Script(std::sync::Mutex<std::collections::VecDeque<Value>>);

impl Script {
    fn new(replies: impl IntoIterator<Item = Value>) -> Self {
        Self(std::sync::Mutex::new(replies.into_iter().collect()))
    }
}

impl Transport for Script {
    fn request(&self, _: Route, _: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        let reply = self.0.lock().expect("script").pop_front();
        Ok(serde_json::to_vec(&reply.expect("unexpected request")).expect("reply JSON"))
    }
}

fn settle(core: &mut Core, status: &str) {
    let operations = core.operations().expect("operations");
    let next = operations
        .iter()
        .find(|operation| operation.state == OperationState::Waiting)
        .expect("waiting operation");
    let reply = json!({"operationId": next.operation_id, "status": status, "reason": "forbidden"});
    send_next(core, &Script::new([reply])).expect("settle the operation");
}

/// Two folders with three labels each, on a server that sends two rows a time.
fn seeded_server() -> ComparisonServer {
    let mut server = ServerRows::new();
    server.max_changes = 2;
    for number in 1..=2 {
        server.put("folders", folder(number, &format!("folder {number}")));
        for item in 1..=3 {
            server.put("labels", label(number * 10 + item, number, "label"));
        }
    }
    ComparisonServer::new(server)
}

fn assert_matches_server(core: &Core, server: &ComparisonServer) {
    for table in ["folders", "labels"] {
        assert_eq!(
            rows(core, table),
            server.edit(|rows| rows.rows(table)),
            "{table}"
        );
    }
}

fn cut_connection_at(server: &ComparisonServer, request: usize) {
    server.before_answer(move |count, _| {
        if count == request {
            return Err(DeliveryError::never_sent("connection cut"));
        }
        Ok(())
    });
}

#[test]
fn first_incomplete_read_reports_notdownloaded() {
    let computer = Computer::workspace();
    let mut core = computer.open();
    let server = seeded_server();
    cut_connection_at(&server, 3);
    pull(&mut core, &server).expect_err("the connection is cut before the last page");

    let not_downloaded = |core: &Core| {
        core.read(Read::table("folders"))
            .err()
            .map(|error| error.to_string())
    };
    let expected = Some("workspace data is not downloaded yet".to_owned());
    assert_eq!(not_downloaded(&core), expected);
    drop(core);
    let mut core = computer.open();
    assert_eq!(not_downloaded(&core), expected, "after a restart");

    server.before_answer(|_, _| Ok(()));
    pull(&mut core, &server).expect("complete the first pull");
    assert_matches_server(&core, &server);
}

#[test]
fn killing_any_page_preserves_the_old_snapshot() {
    let server = seeded_server();
    let computer = Computer::workspace();
    let mut core = computer.open();
    pull(&mut core, &server).expect("first complete pull");
    let before = [rows(&core, "folders"), rows(&core, "labels")];
    server.edit(|rows| {
        for number in 3..=9 {
            rows.put("folders", folder(number, "new"));
        }
        rows.put("folders", folder(1, "renamed"));
        rows.remove("labels", &id(11));
    });

    let mut request = 1;
    loop {
        server.take_requests();
        cut_connection_at(&server, request);
        let result = pull(&mut core, &server);
        // A killed process loses its memory and keeps only the store file.
        drop(core);
        core = computer.open();
        if result.is_ok() {
            break;
        }
        assert_eq!(
            [rows(&core, "folders"), rows(&core, "labels")],
            before,
            "killed at request {request}"
        );
        request += 1;
    }
    assert!(request > 4, "the pull must take several pages");
    assert_matches_server(&core, &server);
}

#[test]
fn an_interrupted_pull_starts_over_and_completes_on_the_next_attempt() {
    let (mut core, server, computer) = downloaded();
    server.edit(|rows| {
        for number in 3..=9 {
            rows.put("folders", folder(number, "new"));
        }
    });
    cut_connection_at(&server, 4);
    pull(&mut core, &server).expect_err("the connection is cut before the last page");
    drop(core);
    let interrupted = server.take_requests();
    assert_ne!(
        interrupted[3]["groups"]["folders"], interrupted[0]["groups"]["folders"],
        "pages were staged before the cut"
    );

    // Rows of the abandoned pages must not reach the next snapshot.
    server.edit(|rows| {
        for number in 3..=8 {
            rows.remove("folders", &id(number));
        }
    });
    server.before_answer(|_, _| Ok(()));
    let mut core = computer.open();
    pull(&mut core, &server).expect("the next attempt completes");

    assert_matches_server(&core, &server);
    let requests = server.take_requests();
    assert_eq!(requests[0], interrupted[0], "the comparison starts over");
}

#[test]
fn new_share_and_removal_match_fresh_caller_reads() {
    let server = seeded_server();
    let computer = Computer::workspace();
    let mut core = computer.open();
    pull(&mut core, &server).expect("first complete pull");
    let edited = edit("folders", 1, "title", "waiting title");
    core.submit(edited).expect("save an edit offline");

    server.edit(|rows| {
        // A share of an old folder, with an unchanged version.
        rows.put_version("folders", folder(7, "old but newly shared"), "12");
        rows.put_version("labels", label(71, 7, "old label"), "13");
        // Withdrawn access to a folder takes its labels along.
        rows.remove("folders", &id(1));
        for number in 11..=13 {
            rows.remove("labels", &id(number));
        }
        // A label moves to another folder.
        rows.put("labels", label(21, 7, "moved"));
    });
    pull(&mut core, &server).expect("one sync after the changes");

    assert_matches_server(&core, &server);
    drop(core);
    let core = computer.open();
    assert_matches_server(&core, &server);
    let waiting = core.operations().expect("operations");
    assert_eq!(waiting.len(), 1, "the edit itself is kept");
    assert_eq!(waiting[0].state, OperationState::Waiting);
}

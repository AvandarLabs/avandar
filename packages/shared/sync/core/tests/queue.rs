//! The line of saved edits through the public core interface.

#[path = "queue/account.rs"]
mod account;
#[path = "queue/deletes.rs"]
mod deletes;
#[path = "queue/discard.rs"]
mod discard;
#[path = "queue/file_wait.rs"]
mod file_wait;
#[path = "queue/order.rs"]
mod order;
#[path = "queue/repair.rs"]
mod repair;
#[path = "queue/saved_rows.rs"]
mod saved_rows;
#[path = "queue/settle.rs"]
mod settle;
#[path = "queue/starting_values.rs"]
mod starting_values;
#[path = "queue/waits.rs"]
mod waits;

use std::cell::RefCell;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use OperationState::{Blocked, Refused};
use rusqlite::Connection;
use saved_rows::SavedRows;
use serde_json::{Value, json};
use sync_core::SyncError;
use sync_core::send::{SendAttempt, claim};
use sync_core::store::Resolution;
use sync_core::{
    Catalog, Change, Core, DeliveryError, Operation, OperationState, Read, Route, Row, Transport,
    pull, send_next,
};
use tempfile::TempDir;
use uuid::Uuid;

const WORKSPACE: Uuid = id(1);
const PERSON: Uuid = id(2);
const SERVER: Uuid = id(3);
const NOTE: Uuid = id(10);
const OTHER: Uuid = id(20);
const COMMENT: Uuid = id(30);
const REACTION: Uuid = id(40);
const COMMENT_OPERATION: Uuid = id(100);
const REACTION_OPERATION: Uuid = id(101);

/// Stable ID, so that a failure names the same row in every run.
const fn id(number: u128) -> Uuid {
    Uuid::from_u128(0x4000_0000_0000_0000_8000_0000_0000_0000 | number)
}

fn column(name: &str, column_type: &str, write_policy: &str) -> Value {
    json!({"name": name, "columnType": column_type, "nullable": true,
        "writePolicy": write_policy})
}

fn foreign_key(columns: &[&str], table: &str, references: &[&str]) -> Value {
    json!({"columns": columns, "schema": "public", "table": table, "references": references})
}

fn table(name: &str, foreign_keys: &[Value], columns: Vec<Value>) -> Value {
    let mut all = vec![
        json!({"name": "id", "columnType": "uuid", "nullable": false,
            "writePolicy": "insert_optional"}),
        json!({"name": "workspace_id", "columnType": "uuid", "nullable": false,
            "writePolicy": "insert_optional"}),
    ];
    all.extend(columns);
    json!({"name": name, "primaryKey": "id", "writable": true, "deletable": false,
        "scope": {"column": "workspace_id"}, "foreignKeys": foreign_keys, "columns": all})
}

fn catalog() -> Catalog {
    catalog_with(Vec::new())
}

/// The tables of these tests and `more` ones.
fn catalog_with(more: Vec<Value>) -> Catalog {
    let text = |name| column(name, "text", "insert_optional_updatable");
    let uuid = |name| column(name, "uuid", "insert_optional_updatable");
    let mut tables = vec![
        table("individuals", &[], vec![text("name")]),
        table(
            "comments",
            &[foreign_key(&["individual_id"], "individuals", &["id"])],
            vec![uuid("individual_id"), text("body_text")],
        ),
        table(
            "comment_reactions",
            &[foreign_key(&["comment_id"], "comments", &["id"])],
            vec![uuid("comment_id"), text("kind")],
        ),
        table("notes", &[], vec![text("title")]),
    ];
    tables.extend(more);
    parse_catalog(&json!({"contract": 1, "tables": tables}).to_string())
}

fn parse_catalog(json: &str) -> Catalog {
    Catalog::parse(json.as_bytes(), WORKSPACE, PERSON).expect("valid catalog")
}

fn insert(operation: Uuid, table: &str, key: Uuid, data: Value) -> Operation {
    let change = Change::insert(table, key, object(data));
    Operation::new(operation, Some(WORKSPACE), vec![change])
}

fn update(table: &str, key: Uuid, data: Value) -> Operation {
    let change = Change::update(table, key, object(data));
    Operation::new(Uuid::new_v4(), Some(WORKSPACE), vec![change])
}

fn object(data: Value) -> Row {
    serde_json::from_value(data).expect("column values")
}

fn insert_comment(key: Uuid) -> Operation {
    insert_comment_with(COMMENT_OPERATION, key, "Called the family")
}

fn insert_comment_with(operation: Uuid, key: Uuid, text: &str) -> Operation {
    let data = json!({"individual_id": OTHER, "body_text": text});
    insert(operation, "comments", key, data)
}

fn insert_reaction(key: Uuid, comment: Uuid) -> Operation {
    let data = json!({"comment_id": comment, "kind": "like"});
    insert(REACTION_OPERATION, "comment_reactions", key, data)
}

fn edit_individual(key: Uuid) -> Operation {
    update("individuals", key, json!({"name": "Edited"}))
}

fn edit_title(key: Uuid, title: &str) -> Operation {
    update("notes", key, json!({"title": title}))
}

/// An edit of a title that the person saw as `from`.
fn change_title(from: &str, title: &str) -> Operation {
    let change = Change::update("notes", NOTE, object(json!({"title": title})));
    edit(change.with_from(object(json!({"title": from}))))
}

fn edit(change: Change) -> Operation {
    Operation::new(Uuid::new_v4(), Some(WORKSPACE), vec![change])
}

/// The only change of a saved edit, as it will be sent.
fn sent_change(core: &Core, edit: Uuid) -> Value {
    let operations = core.operations().expect("operations");
    let saved = operations.iter().find(|saved| saved.operation_id == edit);
    let bytes = &saved.expect("an edit in the line").request_bytes;
    let request: Value = serde_json::from_slice(bytes).expect("request JSON");
    request["changes"][0].clone()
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

    fn open(&self) -> Core {
        Core::open(&self.path, self.catalog.clone()).expect("open store")
    }

    /// Opens the store and downloads one note and one individual.
    fn download(&self) -> Core {
        let mut core = self.open();
        let note = json!({"id": NOTE, "workspace_id": WORKSPACE, "title": "on the server"});
        let other = json!({"id": OTHER, "workspace_id": WORKSPACE, "name": "on the server"});
        let changes = json!({
            "notes": [{"key": NOTE, "version": "1", "row": note}],
            "individuals": [{"key": OTHER, "version": "1", "row": other}],
        });
        download(&mut core, &changes);
        core
    }
}

fn downloaded_core() -> (Core, Computer) {
    let computer = Computer::new(catalog());
    (computer.download(), computer)
}

fn download(core: &mut Core, changes: &Value) {
    let server = Answers(|request: &Value| {
        let is_known = request["serverId"] == json!(SERVER);
        let changes = if is_known { changes } else { &json!({}) };
        Ok(
            json!({"serverId": SERVER, "changes": changes, "gone": {}, "more": {},
            "complete": is_known}),
        )
    });
    pull(core, &server).expect("download the workspace");
}

/// Downloads a comment with the ID that this computer gave to its own.
fn download_comment(core: &mut Core) {
    let comment = json!({"id": COMMENT, "workspace_id": WORKSPACE, "individual_id": null,
        "body_text": "on the server"});
    let changes = json!({"comments": [{"key": COMMENT, "version": "1", "row": comment}]});
    download(core, &changes);
}

/// Answers every request from its content.
struct Answers<F>(F);

impl<F: Fn(&Value) -> Result<Value, DeliveryError>> Transport for Answers<F> {
    fn request(&self, _: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        let request = serde_json::from_slice(bytes).expect("request JSON");
        (self.0)(&request).map(|reply| reply.to_string().into_bytes())
    }
}

fn accept_next(core: &mut Core) {
    let server = Answers(|request: &Value| {
        Ok(json!({"operationId": request["operationId"], "status": "accepted", "rows": {}}))
    });
    send_next(core, &server).expect("settle the edit");
}

fn refuse_next(core: &mut Core, reason: &str) {
    let server = Answers(|request: &Value| {
        Ok(
            json!({"operationId": request["operationId"], "status": "refused",
            "reason": reason, "change": 0}),
        )
    });
    send_next(core, &server).expect("settle the refusal");
}

fn claimed(core: &mut Core, now: Instant) -> SendAttempt {
    let attempt = claim(core, now).expect("claim");
    attempt.expect("an edit that may be sent")
}

fn claim_id(core: &mut Core) -> Option<Uuid> {
    let attempt = claim(core, Instant::now()).expect("claim");
    attempt.map(|attempt| attempt.operation_id())
}

/// Accepts every edit that may be sent and returns their IDs in order.
fn send_all(core: &mut Core) -> Vec<Uuid> {
    let sent = RefCell::new(Vec::new());
    let server = Answers(|request: &Value| {
        let id = request["operationId"].as_str().expect("an operation ID");
        sent.borrow_mut().push(Uuid::parse_str(id).expect("a UUID"));
        Ok(json!({"operationId": id, "status": "accepted", "rows": {}}))
    });
    loop {
        let num_sent = sent.borrow().len();
        send_next(core, &server).expect("settle the edit");
        if sent.borrow().len() == num_sent {
            return sent.into_inner();
        }
    }
}

fn states(core: &Core) -> Vec<OperationState> {
    let operations = core.operations().expect("operations");
    operations.iter().map(|operation| operation.state).collect()
}

/// The operations that block each edit, in queue order.
fn blockers(core: &Core) -> Vec<Option<Uuid>> {
    let operations = core.operations().expect("operations");
    operations
        .iter()
        .map(|operation| operation.blocked_by)
        .collect()
}

fn row(core: &Core, table: &str, key: Uuid) -> Option<Row> {
    let read = Read::table(table).filter_eq("id", json!(key));
    core.read(read).expect("read the row").pop()
}

fn title(core: &Core, key: Uuid) -> Value {
    row(core, "notes", key).expect("a visible note")["title"].clone()
}

const REFUSED: Uuid = COMMENT_OPERATION;

const FIXED: Uuid = id(110);

const FIXED_AGAIN: Uuid = id(111);

/// Saves an edit and returns its ID.
fn save(core: &mut Core, edit: Operation) -> Uuid {
    core.submit(edit).expect("save").operation_id
}

fn fix(core: &mut Core, refused: Uuid, correction: Operation) -> Result<(), SyncError> {
    core.resolve(refused, Resolution::Fix(correction))
}

fn discard(core: &mut Core, edit: Uuid, dependents: &[Uuid]) -> Result<(), SyncError> {
    let dependents = dependents.to_vec();
    core.resolve(edit, Resolution::Discard { dependents })
}

fn dependents(core: &Core, edit: Uuid) -> Vec<Uuid> {
    core.dependents(edit).expect("dependents")
}

/// IDs of all edits in queue order.
fn line(core: &Core) -> Vec<Uuid> {
    let operations = core.operations().expect("operations");
    operations.iter().map(|edit| edit.operation_id).collect()
}

/// The queue and the rows of the tables that these tests edit.
fn snapshot(core: &Core) -> (Vec<sync_core::OperationRecord>, Vec<Vec<Row>>, u64) {
    let rows = ["individuals", "comments", "comment_reactions", "notes"]
        .map(|table| core.read(Read::table(table)).expect("read the table"));
    let operations = core.operations().expect("operations");
    (operations, rows.to_vec(), core.change_seq())
}

fn core_with_refused_comment_and_blocked_reaction() -> (Core, Computer) {
    let (mut core, computer) = downloaded_core();
    save(&mut core, insert_comment(COMMENT));
    save(&mut core, insert_reaction(REACTION, COMMENT));
    refuse_next(&mut core, "constraint_violation");
    assert_eq!(states(&core), [Refused, Blocked]);
    (core, computer)
}

/// Downloads the note as another save on the server left it.
fn download_title(core: &mut Core, title: &str) {
    let note = json!({"id": NOTE, "workspace_id": WORKSPACE, "title": title});
    let changes = json!({"notes": [{"key": NOTE, "version": "2", "row": note}]});
    download(core, &changes);
}

const FIVE_MINUTES: Duration = Duration::from_mins(5);

fn accepted(operation: Uuid) -> Vec<u8> {
    json!({"operationId": operation, "status": "accepted", "rows": {}})
        .to_string()
        .into_bytes()
}

fn refused(operation: Uuid, change: u32) -> Vec<u8> {
    json!({"operationId": operation, "status": "refused", "reason": "forbidden",
        "change": change})
    .to_string()
    .into_bytes()
}

fn rolled_back() -> DeliveryError {
    DeliveryError::from_database_code("40001", "another save met this one")
}

/// A reply saying that the server no longer accepts this version.
fn update_required(operation: Uuid) -> Vec<u8> {
    json!({"operationId": operation, "status": "update_required"})
        .to_string()
        .into_bytes()
}

/// Makes the store refuse every settlement, through the returned connection.
fn stop_every_settlement(path: &Path) -> Connection {
    let store = Connection::open(path).expect("open the store");
    store
        .execute_batch(
            "CREATE TRIGGER stop BEFORE UPDATE ON operations
             BEGIN SELECT RAISE(ABORT, 'no'); END",
        )
        .expect("stop every settlement");
    store
}

/// A comment about a new person. The server refused both records.
fn core_with_a_reaction_behind_two_refused_creates() -> (Core, Computer, Uuid) {
    const PERSON_IN_CASE: Uuid = id(21);
    let reactions = table(
        "tagged_reactions",
        &[
            foreign_key(&["comment_id"], "comments", &["id"]),
            foreign_key(&["individual_id"], "individuals", &["id"]),
        ],
        vec![
            column("comment_id", "uuid", "insert_optional"),
            column("individual_id", "uuid", "insert_optional"),
        ],
    );
    let computer = Computer::new(catalog_with(vec![reactions]));
    let mut core = computer.download();
    let person = insert(
        id(103),
        "individuals",
        PERSON_IN_CASE,
        json!({"name": "New"}),
    );
    let person = save(&mut core, person);
    save(&mut core, insert_comment(COMMENT));
    let both = json!({"comment_id": COMMENT, "individual_id": PERSON_IN_CASE});
    let reaction = insert(REACTION_OPERATION, "tagged_reactions", REACTION, both);
    save(&mut core, reaction);
    refuse_next(&mut core, "forbidden");
    refuse_next(&mut core, "forbidden");
    assert_eq!(states(&core), [Refused, Refused, Blocked]);
    (core, computer, person)
}

/// A reaction on a refused comment, and an edit of the reaction. Somebody else has
/// created the same reaction since, so this edit waits again. Returns its ID.
fn core_with_an_edit_that_outlived_its_blocker() -> (Core, Computer, Uuid) {
    let (mut core, computer) = core_with_refused_comment_and_blocked_reaction();
    let edit = save(&mut core, edit_reaction("love"));
    download_reaction(&mut core);
    assert_eq!(states(&core), [Refused, Blocked, OperationState::Waiting]);
    assert_eq!(dependents(&core, REFUSED), [REACTION_OPERATION]);
    (core, computer, edit)
}

fn download_reaction(core: &mut Core) {
    let reaction = json!({"id": REACTION, "workspace_id": WORKSPACE, "comment_id": null,
        "kind": "on the server"});
    let changes = json!({"comment_reactions": [{"key": REACTION, "version": "1",
        "row": reaction}]});
    download(core, &changes);
}

fn edit_reaction(kind: &str) -> Operation {
    update("comment_reactions", REACTION, json!({"kind": kind}))
}

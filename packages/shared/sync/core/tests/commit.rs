use std::cell::RefCell;
use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read as IoRead, Write as IoWrite};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::Duration;

use rusqlite::{Connection, OpenFlags};
use serde_json::{Map, Value, json};
use sync_core::{
    ApplyResponse, ApplyStatus, Catalog, Change, ColumnDefault, ColumnSpec, ColumnType,
    ColumnWritePolicy, Core, DeliveryError, Files, Filter, FilterOp, Host, LocalDataEngine,
    Operation, OperationState, Profile, PullRequest, PullResponse, Read, Receipt, Route, Session,
    SessionState, SignalControl, SignalKind, SortDirection, StubFiles, StubLocalDataEngine,
    StubProfile, StubSession, SyncError, TableSpec, Transport, observe_signals, pull, send_next,
};
use tempfile::TempDir;
use uuid::Uuid;

const WORKSPACE_ID: &str = "22222222-2222-4222-8222-222222222222";
const PERSON_ID: &str = "11111111-1111-4111-8111-111111111111";
const PARENT_ID: &str = "44444444-4444-4444-8444-444444444444";
const NOTE_ID: &str = "33333333-3333-4333-8333-333333333331";
const NOTE_ID_TWO: &str = "33333333-3333-4333-8333-333333333332";
const INSERT_ID: &str = "55555555-5555-4555-8555-555555555551";
const EDIT_ID: &str = "55555555-5555-4555-8555-555555555552";
const THIRD_OP_ID: &str = "55555555-5555-4555-8555-555555555553";
const EVENT_ID: &str = "66666666-6666-4666-8666-666666666661";

const CHILD_AFTER_COMMIT_ENV: &str = "SYNC_CORE_TEST_CHILD_AFTER_COMMIT";
const CHILD_BEFORE_COMMIT_ENV: &str = "SYNC_CORE_TEST_CHILD_BEFORE_COMMIT";

fn parse_uuid(s: &str) -> Uuid {
    Uuid::parse_str(s).expect("test UUID literal must be valid")
}

fn col(name: &str, column_type: ColumnType, nullable: bool) -> ColumnSpec {
    ColumnSpec {
        name: name.to_owned(),
        column_type,
        nullable,
        write_policy: ColumnWritePolicy::ReadOnly,
        default_value: None,
    }
}

fn writable_col(
    name: &str,
    column_type: ColumnType,
    nullable: bool,
    write_policy: ColumnWritePolicy,
    default_value: Option<ColumnDefault>,
) -> ColumnSpec {
    ColumnSpec {
        name: name.to_owned(),
        column_type,
        nullable,
        write_policy,
        default_value,
    }
}

fn records_table_spec() -> TableSpec {
    TableSpec {
        name: "records".to_owned(),
        primary_key: "id".to_owned(),
        workspace_column: Some("workspace_id".to_owned()),
        writable: false,
        columns: vec![
            col("id", ColumnType::Uuid, false),
            col("workspace_id", ColumnType::Uuid, false),
            col("title", ColumnType::Text, false),
            col("created_at", ColumnType::Timestamp, false),
            col("updated_at", ColumnType::Timestamp, false),
        ],
    }
}

fn notes_table_spec() -> TableSpec {
    TableSpec {
        name: "notes".to_owned(),
        primary_key: "id".to_owned(),
        workspace_column: Some("workspace_id".to_owned()),
        writable: true,
        columns: vec![
            writable_col(
                "id",
                ColumnType::Uuid,
                false,
                ColumnWritePolicy::InsertOptional,
                None,
            ),
            writable_col(
                "workspace_id",
                ColumnType::Uuid,
                false,
                ColumnWritePolicy::InsertOptional,
                None,
            ),
            writable_col(
                "parent_id",
                ColumnType::Uuid,
                true,
                ColumnWritePolicy::InsertRequired,
                None,
            ),
            writable_col(
                "author_id",
                ColumnType::Uuid,
                true,
                ColumnWritePolicy::InsertOptional,
                Some(ColumnDefault::Literal(Value::String(PERSON_ID.to_owned()))),
            ),
            writable_col(
                "body",
                ColumnType::JsonObject,
                true,
                ColumnWritePolicy::InsertRequiredUpdatable,
                None,
            ),
            writable_col(
                "body_text",
                ColumnType::Text,
                true,
                ColumnWritePolicy::InsertRequiredUpdatable,
                None,
            ),
            writable_col(
                "body_schema_version",
                ColumnType::Integer,
                false,
                ColumnWritePolicy::InsertOptionalUpdatable,
                Some(ColumnDefault::Literal(json!(1))),
            ),
            col("created_at", ColumnType::Timestamp, true),
            col("updated_at", ColumnType::Timestamp, true),
            col("edited_at", ColumnType::Timestamp, true),
            writable_col(
                "deleted_at",
                ColumnType::Timestamp,
                true,
                ColumnWritePolicy::InsertOptionalUpdatable,
                None,
            ),
            writable_col(
                "pinned",
                ColumnType::Boolean,
                true,
                ColumnWritePolicy::InsertOptionalUpdatable,
                Some(ColumnDefault::Literal(json!(false))),
            ),
        ],
    }
}

fn events_table_spec() -> TableSpec {
    TableSpec {
        name: "events".to_owned(),
        primary_key: "id".to_owned(),
        workspace_column: Some("workspace_id".to_owned()),
        writable: false,
        columns: vec![
            col("id", ColumnType::Uuid, false),
            col("workspace_id", ColumnType::Uuid, false),
            col("parent_id", ColumnType::Uuid, false),
            col("note_id", ColumnType::Uuid, true),
            col("kind", ColumnType::Text, false),
            col("occurred_at", ColumnType::Timestamp, false),
            col("payload", ColumnType::Json, false),
        ],
    }
}

fn fixture_catalog() -> Catalog {
    Catalog::new(
        parse_uuid(WORKSPACE_ID),
        parse_uuid(PERSON_ID),
        vec![
            records_table_spec(),
            notes_table_spec(),
            events_table_spec(),
        ],
    )
}

fn doc_json(text: &str) -> Value {
    json!({
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "content": [{ "type": "text", "text": text }]
            }
        ]
    })
}

fn insert_note_op(op_id: &str, note_id: &str, text: &str) -> Operation {
    let mut data = Map::new();
    data.insert("id".to_owned(), json!(note_id));
    data.insert("workspace_id".to_owned(), json!(WORKSPACE_ID));
    data.insert("parent_id".to_owned(), json!(PARENT_ID));
    data.insert("body".to_owned(), doc_json(text));
    data.insert("body_text".to_owned(), json!(text));
    data.insert("body_schema_version".to_owned(), json!(1));

    Operation::new(
        parse_uuid(op_id),
        parse_uuid(WORKSPACE_ID),
        vec![Change::insert("notes", parse_uuid(note_id), data)],
    )
}

fn edit_note_op(op_id: &str, note_id: &str, text: &str) -> Operation {
    let mut data = Map::new();
    data.insert("body".to_owned(), doc_json(text));
    data.insert("body_text".to_owned(), json!(text));
    data.insert("body_schema_version".to_owned(), json!(1));

    Operation::new(
        parse_uuid(op_id),
        parse_uuid(WORKSPACE_ID),
        vec![Change::update("notes", parse_uuid(note_id), data)],
    )
}

fn expected_insert_wire_bytes(op_id: &str, note_id: &str, text: &str) -> Vec<u8> {
    let envelope = json!({
        "contract": 1,
        "workspaceId": WORKSPACE_ID,
        "operationId": op_id,
        "changes": [
            {
                "table": "notes",
                "key": note_id,
                "kind": "insert",
                "data": {
                    "body": doc_json(text),
                    "body_schema_version": 1,
                    "body_text": text,
                    "id": note_id,
                    "parent_id": PARENT_ID,
                    "workspace_id": WORKSPACE_ID
                }
            }
        ]
    });
    serde_json::to_vec(&envelope).expect("wire envelope must serialize")
}

struct RecordingTransport {
    responses: RefCell<VecDeque<Result<Vec<u8>, DeliveryError>>>,
    calls: RefCell<Vec<(Route, Vec<u8>)>>,
}

impl RecordingTransport {
    fn new(responses: Vec<Result<Vec<u8>, DeliveryError>>) -> Self {
        Self {
            responses: RefCell::new(responses.into()),
            calls: RefCell::new(Vec::new()),
        }
    }

    fn calls(&self) -> Vec<(Route, Vec<u8>)> {
        self.calls.borrow().clone()
    }
}

impl Transport for RecordingTransport {
    fn request(&self, route: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        self.calls.borrow_mut().push((route, bytes.to_vec()));
        self.responses
            .borrow_mut()
            .pop_front()
            .expect("recording transport ran out of scripted responses")
    }
}

fn accepted_response(op_id: &str) -> Vec<u8> {
    serde_json::to_vec(&json!({
        "operationId": op_id,
        "status": "accepted",
        "rows": { "notes": [] }
    }))
    .expect("accepted response must serialize")
}

fn refused_response(op_id: &str, reason: &str) -> Vec<u8> {
    serde_json::to_vec(&json!({
        "operationId": op_id,
        "status": "refused",
        "reason": reason
    }))
    .expect("refused response must serialize")
}

fn pull_response_bytes(
    records: &[Value],
    notes: &[Value],
    events: &[Value],
    complete: bool,
) -> Vec<u8> {
    serde_json::to_vec(&json!({
        "rows": {
            "records": records,
            "notes": notes,
            "events": events
        },
        "complete": complete
    }))
    .expect("pull response must serialize")
}

fn server_record_row() -> Value {
    json!({
        "id": PARENT_ID,
        "workspace_id": WORKSPACE_ID,
        "title": "Record One",
        "created_at": "2026-12-29T11:00:00Z",
        "updated_at": "2026-12-29T11:00:00Z"
    })
}

fn server_note_row(note_id: &str, text: &str, created_at: &str, edited_at: Option<&str>) -> Value {
    json!({
        "id": note_id,
        "workspace_id": WORKSPACE_ID,
        "parent_id": PARENT_ID,
        "author_id": PERSON_ID,
        "body": doc_json(text),
        "body_text": text,
        "body_schema_version": 1,
        "created_at": created_at,
        "updated_at": edited_at.unwrap_or(created_at),
        "edited_at": edited_at,
        "deleted_at": null,
        "pinned": false
    })
}

fn wait_for_signal_line(reader: &mut BufReader<std::process::ChildStdout>, expected: &str) {
    let mut line = String::new();
    loop {
        line.clear();
        let n = reader.read_line(&mut line).expect("read child line");
        assert!(n > 0, "child exited before signaling {expected}");
        if line.trim() == expected {
            return;
        }
    }
}

fn emit_signal_line(marker: &str) {
    let mut stdout = std::io::stdout().lock();
    writeln!(stdout, "{marker}").expect("write marker");
    stdout.flush().expect("flush marker");
}

fn wire_fixture_path() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/wire.json")
}

#[test]
fn commit_survives_reopen_as_a_unit() {
    if let Ok(db_path) = std::env::var(CHILD_AFTER_COMMIT_ENV) {
        let mut core = Core::open(Path::new(&db_path), fixture_catalog()).expect("child open core");
        core.submit(insert_note_op(INSERT_ID, NOTE_ID, "first"))
            .expect("child insert commit");
        core.submit(edit_note_op(EDIT_ID, NOTE_ID, "edited"))
            .expect("child edit commit");
        emit_signal_line("COMMITTED");
        let mut buf = [0u8; 1];
        let _ = std::io::stdin().read(&mut buf);
        return;
    }

    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("workspace.sqlite");

    let exe = std::env::current_exe().expect("current test binary");
    let mut child = Command::new(exe)
        .args(["--exact", "commit_survives_reopen_as_a_unit", "--nocapture"])
        .env(CHILD_AFTER_COMMIT_ENV, &db_path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()
        .expect("spawn child");

    let mut reader = BufReader::new(child.stdout.take().expect("child stdout"));
    wait_for_signal_line(&mut reader, "COMMITTED");

    child.kill().expect("SIGKILL child after commit");
    let status = child.wait().expect("wait for killed child");
    assert!(!status.success(), "child should have been terminated");

    let reopened = Core::open(&db_path, fixture_catalog()).expect("reopen after crash");
    let rows = reopened
        .read(Read::table("notes").filter_eq("id", json!(NOTE_ID)))
        .expect("read reopened note");
    assert_eq!(rows.len(), 1, "reopened database must hold visible row");
    assert_eq!(rows[0].get("body_text"), Some(&json!("edited")));

    let ops = reopened.operations().expect("read reopened queue");
    let queue_ids: Vec<Uuid> = ops.iter().map(|op| op.operation_id).collect();
    assert_eq!(queue_ids, vec![parse_uuid(INSERT_ID), parse_uuid(EDIT_ID)]);

    let next_bytes = reopened
        .next_pending_bytes()
        .expect("read next bytes")
        .expect("queue must hold original insert bytes");
    assert_eq!(
        next_bytes,
        expected_insert_wire_bytes(INSERT_ID, NOTE_ID, "first")
    );

    let raw = Connection::open(&db_path).expect("open raw sqlite connection");
    let journal_mode: String = raw
        .pragma_query_value(None, "journal_mode", |row| row.get(0))
        .expect("query journal_mode");
    assert_eq!(journal_mode.to_lowercase(), "wal");
}

#[test]
fn kill_before_commit_leaves_nothing_saved() {
    if let Ok(db_path) = std::env::var(CHILD_BEFORE_COMMIT_ENV) {
        let mut core = Core::open(Path::new(&db_path), fixture_catalog()).expect("child open core");
        emit_signal_line("READY");
        let mut go = String::new();
        let _ = std::io::stdin().read_line(&mut go);
        emit_signal_line("SUBMITTING");
        let _ = core.submit(insert_note_op(INSERT_ID, NOTE_ID, "uncommitted"));
        let mut buf = [0u8; 1];
        let _ = std::io::stdin().read(&mut buf);
        return;
    }

    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("workspace.sqlite");

    {
        let mut init = Core::open(&db_path, fixture_catalog()).expect("init core");
        init.submit(insert_note_op(THIRD_OP_ID, NOTE_ID_TWO, "baseline"))
            .expect("commit baseline note");
    }

    let exe = std::env::current_exe().expect("current test binary");
    let mut child = Command::new(exe)
        .args([
            "--exact",
            "kill_before_commit_leaves_nothing_saved",
            "--nocapture",
        ])
        .env(CHILD_BEFORE_COMMIT_ENV, &db_path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()
        .expect("spawn child");

    let mut child_stdin = child.stdin.take().expect("child stdin");
    let mut reader = BufReader::new(child.stdout.take().expect("child stdout"));
    wait_for_signal_line(&mut reader, "READY");

    // Hold the SQLite write lock so the child's commit blocks before finishing.
    let locker = Connection::open(&db_path).expect("open locker");
    locker
        .execute_batch("BEGIN IMMEDIATE;")
        .expect("acquire write lock");

    writeln!(child_stdin, "GO").expect("tell child to submit");
    child_stdin.flush().expect("flush go");
    wait_for_signal_line(&mut reader, "SUBMITTING");

    child.kill().expect("SIGKILL child before commit");
    let status = child.wait().expect("wait for killed child");
    assert!(!status.success());

    locker
        .execute_batch("ROLLBACK;")
        .expect("release write lock");
    drop(locker);

    let reopened = Core::open(&db_path, fixture_catalog()).expect("reopen core");
    let notes = reopened.read(Read::table("notes")).expect("read notes");
    assert_eq!(notes.len(), 1);
    assert_eq!(notes[0].get("id"), Some(&json!(NOTE_ID_TWO)));
    assert_eq!(notes[0].get("body_text"), Some(&json!("baseline")));
    let ops = reopened.operations().expect("read ops");
    assert_eq!(ops.len(), 1);
    assert_eq!(ops[0].operation_id, parse_uuid(THIRD_OP_ID));
}

#[test]
fn forced_rollback_leaves_nothing_partially_saved() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("workspace.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    let mut insert_data = Map::new();
    insert_data.insert("id".to_owned(), json!(NOTE_ID));
    insert_data.insert("workspace_id".to_owned(), json!(WORKSPACE_ID));
    insert_data.insert("parent_id".to_owned(), json!(PARENT_ID));
    insert_data.insert("body".to_owned(), doc_json("rolled back"));
    insert_data.insert("body_text".to_owned(), json!("rolled back"));

    let mut bad_update = Map::new();
    bad_update.insert("body_text".to_owned(), json!("missing target"));

    let failing_op = Operation::new(
        parse_uuid(INSERT_ID),
        parse_uuid(WORKSPACE_ID),
        vec![
            Change::insert("notes", parse_uuid(NOTE_ID), insert_data),
            Change::update("notes", parse_uuid(NOTE_ID_TWO), bad_update),
        ],
    );

    let err = core
        .submit(failing_op)
        .expect_err("second change targeting missing row must fail");
    assert!(matches!(err, SyncError::RowNotFound { .. }));
    assert_eq!(core.change_seq(), 0);
    assert!(
        core.read(Read::table("notes"))
            .expect("read notes")
            .is_empty()
    );
    assert!(core.operations().expect("read ops").is_empty());

    // Force a SQLite-level failure mid-transaction via a trigger on operation_keys.
    let raw = Connection::open(&db_path).expect("open raw sqlite");
    raw.execute_batch(
        "CREATE TRIGGER test_abort_on_keys BEFORE INSERT ON operation_keys
         BEGIN
             SELECT RAISE(ABORT, 'forced mid-transaction rollback');
         END;",
    )
    .expect("install abort trigger");
    drop(raw);

    let err = core
        .submit(insert_note_op(INSERT_ID, NOTE_ID, "must abort"))
        .expect_err("SQLite trigger abort must fail submit");
    assert!(matches!(err, SyncError::Storage(_)));

    let reopened = Core::open(&db_path, fixture_catalog()).expect("reopen after rollback");
    assert_eq!(reopened.change_seq(), 0);
    assert!(
        reopened
            .read(Read::table("notes"))
            .expect("read notes")
            .is_empty()
    );
    assert!(reopened.operations().expect("read ops").is_empty());

    let raw = Connection::open(&db_path).expect("open raw sqlite for base_rows check");
    let base_count: i64 = raw
        .query_row("SELECT COUNT(*) FROM base_rows", [], |row| row.get(0))
        .expect("count base_rows");
    assert_eq!(base_count, 0);
}

#[test]
fn submit_validates_uuids_catalog_types_and_idempotency() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("workspace.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    let mut missing_op_id = insert_note_op(INSERT_ID, NOTE_ID, "x");
    missing_op_id.operation_id.clear();
    assert!(matches!(
        core.submit(missing_op_id),
        Err(SyncError::InvalidUuid { .. })
    ));

    let mut bad_key = insert_note_op(INSERT_ID, NOTE_ID, "x");
    bad_key.changes[0].key = "not-a-uuid".to_owned();
    assert!(matches!(
        core.submit(bad_key),
        Err(SyncError::InvalidUuid { .. })
    ));

    let read_only_op = Operation::new(
        parse_uuid(INSERT_ID),
        parse_uuid(WORKSPACE_ID),
        vec![Change::insert("records", parse_uuid(PARENT_ID), Map::new())],
    );
    assert!(matches!(
        core.submit(read_only_op),
        Err(SyncError::TableNotWritable { .. })
    ));

    let mut server_col_op = insert_note_op(INSERT_ID, NOTE_ID, "x");
    server_col_op.changes[0]
        .data
        .insert("created_at".to_owned(), json!("2026-12-29T12:00:00Z"));
    assert!(matches!(
        core.submit(server_col_op),
        Err(SyncError::ColumnNotWritable { .. })
    ));

    let mut bad_type = insert_note_op(INSERT_ID, NOTE_ID, "x");
    bad_type.changes[0]
        .data
        .insert("body_schema_version".to_owned(), json!("one"));
    assert!(matches!(
        core.submit(bad_type),
        Err(SyncError::InvalidValue { .. })
    ));

    let first = core
        .submit(insert_note_op(INSERT_ID, NOTE_ID, "hello"))
        .expect("valid submit");
    let replay = core
        .submit(insert_note_op(INSERT_ID, NOTE_ID, "hello"))
        .expect("identical replay");
    assert_eq!(first.seq, replay.seq);
    assert_eq!(core.operations().expect("ops").len(), 1);

    let reused = core.submit(insert_note_op(INSERT_ID, NOTE_ID, "tampered"));
    assert!(matches!(reused, Err(SyncError::OperationIdReused { .. })));

    let mut bad_update = edit_note_op(EDIT_ID, NOTE_ID, "edit");
    bad_update.changes[0]
        .data
        .insert("parent_id".to_owned(), json!(PARENT_ID));
    assert!(matches!(
        core.submit(bad_update),
        Err(SyncError::ColumnNotWritable { .. })
    ));
}

#[test]
fn send_next_retries_exact_bytes_after_unknown_and_blocks_pull() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("workspace.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    core.submit(insert_note_op(INSERT_ID, NOTE_ID, "first"))
        .expect("submit insert");
    let expected_bytes = expected_insert_wire_bytes(INSERT_ID, NOTE_ID, "first");

    let never_sent = RecordingTransport::new(vec![Err(DeliveryError::never_sent("offline"))]);
    assert!(matches!(
        send_next(&mut core, &never_sent),
        Err(SyncError::Delivery(DeliveryError::NeverSent { .. }))
    ));
    assert_eq!(
        core.operations().expect("ops")[0].state,
        OperationState::Waiting
    );

    let unknown = RecordingTransport::new(vec![Err(DeliveryError::unknown("reply lost"))]);
    assert!(matches!(
        send_next(&mut core, &unknown),
        Err(SyncError::Delivery(DeliveryError::Unknown { .. }))
    ));
    assert_eq!(
        core.operations().expect("ops")[0].state,
        OperationState::Sending
    );

    let pull_while_unknown = RecordingTransport::new(vec![]);
    assert!(matches!(
        pull(&mut core, &pull_while_unknown),
        Err(SyncError::UnknownOperationInFlight { .. })
    ));
    assert!(pull_while_unknown.calls().is_empty());

    let offline_after_unknown =
        RecordingTransport::new(vec![Err(DeliveryError::never_sent("still offline"))]);
    assert!(matches!(
        send_next(&mut core, &offline_after_unknown),
        Err(SyncError::Delivery(DeliveryError::NeverSent { .. }))
    ));
    assert_eq!(
        core.operations().expect("ops")[0].state,
        OperationState::Sending
    );

    drop(core);
    let mut reopened = Core::open(&db_path, fixture_catalog()).expect("reopen core");
    assert_eq!(
        reopened.operations().expect("ops")[0].state,
        OperationState::Sending
    );

    let accept = RecordingTransport::new(vec![Ok(accepted_response(INSERT_ID))]);
    send_next(&mut reopened, &accept).expect("retry settles accepted");

    let calls = accept.calls();
    assert_eq!(calls.len(), 1);
    assert_eq!(calls[0].0, Route::Apply);
    assert_eq!(calls[0].1, expected_bytes);
    assert_eq!(unknown.calls()[0].1, calls[0].1);

    let ops = reopened.operations().expect("ops");
    assert_eq!(ops.len(), 1);
    assert_eq!(ops[0].state, OperationState::Accepted);
}

#[test]
fn refusal_reverts_visible_rows_blocks_dependents_and_allows_independent_ops() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("workspace.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    let initial_pull = RecordingTransport::new(vec![Ok(pull_response_bytes(
        &[],
        &[server_note_row(
            NOTE_ID_TWO,
            "server text",
            "2026-12-29T11:00:00Z",
            None,
        )],
        &[],
        true,
    ))]);
    pull(&mut core, &initial_pull).expect("initial pull");

    core.submit(insert_note_op(INSERT_ID, NOTE_ID, "draft"))
        .expect("insert note 1");
    core.submit(edit_note_op(EDIT_ID, NOTE_ID, "draft edited"))
        .expect("edit note 1");
    core.submit(edit_note_op(THIRD_OP_ID, NOTE_ID_TWO, "local edit 2"))
        .expect("edit note 2");

    let transport = RecordingTransport::new(vec![
        Ok(refused_response(INSERT_ID, "forbidden")),
        Ok(refused_response(THIRD_OP_ID, "unavailable")),
    ]);
    send_next(&mut core, &transport).expect("settle first refusal");

    assert!(
        core.read(Read::table("notes").filter_eq("id", json!(NOTE_ID)))
            .expect("read refused note")
            .is_empty()
    );

    let ops = core.operations().expect("ops after first refusal");
    assert_eq!(ops[0].state, OperationState::Refused);
    assert_eq!(ops[0].refusal_reason.as_deref(), Some("forbidden"));
    assert_eq!(ops[1].state, OperationState::Blocked);
    assert_eq!(ops[2].state, OperationState::Waiting);

    send_next(&mut core, &transport).expect("settle second refusal");
    let rows = core
        .read(Read::table("notes").filter_eq("id", json!(NOTE_ID_TWO)))
        .expect("read reverted server note");
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].get("body_text"), Some(&json!("server text")));

    let ops = core.operations().expect("ops after second refusal");
    assert_eq!(ops[2].state, OperationState::Refused);
    assert_eq!(ops[2].refusal_reason.as_deref(), Some("unavailable"));
}

#[test]
fn refused_edit_after_accepted_insert_reverts_to_accepted_version() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("workspace.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    core.submit(insert_note_op(INSERT_ID, NOTE_ID, "accepted body"))
        .expect("submit insert");
    core.submit(edit_note_op(EDIT_ID, NOTE_ID, "refused edit"))
        .expect("submit edit");

    let transport = RecordingTransport::new(vec![
        Ok(accepted_response(INSERT_ID)),
        Ok(refused_response(EDIT_ID, "constraint_violation")),
    ]);
    send_next(&mut core, &transport).expect("accept insert");
    send_next(&mut core, &transport).expect("refuse edit");

    let rows = core
        .read(Read::table("notes").filter_eq("id", json!(NOTE_ID)))
        .expect("read reverted note");
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].get("body_text"), Some(&json!("accepted body")));

    let ops = core.operations().expect("ops");
    assert_eq!(ops[0].state, OperationState::Accepted);
    assert_eq!(ops[1].state, OperationState::Refused);
}

#[test]
fn pull_hides_waiting_update_when_server_removed_row_and_reopen_enforces_identity() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("workspace.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    let seed_pull = RecordingTransport::new(vec![Ok(pull_response_bytes(
        &[],
        &[server_note_row(
            NOTE_ID,
            "original",
            "2026-12-29T11:00:00Z",
            None,
        )],
        &[],
        true,
    ))]);
    pull(&mut core, &seed_pull).expect("seed pull");

    core.submit(edit_note_op(EDIT_ID, NOTE_ID, "waiting edit"))
        .expect("submit waiting edit");

    let removal_pull = RecordingTransport::new(vec![Ok(pull_response_bytes(&[], &[], &[], true))]);
    pull(&mut core, &removal_pull).expect("removal pull");

    assert!(
        core.read(Read::table("notes"))
            .expect("read notes")
            .is_empty()
    );
    let ops = core.operations().expect("ops");
    assert_eq!(ops.len(), 1);
    assert_eq!(ops[0].state, OperationState::Waiting);

    drop(core);
    let mut other_catalog = fixture_catalog();
    other_catalog.person_id = Uuid::new_v4();
    assert!(matches!(
        Core::open(&db_path, other_catalog),
        Err(SyncError::IdentityMismatch { .. })
    ));
}

#[test]
fn pull_installs_complete_snapshot_retires_accepted_and_preserves_waiting_overlays() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("workspace.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    core.submit(insert_note_op(INSERT_ID, NOTE_ID, "first"))
        .expect("insert");
    core.submit(edit_note_op(EDIT_ID, NOTE_ID, "local edit"))
        .expect("edit");

    let send_transport = RecordingTransport::new(vec![Ok(accepted_response(INSERT_ID))]);
    send_next(&mut core, &send_transport).expect("accept insert");

    let incomplete_transport =
        RecordingTransport::new(vec![Ok(pull_response_bytes(&[], &[], &[], false))]);
    assert!(matches!(
        pull(&mut core, &incomplete_transport),
        Err(SyncError::IncompletePull { .. })
    ));
    assert_eq!(core.operations().expect("ops").len(), 2);

    let event_row = json!({
        "id": EVENT_ID,
        "workspace_id": WORKSPACE_ID,
        "parent_id": PARENT_ID,
        "note_id": NOTE_ID,
        "kind": "note_created",
        "occurred_at": "2026-12-29T12:00:00.123456+00:00",
        "payload": {}
    });
    let complete_pull = RecordingTransport::new(vec![Ok(pull_response_bytes(
        &[server_record_row()],
        &[server_note_row(
            NOTE_ID,
            "first",
            "2026-12-29T12:00:00.123456+00:00",
            None,
        )],
        &[event_row],
        true,
    ))]);
    pull(&mut core, &complete_pull).expect("complete pull");

    let pull_req: PullRequest =
        serde_json::from_slice(&complete_pull.calls()[0].1).expect("parse pull request");
    assert_eq!(pull_req.contract, 1);
    assert_eq!(pull_req.workspace_id, WORKSPACE_ID);

    let ops = core.operations().expect("ops after pull");
    assert_eq!(ops.len(), 1);
    assert_eq!(ops[0].operation_id, parse_uuid(EDIT_ID));
    assert_eq!(ops[0].state, OperationState::Waiting);

    let notes = core
        .read(Read::table("notes").filter_eq("id", json!(NOTE_ID)))
        .expect("read notes after pull");
    assert_eq!(notes[0].get("body_text"), Some(&json!("local edit")));
    assert_eq!(
        notes[0].get("created_at"),
        Some(&json!("2026-12-29T12:00:00.123456+00:00"))
    );

    let events = core.read(Read::table("events")).expect("read events");
    assert_eq!(events.len(), 1);
    assert_eq!(events[0].get("kind"), Some(&json!("note_created")));

    let send_edit = RecordingTransport::new(vec![Ok(accepted_response(EDIT_ID))]);
    send_next(&mut core, &send_edit).expect("accept edit");
    assert_eq!(core.operations().expect("ops before final pull").len(), 1);

    let final_pull = RecordingTransport::new(vec![Ok(pull_response_bytes(
        &[server_record_row()],
        &[server_note_row(
            NOTE_ID,
            "web edit",
            "2026-12-29T12:00:00.123456+00:00",
            Some("2026-12-29T12:05:00.000000+00:00"),
        )],
        &[],
        true,
    ))]);
    pull(&mut core, &final_pull).expect("final pull");

    assert!(core.operations().expect("empty ops").is_empty());
    let final_notes = core
        .read(Read::table("notes").order_by("id", SortDirection::Asc))
        .expect("read final notes");
    assert_eq!(final_notes[0].get("body_text"), Some(&json!("web edit")));
    assert_eq!(
        final_notes[0].get("edited_at"),
        Some(&json!("2026-12-29T12:05:00.000000+00:00"))
    );

    let raw = Connection::open(&db_path).expect("open raw sqlite for cleanup check");
    let op_key_count: i64 = raw
        .query_row("SELECT COUNT(*) FROM operation_keys", [], |row| row.get(0))
        .expect("count operation_keys");
    let base_row_count: i64 = raw
        .query_row("SELECT COUNT(*) FROM base_rows", [], |row| row.get(0))
        .expect("count base_rows");
    assert_eq!(
        op_key_count, 0,
        "retired ops must cascade-delete operation_keys"
    );
    assert_eq!(
        base_row_count, 0,
        "complete pull with empty queue must clear base_rows"
    );
}

#[test]
fn wire_envelopes_deserialize_to_wire_types() {
    let apply_ok: ApplyResponse = serde_json::from_value(json!({
        "operationId": INSERT_ID,
        "status": "accepted",
        "rows": {
            "notes": [server_note_row(NOTE_ID, "initial body", "2026-12-29T12:00:00Z", None)]
        }
    }))
    .expect("parse ApplyResponse accepted");
    assert_eq!(apply_ok.status, ApplyStatus::Accepted);

    let apply_refused: ApplyResponse = serde_json::from_value(json!({
        "operationId": EDIT_ID,
        "status": "refused",
        "reason": "unavailable"
    }))
    .expect("parse ApplyResponse refused");
    assert_eq!(apply_refused.status, ApplyStatus::Refused);

    let pull_request: PullRequest = serde_json::from_value(json!({
        "contract": 1,
        "workspaceId": WORKSPACE_ID
    }))
    .expect("parse PullRequest");
    assert_eq!(pull_request.contract, 1);

    let pull_response: PullResponse = serde_json::from_value(json!({
        "rows": {
            "records": [server_record_row()],
            "notes": [server_note_row(NOTE_ID, "edited", "2026-12-29T12:00:00Z", None)],
            "events": []
        },
        "complete": true
    }))
    .expect("parse PullResponse");
    assert!(pull_response.complete);
}

#[test]
fn errors_and_last_error_never_leak_raw_user_data_or_sql() {
    const SENTINEL: &str = "SENSITIVE_SENTINEL_PAYLOAD_98765";

    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("redacted.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    // Invalid timestamp value must not echo the rejected input.
    let mut bad_ts_op = insert_note_op(INSERT_ID, NOTE_ID, "body");
    bad_ts_op.changes[0]
        .data
        .insert("deleted_at".to_owned(), json!(SENTINEL));
    let ts_err = core
        .submit(bad_ts_op)
        .expect_err("sentinel timestamp must fail");
    assert!(!ts_err.to_string().contains(SENTINEL));

    // Invalid UUID value must not echo the rejected input.
    let mut bad_uuid_op = insert_note_op(INSERT_ID, NOTE_ID, "body");
    bad_uuid_op.operation_id = SENTINEL.to_owned();
    let uuid_err = core
        .submit(bad_uuid_op)
        .expect_err("sentinel uuid must fail");
    assert!(!uuid_err.to_string().contains(SENTINEL));

    // Malformed apply response carrying sensitive text must not leak into SyncError or last_error.
    core.submit(insert_note_op(INSERT_ID, NOTE_ID, "body"))
        .expect("submit valid note");
    let bad_apply = RecordingTransport::new(vec![Ok(
        format!(r#"{{"status": "{SENTINEL}"}}"#).into_bytes()
    )]);
    let send_err = send_next(&mut core, &bad_apply).expect_err("malformed apply must fail");
    assert!(!send_err.to_string().contains(SENTINEL));
    let last_error = core.operations().expect("ops")[0]
        .last_error
        .clone()
        .expect("last_error recorded");
    assert!(!last_error.contains(SENTINEL));

    // Settle the in-flight operation so pull can run, then return malformed pull JSON with sentinel.
    let settle = RecordingTransport::new(vec![Ok(accepted_response(INSERT_ID))]);
    send_next(&mut core, &settle).expect("settle op");

    let bad_pull = RecordingTransport::new(vec![Ok(
        format!(r#"{{"complete": "{SENTINEL}"}}"#).into_bytes()
    )]);
    let pull_err = pull(&mut core, &bad_pull).expect_err("malformed pull must fail");
    assert!(!pull_err.to_string().contains(SENTINEL));

    // SQLite storage errors must not echo trigger messages, SQL, or paths in Display.
    let raw = Connection::open(&db_path).expect("open raw sqlite");
    raw.execute_batch(&format!(
        "CREATE TRIGGER test_sentinel_abort BEFORE INSERT ON operations
         BEGIN
             SELECT RAISE(ABORT, '{SENTINEL}');
         END;"
    ))
    .expect("install sentinel trigger");
    drop(raw);

    let storage_err = core
        .submit(insert_note_op(EDIT_ID, NOTE_ID_TWO, "blocked"))
        .expect_err("trigger abort must fail");
    assert!(matches!(storage_err, SyncError::Storage(_)));
    assert!(!storage_err.to_string().contains(SENTINEL));
}

#[test]
fn pull_accepts_server_infinity_and_extended_year_timestamps_while_submit_still_rejects_them() {
    let dir = TempDir::new().expect("tempdir");
    let mut core = Core::open(
        &dir.path().join("server-timestamps.sqlite"),
        fixture_catalog(),
    )
    .expect("open core");
    let timestamps = [
        None,
        Some("2026-12-29T12:00:00+00:00"),
        Some("infinity"),
        Some("10000-01-01T00:00:00+00:00"),
        Some("-infinity"),
        Some("0001-01-01T00:00:00+00:00 BC"),
    ];
    let notes: Vec<_> = timestamps
        .into_iter()
        .enumerate()
        .map(|(index, deleted_at)| {
            let id = if index == 0 {
                NOTE_ID.to_owned()
            } else {
                Uuid::new_v4().to_string()
            };
            let mut row = server_note_row(&id, "original note", "2026-12-29T11:00:00Z", None);
            row["deleted_at"] = json!(deleted_at);
            row
        })
        .collect();

    let snapshot = |notes: &[Value]| {
        RecordingTransport::new(vec![Ok(pull_response_bytes(
            &[server_record_row()],
            notes,
            &[],
            true,
        ))])
    };
    pull(&mut core, &snapshot(&notes)).expect("pull server-stored timestamps");

    let ascending = [4, 5, 1, 3, 2, 0];
    for (direction, order) in [
        (SortDirection::Asc, ascending),
        (SortDirection::Desc, [0, 2, 3, 1, 5, 4]),
    ] {
        let rows = core
            .read(Read::table("notes").order_by("deleted_at", direction))
            .expect("read ordered timestamps");
        assert_eq!(rows.len(), order.len());
        for (row, index) in rows.iter().zip(order) {
            assert_eq!(row.get("id"), Some(&notes[index]["id"]));
            assert_eq!(row.get("deleted_at"), Some(&notes[index]["deleted_at"]));
        }
    }

    let seq = core.change_seq();
    for invalid in [json!("infinity\0"), json!(123), json!("")] {
        let mut row = notes[0].clone();
        row["deleted_at"] = invalid;
        assert!(matches!(
            pull(&mut core, &snapshot(&[row])),
            Err(SyncError::InvalidValue { .. })
        ));
        assert_eq!(core.change_seq(), seq);
    }

    for invalid in ["infinity", "10000-01-01T00:00:00+00:00"] {
        let data = Map::from_iter([("deleted_at".to_owned(), json!(invalid))]);
        let op = Operation::new(
            Uuid::new_v4(),
            parse_uuid(WORKSPACE_ID),
            vec![Change::update("notes", parse_uuid(NOTE_ID), data)],
        );
        assert!(matches!(
            core.submit(op),
            Err(SyncError::InvalidValue { .. })
        ));
    }

    let live = core
        .read(Read::table("notes").filter_eq("id", json!(NOTE_ID)))
        .expect("read live note");
    assert_eq!(live.len(), 1);
    assert_eq!(live[0].get("deleted_at"), Some(&Value::Null));
    assert_eq!(live[0].get("body"), Some(&notes[0]["body"]));
    assert_eq!(live[0].get("body_text"), Some(&notes[0]["body_text"]));
}

#[test]
fn pull_rejects_cross_workspace_rows_without_mutating_sqlite() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("workspace-isolation.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    let good_pull = RecordingTransport::new(vec![Ok(pull_response_bytes(
        &[server_record_row()],
        &[server_note_row(
            NOTE_ID,
            "trusted",
            "2026-12-29T12:00:00Z",
            None,
        )],
        &[],
        true,
    ))]);
    pull(&mut core, &good_pull).expect("initial valid pull");
    let seq_before = core.change_seq();

    let foreign_ws = Uuid::new_v4().to_string();
    let foreign_note = json!({
        "id": NOTE_ID_TWO,
        "workspace_id": foreign_ws,
        "parent_id": PARENT_ID,
        "author_id": PERSON_ID,
        "body": doc_json("foreign"),
        "body_text": "foreign",
        "body_schema_version": 1,
        "created_at": "2026-12-29T12:05:00Z",
        "updated_at": "2026-12-29T12:05:00Z",
        "edited_at": null,
        "deleted_at": null,
        "pinned": false
    });
    let cross_ws_pull = RecordingTransport::new(vec![Ok(pull_response_bytes(
        &[server_record_row()],
        &[foreign_note],
        &[],
        true,
    ))]);

    let err = pull(&mut core, &cross_ws_pull).expect_err("cross-workspace pull must fail");
    assert!(matches!(err, SyncError::WorkspaceMismatch { .. }));
    assert_eq!(core.change_seq(), seq_before);

    let notes = core
        .read(Read::table("notes"))
        .expect("read preserved notes");
    assert_eq!(notes.len(), 1);
    assert_eq!(notes[0].get("id"), Some(&json!(NOTE_ID)));
    assert_eq!(notes[0].get("body_text"), Some(&json!("trusted")));
}

#[test]
fn catalog_rejects_updatable_identity_columns_and_normalizes_defaults() {
    let dir = TempDir::new().expect("tempdir");

    let mut bad_pk_catalog = fixture_catalog();
    bad_pk_catalog.tables[1].columns[0].write_policy = ColumnWritePolicy::InsertOptionalUpdatable;
    assert!(matches!(
        Core::open(&dir.path().join("bad-pk.sqlite"), bad_pk_catalog),
        Err(SyncError::InvalidCatalog { .. })
    ));

    let mut bad_ws_catalog = fixture_catalog();
    bad_ws_catalog.tables[1].columns[1].write_policy = ColumnWritePolicy::InsertOptionalUpdatable;
    assert!(matches!(
        Core::open(&dir.path().join("bad-ws.sqlite"), bad_ws_catalog),
        Err(SyncError::InvalidCatalog { .. })
    ));

    // Uppercase UUID default is normalized to canonical lowercase on open and insert.
    let uppercase_author = "11111111-1111-4111-8111-ABCDEFABCDEF";
    let expected_lowercase = "11111111-1111-4111-8111-abcdefabcdef";
    let mut upper_catalog = fixture_catalog();
    upper_catalog.tables[1].columns[3].default_value =
        Some(ColumnDefault::Literal(json!(uppercase_author)));

    let mut core = Core::open(&dir.path().join("norm-default.sqlite"), upper_catalog)
        .expect("open catalog with uppercase UUID default");
    assert_eq!(
        core.catalog().tables[1].columns[3].default_value,
        Some(ColumnDefault::Literal(json!(expected_lowercase)))
    );

    core.submit(insert_note_op(INSERT_ID, NOTE_ID, "default author"))
        .expect("insert using normalized default");
    let row = &core
        .read(Read::table("notes").filter_eq("id", json!(NOTE_ID)))
        .expect("read inserted row")[0];
    assert_eq!(row.get("author_id"), Some(&json!(expected_lowercase)));

    // Updating primary key or workspace column is always rejected.
    let mut pk_update = Map::new();
    pk_update.insert("id".to_owned(), json!(NOTE_ID_TWO));
    assert!(matches!(
        core.submit(Operation::new(
            parse_uuid(EDIT_ID),
            parse_uuid(WORKSPACE_ID),
            vec![Change::update("notes", parse_uuid(NOTE_ID), pk_update)],
        )),
        Err(SyncError::ColumnNotWritable { .. })
    ));

    let mut ws_update = Map::new();
    ws_update.insert("workspace_id".to_owned(), json!(WORKSPACE_ID));
    assert!(matches!(
        core.submit(Operation::new(
            parse_uuid(THIRD_OP_ID),
            parse_uuid(WORKSPACE_ID),
            vec![Change::update("notes", parse_uuid(NOTE_ID), ws_update)],
        )),
        Err(SyncError::ColumnNotWritable { .. })
    ));
}

#[test]
fn timestamps_sort_and_filter_by_utc_instant_while_preserving_original_strings() {
    let raw = std::fs::read_to_string(wire_fixture_path()).expect("read wire.json");
    let fixture: Value = serde_json::from_str(&raw).expect("parse wire.json");
    let valid_timestamps: Vec<String> = fixture["values"]["timestamps"]["valid"]
        .as_array()
        .expect("values.timestamps.valid")
        .iter()
        .map(|v| v.as_str().expect("timestamp string").to_owned())
        .collect();

    // Include `.123Z` beside `.123456+00:00` and `-05:00` to catch lexical string ordering bugs.
    let mut all_timestamps = valid_timestamps;
    all_timestamps.push("2026-12-29T12:34:56.123Z".to_owned());

    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("timestamps.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    let pulled_notes: Vec<Value> = all_timestamps
        .iter()
        .enumerate()
        .map(|(idx, ts)| {
            let id = Uuid::new_v4().to_string();
            server_note_row(&id, &format!("ts-{idx}"), ts, None)
        })
        .collect();

    let seed =
        RecordingTransport::new(vec![Ok(pull_response_bytes(&[], &pulled_notes, &[], true))]);
    pull(&mut core, &seed).expect("seed timestamp rows");

    let ordered_asc = core
        .read(Read::table("notes").order_by("created_at", SortDirection::Asc))
        .expect("order timestamps asc");
    let asc_strings: Vec<&str> = ordered_asc
        .iter()
        .map(|r| r["created_at"].as_str().expect("timestamp"))
        .collect();
    assert_eq!(
        asc_strings,
        vec![
            "2024-02-29T23:59:59.999999+02:30",
            "2026-12-29T12:00:00Z",
            "2026-12-29T12:34:56.123Z",
            "2026-12-29T07:34:56.5-05:00",
            "2026-12-29T12:34:56.789123+00:00",
        ]
    );

    // Eq compares UTC instants across offsets and preserves the stored string verbatim.
    let eq_rows = core
        .read(Read::table("notes").filter_eq("created_at", json!("2026-12-29T12:34:56.500000Z")))
        .expect("filter eq across offsets");
    assert_eq!(eq_rows.len(), 1);
    assert_eq!(
        eq_rows[0].get("created_at"),
        Some(&json!("2026-12-29T07:34:56.5-05:00"))
    );

    // Lt compares UTC instants across offsets and fractional lengths.
    let lt_rows = core
        .read(
            Read::table("notes")
                .filter(Filter {
                    column: "created_at".to_owned(),
                    op: FilterOp::Lt(json!("2026-12-29T12:34:56.5Z")),
                })
                .order_by("created_at", SortDirection::Asc),
        )
        .expect("filter lt");
    let lt_strings: Vec<&str> = lt_rows
        .iter()
        .map(|r| r["created_at"].as_str().expect("timestamp"))
        .collect();
    assert_eq!(
        lt_strings,
        vec![
            "2024-02-29T23:59:59.999999+02:30",
            "2026-12-29T12:00:00Z",
            "2026-12-29T12:34:56.123Z",
        ]
    );

    // Gt compares UTC instants across offsets and fractional lengths.
    let gt_rows = core
        .read(
            Read::table("notes")
                .filter(Filter {
                    column: "created_at".to_owned(),
                    op: FilterOp::Gt(json!("2026-12-29T07:34:56.123-05:00")),
                })
                .order_by("created_at", SortDirection::Asc),
        )
        .expect("filter gt");
    let gt_strings: Vec<&str> = gt_rows
        .iter()
        .map(|r| r["created_at"].as_str().expect("timestamp"))
        .collect();
    assert_eq!(
        gt_strings,
        vec![
            "2026-12-29T07:34:56.5-05:00",
            "2026-12-29T12:34:56.789123+00:00",
        ]
    );
}

#[test]
fn send_next_persists_sending_state_before_transport_dispatch() {
    struct InspectingTransport {
        db_path: PathBuf,
        expected_op_id: String,
    }

    impl Transport for InspectingTransport {
        fn request(&self, route: Route, _bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
            assert_eq!(route, Route::Apply);
            let reader =
                Connection::open_with_flags(&self.db_path, OpenFlags::SQLITE_OPEN_READ_ONLY)
                    .expect("open independent read-only connection during dispatch");
            let (state, attempts): (String, i64) = reader
                .query_row(
                    "SELECT state, attempts FROM operations WHERE operation_id = ?1",
                    [self.expected_op_id.as_str()],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .expect("operation must be durably persisted before dispatch");
            assert_eq!(state, "sending");
            assert_eq!(attempts, 1);
            Ok(accepted_response(&self.expected_op_id))
        }
    }

    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("pre-dispatch.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    core.submit(insert_note_op(INSERT_ID, NOTE_ID, "durable before send"))
        .expect("submit");

    let transport = InspectingTransport {
        db_path,
        expected_op_id: INSERT_ID.to_owned(),
    };
    send_next(&mut core, &transport).expect("send succeeds after pre-dispatch check");
    assert_eq!(
        core.operations().expect("ops")[0].state,
        OperationState::Accepted
    );
}

fn assert_fixture_timestamps_and_uuids(core: &mut Core, values: &Value) {
    for (idx, bad_ts) in values["timestamps"]["invalid"]
        .as_array()
        .expect("invalid timestamps")
        .iter()
        .enumerate()
    {
        let mut data = Map::new();
        data.insert("deleted_at".to_owned(), bad_ts.clone());
        let op = Operation::new(
            Uuid::new_v4(),
            parse_uuid(WORKSPACE_ID),
            vec![Change::update("notes", parse_uuid(NOTE_ID), data)],
        );
        assert!(
            matches!(core.submit(op), Err(SyncError::InvalidValue { .. })),
            "invalid timestamp case {idx} ({bad_ts}) must be rejected"
        );
    }

    for valid_ts in values["timestamps"]["valid"]
        .as_array()
        .expect("valid timestamps")
    {
        let mut data = Map::new();
        data.insert("deleted_at".to_owned(), valid_ts.clone());
        let op = Operation::new(
            Uuid::new_v4(),
            parse_uuid(WORKSPACE_ID),
            vec![Change::update("notes", parse_uuid(NOTE_ID), data)],
        );
        core.submit(op).expect("valid timestamp must be accepted");
        let current = &core
            .read(Read::table("notes").filter_eq("id", json!(NOTE_ID)))
            .expect("read timestamp")[0];
        assert_eq!(current.get("deleted_at"), Some(valid_ts));
    }

    for bad_uuid in values["uuids"]["invalid"]
        .as_array()
        .expect("invalid uuids")
    {
        let mut op = insert_note_op(INSERT_ID, NOTE_ID_TWO, "bad uuid");
        bad_uuid
            .as_str()
            .expect("string")
            .clone_into(&mut op.operation_id);
        assert!(matches!(
            core.submit(op),
            Err(SyncError::InvalidUuid { .. })
        ));
    }
}

#[test]
fn wire_fixture_values_round_trip_through_sqlite_without_loss() {
    let raw = std::fs::read_to_string(wire_fixture_path()).expect("read wire.json");
    let fixture: Value = serde_json::from_str(&raw).expect("parse wire.json");
    let values = fixture
        .get("values")
        .expect("wire.json must have top-level values key");

    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("wire-values.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    let structured_doc = values
        .get("structuredDocument")
        .expect("structuredDocument")
        .clone();
    let unicode_text = values["scalars"]["unicodeText"]
        .as_str()
        .expect("unicodeText");

    let mut insert_data = values["nullVsMissing"]["insertWithExplicitNull"]
        .as_object()
        .expect("insertWithExplicitNull object")
        .clone();
    insert_data.insert("body".to_owned(), structured_doc.clone());
    insert_data.insert("body_text".to_owned(), json!(unicode_text));
    insert_data.insert("pinned".to_owned(), json!(true));

    core.submit(Operation::new(
        parse_uuid(INSERT_ID),
        parse_uuid(WORKSPACE_ID),
        vec![Change::insert("notes", parse_uuid(NOTE_ID), insert_data)],
    ))
    .expect("submit structured document and explicit null");

    let omit_update = values["nullVsMissing"]["updateOmittingNullable"]
        .as_object()
        .expect("updateOmittingNullable object")
        .clone();
    core.submit(Operation::new(
        parse_uuid(EDIT_ID),
        parse_uuid(WORKSPACE_ID),
        vec![Change::update("notes", parse_uuid(NOTE_ID), omit_update)],
    ))
    .expect("submit partial update");

    drop(core);
    let mut reopened = Core::open(&db_path, fixture_catalog()).expect("reopen core");
    let row = &reopened
        .read(
            Read::table("notes")
                .filter_eq("id", json!(NOTE_ID))
                .filter(Filter {
                    column: "deleted_at".to_owned(),
                    op: FilterOp::IsNull,
                }),
        )
        .expect("read reopened note")[0];

    assert_eq!(row.get("body"), Some(&structured_doc));
    assert_eq!(row.get("body_text"), Some(&json!("updated text only")));
    assert_eq!(row.get("deleted_at"), Some(&Value::Null));
    assert_eq!(row.get("pinned"), Some(&json!(true)));

    let null_update = values["nullVsMissing"]["updateSettingExplicitNull"]
        .as_object()
        .expect("updateSettingExplicitNull object")
        .clone();
    let expected_deleted_at = null_update
        .get("deleted_at")
        .expect("deleted_at fixture")
        .clone();
    reopened
        .submit(Operation::new(
            parse_uuid(THIRD_OP_ID),
            parse_uuid(WORKSPACE_ID),
            vec![Change::update("notes", parse_uuid(NOTE_ID), null_update)],
        ))
        .expect("submit explicit null update");

    let cleared = &reopened
        .read(
            Read::table("notes")
                .filter_eq("id", json!(NOTE_ID))
                .filter(Filter {
                    column: "deleted_at".to_owned(),
                    op: FilterOp::IsNotNull,
                }),
        )
        .expect("read soft-deleted note")[0];
    assert_eq!(cleared.get("body"), Some(&Value::Null));
    assert_eq!(cleared.get("body_text"), Some(&Value::Null));
    assert_eq!(cleared.get("deleted_at"), Some(&expected_deleted_at));

    assert_fixture_timestamps_and_uuids(&mut reopened, values);
}

#[test]
fn six_ports_and_signal_control_preserve_lifecycle_order() {
    let input_json = r#"["start","foreground","wake","network","beforeClose","beforeUpdate"]"#;
    let events: Vec<SignalKind> = serde_json::from_str(input_json).expect("parse signal kinds");
    let mut control = SignalControl::from_events(events.clone());

    let observed = observe_signals(&mut control);
    assert_eq!(observed, events);
    assert_eq!(control.observed(), events.as_slice());
    assert_eq!(
        serde_json::to_string(&observed).expect("serialize observed signals"),
        input_json
    );

    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("host.sqlite");
    let mut host = Core::open(&db_path, fixture_catalog()).expect("open host");
    assert_eq!(Host::change_seq(&host), 0);
    Host::submit(&mut host, insert_note_op(INSERT_ID, NOTE_ID, "via host")).expect("host submit");
    assert_eq!(Host::change_seq(&host), 1);
    let changes = Host::changes_since(&host, 0);
    assert_eq!(changes.len(), 1);
    assert_eq!(changes[0].tables, vec!["notes".to_owned()]);

    let person = parse_uuid(PERSON_ID);
    let session = StubSession::online(person);
    assert_eq!(session.state(), SessionState::Online { person_id: person });
    assert_eq!(session.person_id(), Some(person));

    let mut profile = StubProfile::new(dir.path());
    let loc = profile
        .open_exclusive("project-1", person)
        .expect("open exclusive profile");
    assert!(profile.open_exclusive("project-1", person).is_err());
    profile.close(&loc).expect("close profile");
    profile.delete(&loc).expect("delete profile");

    let mut files = StubFiles::new(1024 * 1024);
    let file_id = Uuid::new_v4();
    let published = files
        .publish_complete(file_id, b"parquet-bytes", "digest-abc")
        .expect("publish complete file");
    assert_eq!(published.byte_len, 13);
    assert_eq!(
        files.locate_complete(file_id).expect("locate"),
        Some(published.clone())
    );
    assert_eq!(files.free_space_bytes().expect("free space"), 1024 * 1024);

    let mut engine = StubLocalDataEngine::new();
    let imported = engine
        .import_file(file_id, "source-handle-1")
        .expect("stub import");
    assert_eq!(imported.output_file.file_id, file_id);
    let query = engine
        .open_query(std::slice::from_ref(&published))
        .expect("open query handle");
    assert_eq!(query.allowed_files, vec![published]);
    engine.close_query(&query).expect("close query handle");
}

fn catalog_with_json_note_column() -> Catalog {
    let mut catalog = fixture_catalog();
    catalog.tables[1].columns.push(writable_col(
        "metadata",
        ColumnType::Json,
        true,
        ColumnWritePolicy::InsertOptionalUpdatable,
        None,
    ));
    catalog
}

fn assert_invalid_value(res: Result<Receipt, SyncError>, expected_column: &str) {
    match res {
        Err(SyncError::InvalidValue { table, column, .. }) => {
            assert_eq!(table, "notes");
            assert_eq!(column, expected_column);
        }
        other => {
            panic!("expected SyncError::InvalidValue for notes.{expected_column}, got {other:?}")
        }
    }
}

#[test]
fn submit_rejects_nul_character_in_text_json_values_and_keys_but_allows_literal_escape() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("nul-validation.sqlite");
    let mut core = Core::open(&db_path, catalog_with_json_note_column()).expect("open core");

    let mut plain_text_op = insert_note_op(INSERT_ID, NOTE_ID, "clean");
    plain_text_op.changes[0]
        .data
        .insert("body_text".to_owned(), json!("hello\0world"));
    assert_invalid_value(core.submit(plain_text_op), "body_text");

    let mut nested_json_value_op = insert_note_op(INSERT_ID, NOTE_ID, "clean");
    nested_json_value_op.changes[0]
        .data
        .insert("body".to_owned(), doc_json("nested\0nul"));
    assert_invalid_value(core.submit(nested_json_value_op), "body");

    let mut nested_json_key_op = insert_note_op(INSERT_ID, NOTE_ID, "clean");
    nested_json_key_op.changes[0].data.insert(
        "body".to_owned(),
        json!({ "type": "doc", "meta": { "bad\0key": "ok" } }),
    );
    assert_invalid_value(core.submit(nested_json_key_op), "body");

    let mut nested_array_in_object_op = insert_note_op(INSERT_ID, NOTE_ID, "clean");
    nested_array_in_object_op.changes[0].data.insert(
        "body".to_owned(),
        json!({ "type": "doc", "items": ["ok", { "k": "a\0b" }] }),
    );
    assert_invalid_value(core.submit(nested_array_in_object_op), "body");

    let mut json_column_array_op = insert_note_op(INSERT_ID, NOTE_ID, "clean");
    json_column_array_op.changes[0]
        .data
        .insert("metadata".to_owned(), json!(["ok", { "k": "a\0b" }]));
    assert_invalid_value(core.submit(json_column_array_op), "metadata");

    assert!(
        core.operations().expect("read ops").is_empty(),
        "rejected submits must leave operations queue empty"
    );
    assert!(
        core.read(Read::table("notes"))
            .expect("read notes")
            .is_empty(),
        "rejected submits must leave notes table empty"
    );

    let literal_escape = r"\u0000";
    assert_eq!(literal_escape.len(), 6);
    let mut allowed_op = insert_note_op(INSERT_ID, NOTE_ID, literal_escape);
    allowed_op.changes[0].data.insert(
        "metadata".to_owned(),
        json!(["ok", { "k": literal_escape }]),
    );
    let receipt = core
        .submit(allowed_op)
        .expect("literal \\u0000 escape string must be accepted");
    assert_eq!(receipt.operation_id, parse_uuid(INSERT_ID));
    assert_eq!(receipt.rows.len(), 1);

    drop(core);
    let mut reopened = Core::open(&db_path, catalog_with_json_note_column()).expect("reopen core");
    let rows = reopened
        .read(Read::table("notes").filter_eq("id", json!(NOTE_ID)))
        .expect("read reopened note");
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].get("body_text"), Some(&json!(literal_escape)));
    assert_eq!(rows[0].get("body"), Some(&doc_json(literal_escape)));
    assert_eq!(
        rows[0].get("metadata"),
        Some(&json!(["ok", { "k": literal_escape }]))
    );

    let mut bad_update = edit_note_op(EDIT_ID, NOTE_ID, "clean");
    bad_update.changes[0]
        .data
        .insert("body_text".to_owned(), json!("bad\0edit"));
    assert_invalid_value(reopened.submit(bad_update), "body_text");
    assert_eq!(reopened.operations().expect("read ops").len(), 1);
}

#[test]
fn nullable_timestamp_order_by_matches_postgres_nulls_semantics_with_limit_and_offset() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("nullable-order.sqlite");
    let mut core = Core::open(&db_path, fixture_catalog()).expect("open core");

    let id1 = "33333333-3333-4333-8333-333333333331";
    let id2 = "33333333-3333-4333-8333-333333333332";
    let id3 = "33333333-3333-4333-8333-333333333333";
    let id4 = "33333333-3333-4333-8333-333333333334";

    let seed_pull = RecordingTransport::new(vec![Ok(pull_response_bytes(
        &[server_record_row()],
        &[
            server_note_row(id1, "unedited one", "2026-12-29T11:00:00Z", None),
            server_note_row(
                id2,
                "edited earlier",
                "2026-12-29T11:01:00Z",
                Some("2026-12-29T12:00:00Z"),
            ),
            server_note_row(
                id3,
                "edited later offset",
                "2026-12-29T11:02:00Z",
                Some("2026-12-29T07:30:00-05:00"),
            ),
            server_note_row(id4, "unedited two", "2026-12-29T11:03:00Z", None),
        ],
        &[],
        true,
    ))]);
    pull(&mut core, &seed_pull).expect("seed pull");

    let read_ids = |query: Read| -> Vec<String> {
        core.read(query)
            .expect("read ordered notes")
            .into_iter()
            .map(|row| {
                row.get("id")
                    .and_then(Value::as_str)
                    .expect("note id must be a string")
                    .to_owned()
            })
            .collect()
    };

    assert_eq!(
        read_ids(
            Read::table("notes")
                .order_by("edited_at", SortDirection::Asc)
                .order_by("id", SortDirection::Asc)
        ),
        vec![id2, id3, id1, id4]
    );

    assert_eq!(
        read_ids(
            Read::table("notes")
                .order_by("edited_at", SortDirection::Desc)
                .order_by("id", SortDirection::Asc)
        ),
        vec![id1, id4, id3, id2]
    );

    assert_eq!(
        read_ids(
            Read::table("notes")
                .order_by("edited_at", SortDirection::Asc)
                .order_by("id", SortDirection::Asc)
                .limit(2)
                .offset(1)
        ),
        vec![id3, id1]
    );

    assert_eq!(
        read_ids(
            Read::table("notes")
                .order_by("edited_at", SortDirection::Desc)
                .order_by("id", SortDirection::Asc)
                .limit(2)
                .offset(1)
        ),
        vec![id4, id3]
    );
}

fn submitted_at_catalog() -> Catalog {
    let mut catalog = fixture_catalog();
    for col in &mut catalog.tables[1].columns {
        if col.name == "created_at" || col.name == "updated_at" {
            col.nullable = false;
            col.default_value = Some(ColumnDefault::SubmittedAt);
        }
    }
    catalog
}

fn read_note_id_timestamps(core: &Core) -> Vec<(String, String, String)> {
    core.read(Read::table("notes").order_by("created_at", SortDirection::Desc))
        .expect("read notes ordered by created_at desc")
        .into_iter()
        .map(|row| {
            let id = row["id"].as_str().expect("id string").to_owned();
            let created_at = row["created_at"]
                .as_str()
                .expect("created_at string")
                .to_owned();
            let updated_at = row["updated_at"]
                .as_str()
                .expect("updated_at string")
                .to_owned();
            (id, created_at, updated_at)
        })
        .collect()
}

fn assert_retirement_preserves_submitted_at_watermark(
    mut core: Core,
    db_path: &Path,
    prev_ts: &str,
) {
    let future_ts = "2099-01-01T00:00:00.000000+00:00";
    assert!(prev_ts < future_ts);

    let raw = Connection::open(db_path).expect("open raw sqlite");
    raw.execute(
        "UPDATE state SET last_submitted_at = ?1 WHERE id = 1",
        [future_ts],
    )
    .expect("seed future last_submitted_at");
    drop(raw);

    assert_eq!(
        core.status()
            .expect("status before retirement")
            .accepted_count,
        3
    );
    let retire_pull = RecordingTransport::new(vec![Ok(pull_response_bytes(&[], &[], &[], true))]);
    pull(&mut core, &retire_pull).expect("retire accepted ops");
    let operations = core.operations().expect("operations after retirement");
    assert_eq!(operations.len(), 1);
    assert_eq!(operations[0].state, OperationState::Refused);
    drop(core);

    let mut reopened = Core::open(db_path, submitted_at_catalog()).expect("reopen after retire");
    let receipt = reopened
        .submit(insert_note_op(
            &Uuid::new_v4().to_string(),
            &Uuid::new_v4().to_string(),
            "note D",
        ))
        .expect("submit after backward clock skew");
    assert_eq!(
        receipt.rows[0]["created_at"],
        json!("2099-01-01T00:00:00.000001+00:00")
    );
}

#[test]
fn waiting_inserts_preserve_distinct_submitted_at_across_pull_refusal_and_restart() {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("submitted-at.sqlite");
    let mut core = Core::open(&db_path, submitted_at_catalog()).expect("open core");

    let first_op_id = Uuid::new_v4().to_string();
    let second_op_id = Uuid::new_v4().to_string();
    let third_op_id = Uuid::new_v4().to_string();
    let edit_first_op_id = Uuid::new_v4().to_string();
    let third_note_id = Uuid::new_v4().to_string();

    let first_receipt = core
        .submit(insert_note_op(&first_op_id, NOTE_ID, "note A"))
        .expect("submit insert A");
    let second_receipt = core
        .submit(insert_note_op(&second_op_id, NOTE_ID_TWO, "note B"))
        .expect("submit insert B");

    let first_ts = first_receipt.rows[0]["created_at"]
        .as_str()
        .expect("first_ts")
        .to_owned();
    let second_ts = second_receipt.rows[0]["created_at"]
        .as_str()
        .expect("second_ts")
        .to_owned();
    assert_eq!(first_receipt.rows[0]["updated_at"], json!(first_ts));
    assert_eq!(second_receipt.rows[0]["updated_at"], json!(second_ts));
    assert!(
        first_ts < second_ts,
        "back-to-back inserts must get strictly increasing submitted_at ({first_ts} vs {second_ts})"
    );

    let expected_ab = vec![
        (NOTE_ID_TWO.to_owned(), second_ts.clone(), second_ts.clone()),
        (NOTE_ID.to_owned(), first_ts.clone(), first_ts.clone()),
    ];

    let empty_pull = RecordingTransport::new(vec![Ok(pull_response_bytes(&[], &[], &[], true))]);
    pull(&mut core, &empty_pull).expect("pull empty snapshot while A and B are waiting");
    assert_eq!(read_note_id_timestamps(&core), expected_ab);

    // Reopen, advance wall clock, and pull again while A and B are still waiting.
    drop(core);
    thread::sleep(Duration::from_millis(5));
    let mut core = Core::open(&db_path, submitted_at_catalog()).expect("reopen core");
    let pull_after_reopen =
        RecordingTransport::new(vec![Ok(pull_response_bytes(&[], &[], &[], true))]);
    pull(&mut core, &pull_after_reopen).expect("pull after restart while A and B are waiting");
    assert_eq!(read_note_id_timestamps(&core), expected_ab);

    // Submit insert C after restart -> strictly greater than second_ts.
    let third_receipt = core
        .submit(insert_note_op(&third_op_id, &third_note_id, "note C"))
        .expect("submit insert C");
    let third_ts = third_receipt.rows[0]["created_at"]
        .as_str()
        .expect("third_ts")
        .to_owned();
    assert!(
        third_ts > second_ts,
        "post-restart insert must advance submitted_at past second_ts ({second_ts} vs {third_ts})"
    );

    // Submit an edit to A, accept A/B/C without pulling, then refuse the edit to A:
    // refusal replays A's insert from operations and must preserve exact first_ts.
    core.submit(edit_note_op(
        &edit_first_op_id,
        NOTE_ID,
        "refused edit of A",
    ))
    .expect("submit edit to A");
    let send_transport = RecordingTransport::new(vec![
        Ok(accepted_response(&first_op_id)),
        Ok(accepted_response(&second_op_id)),
        Ok(accepted_response(&third_op_id)),
        Ok(refused_response(&edit_first_op_id, "forbidden")),
    ]);
    send_next(&mut core, &send_transport).expect("accept A");
    send_next(&mut core, &send_transport).expect("accept B");
    send_next(&mut core, &send_transport).expect("accept C");
    thread::sleep(Duration::from_millis(5));
    send_next(&mut core, &send_transport).expect("refuse edit of A");

    assert_eq!(
        read_note_id_timestamps(&core),
        vec![
            (third_note_id, third_ts.clone(), third_ts.clone()),
            (NOTE_ID_TWO.to_owned(), second_ts.clone(), second_ts),
            (NOTE_ID.to_owned(), first_ts.clone(), first_ts),
        ]
    );
    let note_a = &core
        .read(Read::table("notes").filter_eq("id", json!(NOTE_ID)))
        .expect("read reverted note A")[0];
    assert_eq!(note_a.get("body_text"), Some(&json!("note A")));

    assert_retirement_preserves_submitted_at_watermark(core, &db_path, &third_ts);
}

#[test]
fn catalog_rejects_submitted_at_on_non_timestamp_column() {
    let dir = TempDir::new().expect("tempdir");
    let mut bad_catalog = fixture_catalog();
    let body_text_col = bad_catalog.tables[1]
        .columns
        .iter_mut()
        .find(|col| col.name == "body_text")
        .expect("body_text column must exist");
    body_text_col.default_value = Some(ColumnDefault::SubmittedAt);

    assert!(matches!(
        Core::open(&dir.path().join("bad-submitted-at.sqlite"), bad_catalog),
        Err(SyncError::InvalidCatalog { .. })
    ));

    let literal_json =
        serde_json::to_value(ColumnDefault::Literal(json!(1))).expect("serialize Literal");
    assert_eq!(literal_json, json!({ "kind": "literal", "value": 1 }));
    let submitted_json =
        serde_json::to_value(ColumnDefault::SubmittedAt).expect("serialize SubmittedAt");
    assert_eq!(submitted_json, json!({ "kind": "submitted_at" }));
    assert_eq!(
        serde_json::from_value::<ColumnDefault>(submitted_json).expect("deserialize SubmittedAt"),
        ColumnDefault::SubmittedAt
    );
}

#[test]
fn change_events_are_bounded_and_noop_pull_emits_no_event() {
    let dir = TempDir::new().expect("tempdir");
    let mut core =
        Core::open(&dir.path().join("workspace.sqlite"), fixture_catalog()).expect("open core");
    core.submit(insert_note_op(INSERT_ID, NOTE_ID, "first"))
        .expect("insert note");
    for index in 0..300 {
        let op_id = Uuid::new_v4().to_string();
        core.submit(edit_note_op(&op_id, NOTE_ID, &format!("edit {index}")))
            .expect("edit note");
    }
    let events = core.changes_since(0);
    assert!(events.len() <= 256, "retained {} events", events.len());
    assert_eq!(
        events.last().map(|event| event.seq),
        Some(core.change_seq())
    );

    let snapshot = pull_response_bytes(&[server_record_row()], &[], &[], true);
    let transport = RecordingTransport::new(vec![Ok(snapshot.clone()), Ok(snapshot)]);
    let seq_before_first_pull = core.change_seq();
    pull(&mut core, &transport).expect("install initial snapshot with waiting overlays");
    assert_eq!(
        core.changes_since(seq_before_first_pull)[0].tables,
        ["records"]
    );
    let seq_before = core.change_seq();
    pull(&mut core, &transport).expect("install identical snapshot with waiting overlays");
    assert_eq!(core.change_seq(), seq_before);
    assert!(core.changes_since(seq_before).is_empty());
}

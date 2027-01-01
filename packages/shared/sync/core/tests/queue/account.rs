use OperationState::{Refused, Waiting};
use sync_core::SyncError;
use sync_core::send::next_send_at;

use super::*;

const RENAME: Uuid = id(120);

fn workspaces() -> Value {
    json!({"name": "workspaces", "primaryKey": "id", "writable": true, "deletable": false,
    "scope": {"account": true}, "columns": [
        {"name": "id", "columnType": "uuid", "nullable": false,
            "writePolicy": "insert_optional"},
        column("name", "text", "insert_optional_updatable"),
    ]})
}

/// A store with the workspaces of the person, of which one is downloaded.
fn account_core() -> (Core, Computer) {
    let computer = Computer::new(catalog_with(vec![workspaces()]).for_account());
    let mut core = computer.open();
    let workspace = json!({"id": WORKSPACE, "name": "on the server"});
    let changes = json!({"workspaces": [{"key": WORKSPACE, "version": "1", "row": workspace}]});
    download(&mut core, &changes);
    (core, computer)
}

fn rename(name: &str) -> Change {
    Change::update("workspaces", WORKSPACE, object(json!({"name": name})))
}

fn rename_workspace(name: &str) -> Operation {
    Operation::new(RENAME, None, vec![rename(name)])
}

fn claimed_json(core: &mut Core) -> Value {
    let attempt = claimed(core, Instant::now());
    serde_json::from_slice(attempt.request_bytes()).expect("request JSON")
}

#[test]
fn an_account_edit_is_sent_without_a_workspace() {
    let (mut core, computer) = account_core();
    core.submit(rename_workspace("Renamed")).expect("save");
    let workspace = row(&core, "workspaces", WORKSPACE).expect("a visible workspace");
    assert_eq!(workspace["name"], "Renamed");

    drop(core);
    let mut core = computer.open();
    let operations = core.operations().expect("operations");
    assert_eq!(operations[0].workspace_id, None);
    let request = claimed_json(&mut core);
    assert_eq!(request.get("workspaceId"), Some(&Value::Null));
}

#[test]
fn an_edit_that_names_the_wrong_scope_is_not_saved() {
    let (mut account, _computer) = account_core();
    let with_workspace = Operation::new(RENAME, Some(WORKSPACE), vec![rename("Renamed")]);
    let result = account.submit(with_workspace);
    assert!(
        matches!(
            result,
            Err(SyncError::WorkspaceMismatch { expected: None, actual }) if actual == WORKSPACE
        ),
        "{result:?}"
    );

    let (mut workspace, _computer) = downloaded_core();
    let mut without_workspace = edit_title(NOTE, "first");
    without_workspace.workspace_id = None;
    let result = workspace.submit(without_workspace);
    assert!(
        matches!(result, Err(SyncError::InvalidUuid { .. })),
        "{result:?}"
    );
    assert_eq!([states(&account), states(&workspace)], [[], []]);
}

#[test]
fn an_edit_that_mixes_account_and_workspace_records_is_not_saved() {
    let (account, _account_computer) = account_core();
    let (workspace, _workspace_computer) = downloaded_core();
    let edit = edit_title(NOTE, "first").changes.remove(0);
    for (mut core, workspace_id) in [(account, None), (workspace, Some(WORKSPACE))] {
        let changes = vec![rename("Renamed"), edit.clone()];
        let result = core.submit(Operation::new(RENAME, workspace_id, changes));
        assert!(
            matches!(result, Err(SyncError::UnknownTable { .. })),
            "{result:?}"
        );
        assert_eq!(states(&core), []);
    }
}

#[test]
fn a_refused_account_edit_can_be_corrected() {
    let (mut core, _computer) = account_core();
    core.submit(rename_workspace("Renamed")).expect("save");
    refuse_next(&mut core, "constraint_violation");
    let correction = Operation::new(id(121), None, vec![rename("Renamed again")]);
    core.resolve(RENAME, Resolution::Fix(correction))
        .expect("fix");
    assert_eq!(send_all(&mut core), [id(121)]);
    let workspace = row(&core, "workspaces", WORKSPACE).expect("a visible workspace");
    assert_eq!(workspace["name"], "Renamed again");
}

/// Refuses the first edit of a line, saves another and lets it fail.
fn stop_line(core: &mut Core, stopping_operation: Operation) {
    refuse_next(core, "forbidden");
    core.submit(stopping_operation).expect("save");
    let server = Answers(|_: &Value| Err(DeliveryError::unknown("timeout")));
    send_next(core, &server).expect_err("the reply is lost");
    assert!(next_send_at(core).is_some());
    assert_eq!(claim_id(core), None, "the line waits");
}

#[test]
fn a_stopped_line_does_not_stop_the_other_one() {
    for is_account_stopped in [true, false] {
        let (mut account, _account_computer) = account_core();
        let (mut workspace, _workspace_computer) = downloaded_core();
        account.submit(rename_workspace("Renamed")).expect("save");
        workspace.submit(insert_comment(COMMENT)).expect("save");

        let (open, expected) = if is_account_stopped {
            let again = Operation::new(id(121), None, vec![rename("Again")]);
            stop_line(&mut account, again);
            assert_eq!(states(&account)[0], Refused);
            (&mut workspace, COMMENT_OPERATION)
        } else {
            stop_line(&mut workspace, edit_title(NOTE, "later"));
            (&mut account, RENAME)
        };
        assert_eq!(states(open), [Waiting]);
        assert_eq!(claim_id(open), Some(expected));
    }
}

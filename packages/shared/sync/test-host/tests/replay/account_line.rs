//! The account and the workspace each send their own line of edits.

use super::held_pull::assert_code;
use super::visible_rows::{Role, SharedWorkspace, damage_waiting_edit};
use super::*;

/// A request that cannot be read, so its line sends nothing.
const UNREADABLE: &str = "CAST('{}' AS BLOB)";

fn sync_with_a_stopped_line(host: &SpawnedHost) {
    let (status, body) = host.control_post("/control/sync");
    assert_eq!((status, &body["code"]), (500, &json!("sync_failed")));
}

/// Returns the workspace of each stored edit.
fn owners(host: &SpawnedHost) -> Vec<Value> {
    let operations = list_operations(host);
    operations
        .iter()
        .map(|operation| operation["workspaceId"].clone())
        .collect()
}

#[test]
fn a_workspace_is_renamed_while_the_workspace_line_is_stopped() {
    let shared = SharedWorkspace::with_role(Role::Owner);
    let workspace_id = shared.fixture().workspace_id;
    let host = shared.spawn(false);
    host.download();
    shared.rename_dataset_locally(&host, "Stopped");
    damage_waiting_edit(&shared.workspace.db_path(), UNREADABLE);
    shared.rename_workspace_locally(&host, "Renamed");

    sync_with_a_stopped_line(&host);

    assert_eq!(shared.read_workspace_name(), "Renamed");
    assert_eq!(owners(&host), [json!(workspace_id)]);
}

#[test]
fn a_comment_is_sent_while_the_account_line_is_stopped() {
    let shared = SharedWorkspace::with_role(Role::Owner);
    let fixture = shared.fixture();
    let host = shared.spawn(false);
    host.download();
    shared.rename_workspace_locally(&host, "Stopped");
    let account_path = shared.workspace.dir.path().join("account.sqlite");
    damage_waiting_edit(&account_path, UNREADABLE);
    let comment_id = submit_comment(&host, fixture, fixture.individual_id);

    sync_with_a_stopped_line(&host);

    assert_eq!(fixture.comment_count(comment_id), 1);
    assert_eq!(owners(&host), [Value::Null]);
}

#[test]
fn a_removed_workspace_is_reported_although_the_account_cannot_sync_either() {
    let shared = SharedWorkspace::with_role(Role::Owner);
    let host = shared.spawn(false);
    host.download();
    assert_eq!(host.control_post("/control/disconnect").0, 200);
    assert_eq!(host.control_post("/control/remove").0, 200);

    assert_code(&host.control_post("/control/sync"), 410, "store_removed");
}

#[test]
fn the_status_counts_and_lists_the_edits_of_both_lines() {
    let shared = SharedWorkspace::with_role(Role::Owner);
    let fixture = shared.fixture();
    let host = shared.spawn(false);
    host.download();
    shared.rename_workspace_locally(&host, "Waiting");
    submit_comment(&host, fixture, fixture.individual_id);
    submit_comment(&host, fixture, fixture.individual_id);

    let (status, body) = host.control_get("/control/status");

    assert_eq!(status, 200, "{body}");
    assert_eq!(body["status"]["waitingCount"], 3);
    let outcomes = body["pendingOutcomes"].as_array().expect("outcomes");
    let listed: Vec<_> = outcomes
        .iter()
        .map(|outcome| (outcome["workspaceId"].clone(), outcome["outcome"].clone()))
        .collect();
    let waiting = json!("queued_local");
    let workspace_id = json!(fixture.workspace_id);
    assert_eq!(
        listed,
        [
            (workspace_id.clone(), waiting.clone()),
            (workspace_id, waiting.clone()),
            (Value::Null, waiting),
        ]
    );
}

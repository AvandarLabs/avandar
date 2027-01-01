//! Compares every table of the generated catalog, as one person's computer
//! holds it, with what the server lets the same person read directly.

#[path = "visible_rows/compare.rs"]
mod compare;
#[path = "visible_rows/removal.rs"]
mod removal;
#[path = "visible_rows/roles.rs"]
mod roles;
#[path = "visible_rows/shared_workspace.rs"]
mod shared_workspace;

pub use roles::Role;
pub use shared_workspace::SharedWorkspace;

use super::held_pull::{Workspace, read_names};
use super::*;
use compare::*;

/// Name of the dataset that follows the workspace-wide roles.
const OPEN_DATASET: &str = "Open list";

/// Name of the dataset that only its owner and shares can open.
const RESTRICTED_DATASET: &str = "Restricted list";

/// Comparable rows by table and row ID.
type TableRows = BTreeMap<String, BTreeMap<String, Value>>;

fn read_table(host: &SpawnedHost, table: &str) -> Vec<Value> {
    let (status, rows) = host.page_request(&json!({ "table": table }));
    assert_eq!(status, 200, "read {table}: {rows}");
    rows.as_array().expect("rows").clone()
}

fn has_row(host: &SpawnedHost, table: &str, column: &str, id: Uuid) -> bool {
    read_table(host, table)
        .iter()
        .any(|row| row[column] == json!(id))
}

/// Replaces the request of the only stored edit with the value of a SQL
/// expression.
pub fn damage_waiting_edit(store: &Path, expression: &str) {
    let num_damaged = rusqlite::Connection::open(store)
        .expect("open the store")
        .execute(
            &format!("UPDATE operations SET request_bytes = {expression}"),
            [],
        )
        .expect("damage the waiting request");
    assert_eq!(num_damaged, 1);
}

/// Parses the stored request of an entry of the operations list.
fn read_request(operation: &Value) -> Value {
    let bytes: Vec<u8> =
        serde_json::from_value(operation["requestBytes"].clone()).expect("request bytes");
    serde_json::from_slice(&bytes).expect("request JSON")
}

/// Tells whether the person sees the layout, and checks its mapping agrees.
fn has_layout(host: &SpawnedHost, layout_id: Uuid) -> bool {
    let is_visible = has_row(host, "crosswalks__layouts", "id", layout_id);
    let has_mapping = has_row(host, "crosswalks__mappings", "layout_id", layout_id);
    assert_eq!(has_mapping, is_visible, "a mapping follows its layout");
    is_visible
}

#[test]
fn account_and_workspace_tables_answer_only_after_their_first_download() {
    let shared = SharedWorkspace::new();
    let host = shared.spawn(false);
    for table in ["workspaces", "concepts"] {
        let (status, body) = host.page_request(&json!({ "table": table }));
        assert_eq!((status, &body["code"]), (409, &json!("not_downloaded")));
    }

    host.download();

    let workspace_id = shared.fixture().workspace_id;
    assert!(has_row(&host, "workspaces", "id", workspace_id));
    assert!(!has_row(
        &host,
        "workspaces",
        "id",
        shared.other_workspace_id
    ));
    assert_eq!(read_table(&host, "concepts").len(), 1);
    shared.assert_same_as_server(&host);
}

#[test]
fn a_save_to_an_account_table_names_no_workspace_and_arrives_on_the_server() {
    let shared = SharedWorkspace::with_role(Role::Owner);
    let host = shared.spawn(false);
    host.download();

    shared.rename_workspace_locally(&host, "Renamed");

    let operations = list_operations(&host);
    assert_eq!(operations.len(), 1);
    assert_eq!(operations[0].get("workspaceId"), Some(&Value::Null));
    assert_eq!(read_request(&operations[0])["workspaceId"], Value::Null);
    let (status, body) = host.control_post("/control/sync");
    assert_eq!(status, 200, "send the edit: {body}");
    assert_eq!(list_operations(&host), Vec::<Value>::new());
    assert_eq!(shared.read_workspace_name(), "Renamed");
    shared.assert_same_as_server(&host);
}

#[test]
fn a_replaced_value_arrives_as_a_kept_version_that_the_person_can_review() {
    let shared = SharedWorkspace::with_role(Role::Owner);
    let host = shared.spawn(false);
    host.download();
    let dataset = shared.readable_dataset;
    let sync = || {
        let (status, body) = host.control_post("/control/sync");
        assert_eq!(status, 200, "send and download: {body}");
    };
    let edit = |table: &str, key: &Value, data: Value, from: Value| {
        let (status, body) = host.page_request(&json!({
            "operationId": Uuid::new_v4(),
            "changes": [{ "table": table, "key": key, "kind": "update", "data": data,
                "from": from }],
        }));
        assert_eq!(status, 200, "save {table}: {body}");
        sync();
    };
    shared
        .connect()
        .execute(
            "UPDATE public.datasets SET name = 'Theirs' WHERE id = $1",
            &[&dataset],
        )
        .expect("rename the dataset on the server");

    edit(
        "datasets",
        &json!(dataset),
        json!({ "name": "Mine" }),
        json!({ "name": OPEN_DATASET }),
    );

    let versions = read_table(&host, "sync_replaced_versions");
    assert_eq!(versions.len(), 1, "{versions:?}");
    let version = &versions[0];
    assert_eq!(version["row_id"], json!(dataset));
    assert_eq!(version["field_name"], "name");
    assert_eq!(version["value"], "Theirs");
    assert_eq!(version["reviewed_at"], Value::Null);
    shared.assert_same_as_server(&host);

    edit(
        "sync_replaced_versions",
        &version["id"],
        json!({ "reviewed_at": "2001-01-01T00:00:00Z" }),
        json!({ "reviewed_at": null }),
    );

    assert_eq!(list_operations(&host), Vec::<Value>::new());
    let reviewed = read_table(&host, "sync_replaced_versions");
    let time = reviewed[0]["reviewed_at"].as_str().expect("a review time");
    assert!(
        !time.starts_with("2001"),
        "the server sets the time: {time}"
    );
    shared.assert_same_as_server(&host);
}

#[test]
fn a_save_that_mixes_account_and_workspace_records_is_refused_and_stores_nothing() {
    let shared = SharedWorkspace::with_role(Role::Owner);
    let host = shared.spawn(false);
    host.download();
    let workspace_id = shared.fixture().workspace_id;
    let mut changes = [
        json!({ "table": "workspaces", "key": workspace_id, "kind": "update",
            "data": { "name": "Mixed" } }),
        json!({ "table": "datasets", "key": shared.readable_dataset, "kind": "update",
            "data": { "name": "Mixed" } }),
    ];

    for named_workspace in [json!(workspace_id), Value::Null] {
        let (status, body) = host.page_request(&json!({
            "operationId": Uuid::new_v4(),
            "workspaceId": named_workspace,
            "changes": changes,
        }));
        assert_eq!(
            (status, &body["code"]),
            (422, &json!("local_commit_failed"))
        );
        changes.reverse();
    }

    assert_eq!(list_operations(&host), Vec::<Value>::new());
    shared.assert_same_as_server(&host);
}

#[test]
fn both_stores_update_while_a_workspace_edit_cannot_be_sent() {
    let shared = SharedWorkspace::new();
    let host = shared.spawn(false);
    host.download();
    shared.rename_dataset_locally(&host, "Unsendable");
    // The server cannot store this character, so every attempt fails.
    damage_waiting_edit(
        &shared.workspace.db_path(),
        r"CAST(replace(CAST(request_bytes AS TEXT), 'Unsendable', '\u0000') AS BLOB)",
    );
    shared.rename_workspaces(&mut shared.connect(), "Renamed on the server");
    shared
        .workspace
        .rename_individual("Also renamed on the server");

    let (status, body) = host.control_post("/control/sync");

    assert_eq!(status, 503, "the send error is still reported: {body}");
    let names: Vec<Value> = read_table(&host, "workspaces")
        .iter()
        .map(|row| row["name"].clone())
        .collect();
    assert_eq!(names, ["Renamed on the server"]);
    assert_eq!(read_names(&host), ["Also renamed on the server"]);
    let operations = list_operations(&host);
    assert_eq!(operations[0]["state"], "waiting", "{operations:?}");
}

#[test]
fn a_new_share_brings_the_dataset_and_its_layout() {
    let shared = SharedWorkspace::new();

    let host = shared.assert_follows(|_| shared.share_restricted_dataset());

    assert!(has_row(&host, "datasets", "id", shared.restricted_dataset));
    assert!(has_layout(&host, shared.restricted_layout));
}

#[test]
fn a_withdrawn_share_removes_the_dataset_and_its_layout() {
    let shared = SharedWorkspace::new();
    shared.share_restricted_dataset();

    let host = shared.assert_follows(|client| {
        client
            .execute(
                "DELETE FROM public.resource_shares WHERE principal_id = $1",
                &[&shared.person_id],
            )
            .expect("withdraw the share");
    });

    assert!(!has_row(&host, "datasets", "id", shared.restricted_dataset));
    assert!(!has_layout(&host, shared.restricted_layout));
    assert!(has_layout(&host, shared.mixed_layout));
}

#[test]
fn a_changed_plan_replaces_the_old_one() {
    let shared = SharedWorkspace::new();
    shared
        .connect()
        .execute(
            "INSERT INTO public.subscriptions (
               workspace_id, subscription_owner_id, feature_plan_type, subscription_status,
               max_seats_allowed
             ) VALUES ($1, $2, 'free', 'active', 2)",
            &[&shared.fixture().workspace_id, &shared.fixture().author_id],
        )
        .expect("insert the plan");

    let host = shared.assert_follows(|client| {
        client
            .execute(
                "UPDATE public.subscriptions
                 SET feature_plan_type = 'premium', max_seats_allowed = 9
                 WHERE workspace_id = $1",
                &[&shared.fixture().workspace_id],
            )
            .expect("change the plan");
    });

    let plans = read_table(&host, "subscriptions");
    assert_eq!(plans.len(), 1);
    assert_eq!(plans[0]["feature_plan_type"], "premium");
}

#[test]
fn moving_a_dataset_to_another_layout_hides_the_old_layout() {
    let shared = SharedWorkspace::new();
    let new_layout = Uuid::new_v4();
    shared
        .connect()
        .execute(
            "INSERT INTO public.crosswalks__layouts
               (id, workspace_id, crosswalk_id, signature, column_names)
             SELECT $1, workspace_id, crosswalk_id, 'l1.0000000000000002', array['CaseNo']
             FROM public.crosswalks__layouts WHERE id = $2",
            &[&new_layout, &shared.mixed_layout],
        )
        .expect("insert the new layout");

    let host = shared.assert_follows(|client| {
        client
            .execute(
                "UPDATE public.crosswalks__datasets SET layout_id = $1 WHERE dataset_id = $2",
                &[&new_layout, &shared.readable_dataset],
            )
            .expect("move the dataset");
    });

    assert!(!has_layout(&host, shared.mixed_layout));
    assert!(has_row(&host, "crosswalks__layouts", "id", new_layout));
}

#[test]
fn a_restored_server_replaces_what_the_computer_held() {
    let shared = SharedWorkspace::new();
    shared.share_restricted_dataset();
    let host = shared.spawn(false);
    host.download();
    host.shutdown();

    // A restored server has a new identity and lacks the later changes.
    for name in ["workspace.sqlite", "account.sqlite"] {
        let path = shared.workspace.dir.path().join(name);
        let updated = rusqlite::Connection::open(path)
            .expect("open the store")
            .execute(
                "UPDATE state SET server_id = ?1",
                [Uuid::new_v4().to_string()],
            )
            .expect("replace the known server");
        assert_eq!(updated, 1);
    }
    shared
        .connect()
        .execute(
            "DELETE FROM public.datasets WHERE id = $1",
            &[&shared.restricted_dataset],
        )
        .expect("lose the later dataset");
    let host = shared.spawn(false);
    assert!(has_row(&host, "datasets", "id", shared.restricted_dataset));

    host.download();
    shared.assert_same_as_server(&host);
    host.shutdown();
    shared.assert_same_as_server(&shared.spawn(true));
}

#[test]
fn a_deleted_dataset_takes_its_dependent_rows_with_it() {
    let shared = SharedWorkspace::new();
    shared
        .connect()
        .execute(
            "INSERT INTO public.dataset_columns (
               dataset_id, workspace_id, original_name, name, original_data_type,
               detected_data_type, data_type, column_idx
             ) VALUES ($1, $2, 'case_id', 'case_id', 'VARCHAR', 'VARCHAR', 'varchar', 0)",
            &[&shared.readable_dataset, &shared.fixture().workspace_id],
        )
        .expect("insert a dataset column");

    let host = shared.assert_follows(|client| {
        client
            .execute(
                "DELETE FROM public.datasets WHERE id = $1",
                &[&shared.readable_dataset],
            )
            .expect("delete the dataset");
    });

    for table in ["datasets", "dataset_columns", "crosswalks__datasets"] {
        assert_eq!(read_table(&host, table), Vec::<Value>::new(), "{table}");
    }
}

#[test]
fn losing_the_last_readable_dataset_hides_its_layout_while_an_edit_waits() {
    let shared = SharedWorkspace::new();
    let host = shared.spawn(false);
    host.download();
    assert!(has_layout(&host, shared.mixed_layout));
    shared.rename_dataset_locally(&host, "Renamed offline");

    shared
        .connect()
        .execute(
            "DELETE FROM public.crosswalks__datasets WHERE layout_id = $1 AND dataset_id = $2",
            &[&shared.mixed_layout, &shared.readable_dataset],
        )
        .expect("remove the last readable dataset");
    host.download();

    // Only the computer knows the edit, so it alone may differ from the server.
    let mut expected = shared.read_server();
    let dataset = expected
        .get_mut("datasets")
        .and_then(|rows| rows.get_mut(&shared.readable_dataset.to_string()))
        .expect("the dataset itself stays readable");
    dataset["name"] = json!("Renamed offline");
    let assert_expected = |host: &SpawnedHost| {
        assert!(!has_layout(host, shared.mixed_layout));
        let differences = differing_tables(&expected, &read_computer(host));
        assert_eq!(differences, Vec::<String>::new());
    };
    assert_expected(&host);
    host.shutdown();
    assert_expected(&shared.spawn(true));
}

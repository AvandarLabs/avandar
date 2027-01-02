//! Values that an edit replaced, as the computer receives and reviews them.

use super::*;

fn sync(host: &SpawnedHost) {
    let (status, body) = host.control_post("/control/sync");
    assert_eq!(status, 200, "send and download: {body}");
}

/// Saves an update of one record and sends it.
fn save_update(host: &SpawnedHost, table: &str, key: &Value, data: &Value, from: &Value) {
    let (status, body) = host.page_request(&json!({
        "operationId": Uuid::new_v4(),
        "changes": [{ "table": table, "key": key, "kind": "update", "data": data,
            "from": from }],
    }));
    assert_eq!(status, 200, "save {table}: {body}");
    sync(host);
}

#[test]
fn a_replaced_value_arrives_as_a_kept_version_that_the_person_can_review() {
    let shared = SharedWorkspace::with_role(Role::Owner);
    let host = shared.spawn(false);
    host.download();
    let dataset = shared.readable_dataset;
    shared
        .connect()
        .execute(
            "UPDATE public.datasets SET name = 'Theirs' WHERE id = $1",
            &[&dataset],
        )
        .expect("rename the dataset on the server");

    save_update(
        &host,
        "datasets",
        &json!(dataset),
        &json!({ "name": "Mine" }),
        &json!({ "name": OPEN_DATASET }),
    );

    let versions = read_table(&host, "sync_replaced_versions");
    assert_eq!(versions.len(), 1, "{versions:?}");
    let version = &versions[0];
    assert_eq!(version["row_id"], json!(dataset));
    assert_eq!(version["field_name"], "name");
    assert_eq!(version["value"], "Theirs");
    assert_eq!(version["reviewed_at"], Value::Null);
    shared.assert_same_as_server(&host);

    save_update(
        &host,
        "sync_replaced_versions",
        &version["id"],
        &json!({ "reviewed_at": "2001-01-01T00:00:00Z" }),
        &json!({ "reviewed_at": null }),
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

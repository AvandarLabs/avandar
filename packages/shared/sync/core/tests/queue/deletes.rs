//! What a delete changes on this computer, and what it says about the record.

use OperationState::{Refused, Waiting};
use sync_core::SyncError;

use super::delete_children::*;
use super::*;

#[test]
fn a_delete_hides_only_its_record_until_the_server_refuses_it() {
    let (mut core, computer, _) = computer_with_dataset();
    let receipt = {
        let seen = row(&core, "datasets", DATASET).expect("a visible dataset");
        let change = Change::delete("datasets", DATASET, seen);
        core.submit(edit(change)).expect("save the delete")
    };
    assert_eq!((receipt.state, receipt.rows), (Waiting, vec![]));
    let event = core.changes_since(receipt.change_seq - 1);
    assert_eq!(event[0].tables, ["datasets"]);

    drop(core);
    let mut core = computer.open();
    assert_eq!(row(&core, "datasets", DATASET), None);
    assert!(row(&core, "dataset_columns", COLUMN).is_some());

    refuse_next(&mut core, "forbidden");
    let dataset = row(&core, "datasets", DATASET).expect("the dataset is back");
    assert_eq!(dataset["name"], "Cases");
}

#[test]
fn a_deleted_record_stays_away_when_a_pull_still_brings_it() {
    let (mut core, _computer, _) = computer_with_dataset();
    delete(&mut core, "datasets", DATASET);
    let dataset = json!({"id": DATASET, "workspace_id": WORKSPACE, "name": "Renamed",
        "updated_at": CHANGED_AT});
    let changes = json!({"datasets": [{"key": DATASET, "version": "2", "row": dataset}]});
    download(&mut core, &changes);
    assert_eq!(row(&core, "datasets", DATASET), None);

    refuse_next(&mut core, "forbidden");
    let dataset = row(&core, "datasets", DATASET).expect("the dataset is back");
    assert_eq!(dataset["name"], "Renamed");
}

#[test]
fn a_refused_delete_blocks_nothing() {
    let (mut core, _computer, _) = computer_with_dataset();
    let delete = delete(&mut core, "datasets", DATASET);
    let linked = insert(id(104), "charts", id(74), json!({"dataset_id": DATASET}));
    save(&mut core, linked);
    assert!(dependents(&core, delete).is_empty());
    refuse_next(&mut core, "forbidden");
    assert_eq!(states(&core), [Refused, Waiting]);
    assert_eq!(blockers(&core), [None, None]);
}

#[test]
fn a_refused_create_blocks_no_use_of_a_record_that_was_deleted_here() {
    const NEW: Uuid = id(75);
    let (mut core, _computer, _) = computer_with_dataset();
    let create = insert(id(104), "datasets", NEW, json!({"name": "New"}));
    let create = save(&mut core, create);
    refuse_next(&mut core, "conflict");
    let row = json!({"id": NEW, "workspace_id": WORKSPACE, "name": "Old",
        "updated_at": CHANGED_AT});
    let changes = json!({"datasets": [{"key": NEW, "version": "1", "row": row}]});
    download(&mut core, &changes);
    let removed = delete(&mut core, "datasets", NEW);

    let result = core.submit(update("datasets", NEW, json!({"name": "Newer"})));
    assert!(
        matches!(result, Err(SyncError::RowNotFound { .. })),
        "{result:?}"
    );
    let chart = insert(id(105), "charts", id(74), json!({"dataset_id": NEW}));
    let chart = save(&mut core, chart);

    assert_eq!(states(&core), [Refused, Waiting, Waiting]);
    discard(&mut core, create, &[]).expect("discard the create");
    assert_eq!(line(&core), [removed, chart]);
}

#[test]
fn an_edit_of_a_record_that_was_deleted_and_created_again_needs_the_new_create() {
    for is_delete_accepted in [false, true] {
        let (mut core, _computer, _) = computer_with_dataset();
        delete(&mut core, "datasets", DATASET);
        let again = insert(id(104), "datasets", DATASET, json!({"name": "Again"}));
        let again = save(&mut core, again);
        let rename = update("datasets", DATASET, json!({"name": "Renamed"}));
        let rename = save(&mut core, rename);
        if is_delete_accepted {
            accept_next(&mut core);
        }
        assert_eq!(dependents(&core, again), [rename], "{is_delete_accepted}");
    }
}

#[test]
fn the_change_time_must_be_a_timestamp_of_the_table() {
    for name in ["name", "missing"] {
        let mut catalog = dataset_catalog();
        catalog.tables[0].change_time_column = Some(name.to_owned());
        let dir = tempfile::tempdir().expect("a folder");
        let result = Core::open(&dir.path().join("store.sqlite"), catalog);
        assert!(
            matches!(result, Err(SyncError::InvalidCatalog { .. })),
            "{name}"
        );
    }
}

#[test]
fn a_deleted_record_comes_back_when_the_delete_is_undone() {
    let (mut core, _computer, _) = computer_with_dataset();
    let delete = delete(&mut core, "datasets", DATASET);
    core.undo(delete, &[]).expect("undo");
    assert!(row(&core, "datasets", DATASET).is_some());
    assert!(line(&core).is_empty());
}

#[test]
fn a_refused_delete_can_be_sent_again() {
    let (mut core, _computer, server) = computer_with_dataset();
    let refused = delete(&mut core, "datasets", DATASET);
    refuse_next(&mut core, "forbidden");
    let seen = row(&core, "datasets", DATASET).expect("the dataset is back");
    let again = edit(Change::delete("datasets", DATASET, seen));
    fix(&mut core, refused, again).expect("send it again");
    assert_eq!(row(&core, "datasets", DATASET), None);
    assert!(server.take_all(&mut core).is_empty());
    assert_eq!(server.value("datasets", DATASET, "name"), None);
}

#[test]
fn a_delete_needs_a_deletable_table_and_the_whole_record() {
    let (mut core, _computer, _) = computer_with_dataset();
    let before = core.operations().expect("operations");
    let note = object(json!({"id": NOTE, "workspace_id": WORKSPACE, "title": "on the server"}));
    let result = core.submit(edit(Change::delete("notes", NOTE, note)));
    assert!(
        matches!(result, Err(SyncError::TableNotDeletable { .. })),
        "{result:?}"
    );

    let mut seen = row(&core, "datasets", DATASET).expect("a visible dataset");
    seen.remove("name");
    let result = core.submit(edit(Change::delete("datasets", DATASET, seen.clone())));
    let is_named = matches!(&result, Err(SyncError::MissingRequiredColumn { column, .. })
        if column == "name");
    assert!(is_named, "{result:?}");

    seen.insert("name".to_owned(), json!("Cases"));
    let mut with_data = Change::delete("datasets", DATASET, seen.clone());
    with_data.data = object(json!({"name": "New"}));
    let result = core.submit(edit(with_data));
    assert!(
        matches!(result, Err(SyncError::ColumnNotWritable { .. })),
        "{result:?}"
    );

    seen.insert("size".to_owned(), json!(1));
    let result = core.submit(edit(Change::delete("datasets", DATASET, seen)));
    assert!(
        matches!(result, Err(SyncError::UnknownColumn { .. })),
        "{result:?}"
    );
    assert_eq!(core.operations().expect("operations"), before);
}

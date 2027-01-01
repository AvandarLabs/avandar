//! What a delete changes on this computer, and what it says about the record.

use OperationState::{Refused, Waiting};
use sync_core::SyncError;

use super::*;

const DATASET: Uuid = id(70);
const COLUMN: Uuid = id(71);
const IMPORT: Uuid = id(72);
const FOLDER: Uuid = id(76);
const CHANGED_AT: &str = "2027-01-01T10:00:00.120000+00:00";

/// A table whose records a person can delete.
fn deletable(mut table: Value, change_time: Option<&str>) -> Value {
    table["deletable"] = json!(true);
    table["changeTimeColumn"] = json!(change_time);
    table
}

fn cascading(mut key: Value) -> Value {
    key["onDelete"] = json!("cascade");
    key
}

/// Datasets with columns and imports that are deleted with them, and charts that
/// stay without one.
fn dataset_catalog() -> Catalog {
    let text = |name| column(name, "text", "insert_optional_updatable");
    let uuid = |name| column(name, "uuid", "insert_optional_updatable");
    let time = || column("updated_at", "timestamp", "read_only");
    let to_dataset = || foreign_key(&["dataset_id"], "datasets", &["id"]);
    let mut charts = to_dataset();
    charts["onDelete"] = json!("set null");
    let datasets = table("datasets", &[], vec![text("name"), time()]);
    let columns = vec![uuid("dataset_id"), text("name"), time()];
    let columns = table("dataset_columns", &[cascading(to_dataset())], columns);
    let imports = table(
        "imports",
        &[cascading(to_dataset())],
        vec![uuid("dataset_id")],
    );
    catalog_with(vec![
        deletable(datasets, Some("updated_at")),
        deletable(columns, Some("updated_at")),
        deletable(imports, None),
        table("charts", &[charts], vec![uuid("dataset_id")]),
    ])
}

fn dataset_rows() -> [(&'static str, Value); 3] {
    let column = json!({"id": COLUMN, "workspace_id": WORKSPACE, "dataset_id": DATASET,
        "name": "age", "updated_at": CHANGED_AT});
    [
        (
            "datasets",
            json!({"id": DATASET, "workspace_id": WORKSPACE, "name": "Cases",
                "updated_at": CHANGED_AT}),
        ),
        ("dataset_columns", column),
        (
            "imports",
            json!({"id": IMPORT, "workspace_id": WORKSPACE, "dataset_id": DATASET}),
        ),
    ]
}

/// A computer that has downloaded the dataset, and a server that holds it.
fn computer_with_dataset() -> (Core, Computer, SavedRows) {
    let computer = Computer::new(dataset_catalog());
    let mut core = computer.download();
    let rows = dataset_rows();
    let changes: serde_json::Map<_, _> = rows
        .iter()
        .map(|(table, row)| {
            let change = json!([{"key": row["id"], "version": "1", "row": row}]);
            ((*table).to_owned(), change)
        })
        .collect();
    download(&mut core, &Value::Object(changes));
    let mut server_rows = rows;
    for (_, row) in &mut server_rows {
        if row.get("updated_at").is_some() {
            // Postgres writes the same time without the zeros at the end.
            row["updated_at"] = json!("2027-01-01T10:00:00.12+00:00");
        }
    }
    (core, computer, SavedRows::holding(&server_rows))
}

/// Deletes a record as this computer shows it.
fn delete(core: &mut Core, table: &str, key: Uuid) -> Uuid {
    let seen = row(core, table, key).expect("a visible record");
    save(core, edit(Change::delete(table, key, seen)))
}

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
fn a_delete_names_every_value_but_the_change_time_and_its_child_records() {
    let (mut core, _computer, _) = computer_with_dataset();
    let delete = delete(&mut core, "datasets", DATASET);

    let change = sent_change(&core, delete);
    assert_eq!(change["kind"], "delete");
    assert_eq!(
        change["from"],
        json!({"id": DATASET, "workspace_id": WORKSPACE, "name": "Cases"})
    );
    let children = change["children"].as_array().expect("children");
    let links: Vec<_> = children
        .iter()
        .map(|child| json!([child["table"], child["column"], child["columns"]]))
        .collect();
    let expected = [
        json!(["dataset_columns", "dataset_id", ["id", "updated_at"]]),
        json!(["imports", "dataset_id", ["id"]]),
    ];
    assert_eq!(links, expected, "a chart stays, so it is no child record");
}

#[test]
fn a_delete_finds_its_child_records_without_reading_the_whole_table() {
    let (mut core, computer, _server) = computer_with_dataset();
    let delete = delete(&mut core, "datasets", DATASET);
    let store = Connection::open(&computer.path).expect("open the store");
    let children = sent_change(&core, delete)["children"].clone();
    let children = children.as_array().expect("children");
    assert_eq!(children.len(), 2);
    for child in children {
        let text = |name: &str| child[name].as_str().expect("a name");
        let (table, link) = (text("table"), text("column"));
        let sql = format!("EXPLAIN QUERY PLAN SELECT id FROM \"{table}\" WHERE \"{link}\" = ?1");
        let plan: String = store
            .query_row(&sql, [DATASET.to_string()], |row| row.get("detail"))
            .expect("a query plan");
        assert!(plan.starts_with("SEARCH"), "{table}: {plan}");
    }
}

#[test]
fn a_delete_of_what_the_person_saw_is_no_conflict() {
    let (mut core, _computer, server) = computer_with_dataset();
    delete(&mut core, "datasets", DATASET);
    assert!(server.take_all(&mut core).is_empty());
    assert_eq!(server.value("datasets", DATASET, "name"), None);
}

#[test]
fn a_rename_of_a_column_before_the_delete_of_its_dataset_is_no_conflict() {
    let (mut core, _computer, server) = computer_with_dataset();
    let rename = Change::update("dataset_columns", COLUMN, object(json!({"name": "years"})));
    save(
        &mut core,
        edit(rename.with_from(object(json!({"name": "age"})))),
    );
    delete(&mut core, "datasets", DATASET);
    assert!(server.take_all(&mut core).is_empty());
}

#[test]
fn a_child_record_that_somebody_added_or_changed_is_a_conflict() {
    let added = json!({"id": id(73), "workspace_id": WORKSPACE, "dataset_id": DATASET,
        "name": "sex", "updated_at": CHANGED_AT});
    let changed = json!({"id": COLUMN, "workspace_id": WORKSPACE, "dataset_id": DATASET,
        "name": "years", "updated_at": "2027-01-01T11:00:00+00:00"});
    for (row, is_renamed_here) in [(&added, false), (&added, true), (&changed, false)] {
        let (mut core, _computer, server) = computer_with_dataset();
        if is_renamed_here {
            let rename = json!({"name": "years"});
            save(&mut core, update("dataset_columns", COLUMN, rename));
        }
        delete(&mut core, "datasets", DATASET);
        server.put("dataset_columns", row);
        assert_eq!(
            server.take_all(&mut core),
            ["dataset_columns"],
            "{row} {is_renamed_here}"
        );
    }
}

#[test]
fn an_own_edit_under_another_parent_hides_no_edit_by_somebody_else() {
    let other_dataset = id(74);
    let other_column = id(75);
    let other_rows = [
        (
            "datasets",
            json!({"id": other_dataset, "workspace_id": WORKSPACE, "name": "Contacts",
                "updated_at": CHANGED_AT}),
        ),
        (
            "dataset_columns",
            json!({"id": other_column, "workspace_id": WORKSPACE, "dataset_id": other_dataset,
                "name": "age", "updated_at": CHANGED_AT}),
        ),
    ];
    for is_sent_before in [false, true] {
        let (mut core, _computer, server) = computer_with_dataset();
        for (table, row) in &other_rows {
            let change = json!([{"key": row["id"], "version": "2", "row": row}]);
            download(&mut core, &json!({(*table): change}));
            server.put(table, row);
        }
        let rename = Change::update(
            "dataset_columns",
            other_column,
            object(json!({"name": "years"})),
        );
        save(
            &mut core,
            edit(rename.with_from(object(json!({"name": "age"})))),
        );
        if is_sent_before {
            assert!(server.take_all(&mut core).is_empty());
        }
        delete(&mut core, "datasets", DATASET);
        server.put(
            "dataset_columns",
            &json!({"id": COLUMN, "workspace_id": WORKSPACE, "dataset_id": DATASET,
                "name": "sex", "updated_at": "2027-01-01T11:00:00+00:00"}),
        );
        assert_eq!(
            server.take_all(&mut core),
            ["dataset_columns"],
            "sent before the delete: {is_sent_before}"
        );
    }
}

#[test]
fn a_delete_in_the_same_edit_as_one_of_its_child_record_is_no_conflict() {
    let (mut core, _computer, server) = computer_with_dataset();
    let [dataset, column] = [("datasets", DATASET), ("dataset_columns", COLUMN)]
        .map(|(table, key)| Change::delete(table, key, row(&core, table, key).expect("a row")));
    let both = Operation::new(Uuid::new_v4(), Some(WORKSPACE), vec![column, dataset]);
    save(&mut core, both);
    assert!(server.take_all(&mut core).is_empty());
}

#[test]
fn a_repeated_delete_is_the_same_edit_although_its_child_records_changed() {
    let (mut core, _computer, _) = computer_with_dataset();
    let seen = row(&core, "datasets", DATASET).expect("a visible dataset");
    let delete = edit(Change::delete("datasets", DATASET, seen));
    let first = core.submit(delete.clone()).expect("save the delete");
    save(
        &mut core,
        update("dataset_columns", COLUMN, json!({"name": "years"})),
    );
    let before = core.operations().expect("operations");
    let repeated = core.submit(delete).expect("the same delete again");
    assert_eq!((repeated.seq, repeated.rows), (first.seq, vec![]));
    assert_eq!(core.operations().expect("operations"), before);
}

#[test]
fn an_edit_of_a_deleted_record_is_not_kept_and_one_of_its_child_record_is() {
    let (mut core, _computer, server) = computer_with_dataset();
    delete(&mut core, "datasets", DATASET);
    let seen = object(dataset_rows()[0].1.clone());
    let edits = [
        update("datasets", DATASET, json!({"name": "New"})),
        edit(Change::delete("datasets", DATASET, seen)),
    ];
    for edit in edits {
        let result = core.submit(edit);
        assert!(
            matches!(result, Err(SyncError::RowNotFound { .. })),
            "{result:?}"
        );
    }
    let rename = update("dataset_columns", COLUMN, json!({"name": "years"}));
    let rename = save(&mut core, rename);
    accept_next(&mut core);
    server.remove_with_children("datasets", DATASET);
    server.take_all(&mut core);

    let operations = core.operations().expect("operations");
    assert_eq!(operations[1].state, Refused);
    assert_eq!(operations[1].refusal_reason.as_deref(), Some("deleted"));
    assert_eq!(sent_change(&core, rename)["data"]["name"], "years");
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

/// Opens one store of the generated catalog with these rows.
fn open_generated(catalog: Catalog, rows: &Value) -> (Core, Computer) {
    let computer = Computer::new(catalog);
    let mut core = computer.open();
    download(&mut core, rows);
    (core, computer)
}

/// Makes a row of the generated catalog from the values that a test names.
fn generated_row(catalog: &Catalog, table: &str, values: Value) -> Value {
    let spec = catalog.table(table).expect("a generated table");
    let mut row = object(values);
    for column in &spec.columns {
        let value = match column.column_type {
            _ if column.nullable => Value::Null,
            sync_core::ColumnType::Uuid => json!(id(90)),
            sync_core::ColumnType::Timestamp => json!(CHANGED_AT),
            sync_core::ColumnType::Integer | sync_core::ColumnType::Real => json!(1),
            sync_core::ColumnType::Boolean => json!(false),
            sync_core::ColumnType::Json | sync_core::ColumnType::JsonObject => json!({}),
            sync_core::ColumnType::Text => json!(
                column
                    .enum_values
                    .as_ref()
                    .map_or("text", |values| values[0].as_str())
            ),
        };
        row.entry(column.name.clone()).or_insert(value);
    }
    Value::Object(row)
}

#[test]
fn the_generated_catalog_names_each_link_to_a_deleted_column_once() {
    let generated = include_str!("../../../../../../shared/sync/catalog.gen.json");
    let catalog = parse_catalog(generated).for_workspace();
    let values = json!({"id": COLUMN, "workspace_id": WORKSPACE, "dataset_id": DATASET});
    let column = generated_row(&catalog, "dataset_columns", values);
    let rows = json!({"dataset_columns": [{"key": COLUMN, "version": "1", "row": column}]});
    let (mut core, _computer) = open_generated(catalog, &rows);

    let delete = delete(&mut core, "dataset_columns", COLUMN);

    let children = sent_change(&core, delete)["children"].clone();
    let links = children.as_array().expect("children").iter().map(|child| {
        let text = |name: &str| child[name].as_str().expect("a name").to_owned();
        assert_eq!(child["columns"], json!(["id", "updated_at"]));
        format!("{}.{}", text("table"), text("column"))
    });
    let expected = [
        "dataset_columns__dictionary_bindings.dataset_column_id",
        "datasets__geocoding_bindings.latitude_column_id",
        "datasets__geocoding_bindings.longitude_column_id",
        "datasets__geocoding_bindings.match_column_id",
    ];
    assert_eq!(links.collect::<Vec<_>>(), expected);
}

#[test]
fn a_delete_of_a_workspace_names_no_child_records() {
    let generated = include_str!("../../../../../../shared/sync/catalog.gen.json");
    let catalog = parse_catalog(generated).for_account();
    let workspace = generated_row(&catalog, "workspaces", json!({"id": WORKSPACE}));
    let rows = json!({"workspaces": [{"key": WORKSPACE, "version": "1", "row": workspace}]});
    let (mut core, _computer) = open_generated(catalog, &rows);
    let seen = row(&core, "workspaces", WORKSPACE).expect("a visible workspace");
    let change = Change::delete("workspaces", WORKSPACE, seen);
    let delete = save(
        &mut core,
        Operation::new(Uuid::new_v4(), None, vec![change]),
    );
    let change = sent_change(&core, delete);
    assert_eq!(change["kind"], "delete");
    assert_eq!(change.get("children"), None);
}

/// Folders with a label that the server computes from the name.
fn folder_catalog() -> Catalog {
    let server_time = |name| {
        let mut time = column(name, "timestamp", "insert_optional");
        time["defaultValue"] = json!({"kind": "submitted_at"});
        time
    };
    let columns = vec![
        column("name", "text", "insert_optional_updatable"),
        column("label", "text", "read_only"),
        server_time("created_at"),
        server_time("updated_at"),
    ];
    let folders = table("folders", &[], columns);
    catalog_with(vec![deletable(folders, Some("updated_at"))])
}

/// The folder as the server stores it.
fn stored_folder(name: &str) -> Value {
    json!({"id": FOLDER, "workspace_id": WORKSPACE, "name": name, "label": name.to_uppercase(),
        "created_at": CHANGED_AT, "updated_at": CHANGED_AT})
}

fn download_folder(core: &mut Core, name: &str) {
    let folder = json!({"key": FOLDER, "version": name, "row": stored_folder(name)});
    download(core, &json!({"folders": [folder]}));
}

fn computer_with_downloaded_folder() -> (Core, Computer) {
    let computer = Computer::new(folder_catalog());
    let mut core = computer.download();
    download_folder(&mut core, "Cases");
    (core, computer)
}

/// A computer that has created the folder and sent nothing yet.
fn computer_with_new_folder() -> (Core, Computer) {
    let computer = Computer::new(folder_catalog());
    let mut core = computer.download();
    let create = insert(id(106), "folders", FOLDER, json!({"name": "Cases"}));
    save(&mut core, create);
    (core, computer)
}

fn rename_folder(core: &Core, name: &str) -> Change {
    let seen = row(core, "folders", FOLDER).expect("a visible folder");
    let from = json!({"name": seen["name"]});
    Change::update("folders", FOLDER, object(json!({"name": name}))).with_from(object(from))
}

/// Renames the folder unless somebody changed anything in it.
fn rename_folder_if_unchanged(core: &Core, name: &str) -> Change {
    let seen = row(core, "folders", FOLDER).expect("a visible folder");
    rename_folder(core, name)
        .with_from(seen)
        .only_if_unchanged()
}

/// Sends the first edit, after which the server holds the folder with this name.
/// Then sends the others, and returns what did not match.
fn send_to_server_with_folder(core: &mut Core, name: &str) -> (Vec<String>, SavedRows) {
    accept_next(core);
    let server = SavedRows::holding(&[("folders", stored_folder(name))]);
    (server.take_all(core), server)
}

/// The columns that the last change of a saved edit names.
fn named_columns(core: &Core, edit: Uuid) -> Vec<String> {
    let operations = core.operations().expect("operations");
    let saved = operations.iter().find(|saved| saved.operation_id == edit);
    let bytes = &saved.expect("an edit in the line").request_bytes;
    let request: Value = serde_json::from_slice(bytes).expect("request JSON");
    let change = request["changes"].as_array().and_then(|all| all.last());
    let from = change.expect("a change")["from"].as_object();
    from.expect("named values").keys().cloned().collect()
}

#[test]
fn a_delete_of_a_record_that_was_just_created_is_no_conflict() {
    let (mut core, _computer) = computer_with_new_folder();
    delete(&mut core, "folders", FOLDER);

    let (conflicts, server) = send_to_server_with_folder(&mut core, "Cases");

    assert_eq!(conflicts, [""; 0]);
    assert_eq!(server.value("folders", FOLDER, "name"), None);
}

#[test]
fn a_strict_edit_of_a_record_that_was_just_created_is_accepted() {
    let (mut core, _computer) = computer_with_new_folder();
    let rename = rename_folder_if_unchanged(&core, "Renamed");
    save(&mut core, edit(rename));

    let (_, server) = send_to_server_with_folder(&mut core, "Cases");

    assert_eq!(states(&core), [OperationState::Accepted; 2]);
    let name = server.value("folders", FOLDER, "name");
    assert_eq!(name, Some(json!("Renamed")));
}

#[test]
fn a_strict_edit_behind_a_refused_create_is_accepted_after_the_correction() {
    let (mut core, _computer) = computer_with_new_folder();
    let rename = rename_folder_if_unchanged(&core, "Renamed");
    refuse_next(&mut core, "constraint_violation");
    save(&mut core, edit(rename));
    assert_eq!(states(&core), [Refused, OperationState::Blocked]);
    let create = insert(FIXED, "folders", FOLDER, json!({"name": "Cases"}));
    fix(&mut core, id(106), create).expect("fix");

    send_to_server_with_folder(&mut core, "Cases");

    assert_eq!(states(&core), [OperationState::Accepted; 2]);
}

#[test]
fn a_rename_by_somebody_else_before_the_delete_of_a_new_record_is_a_conflict() {
    let (mut core, _computer) = computer_with_new_folder();
    delete(&mut core, "folders", FOLDER);

    let (conflicts, _) = send_to_server_with_folder(&mut core, "Renamed");

    assert_eq!(conflicts, ["name"]);
}

#[test]
fn a_delete_after_an_edit_that_changes_a_computed_value_is_no_conflict() {
    let (mut core, _computer) = computer_with_downloaded_folder();
    let rename = rename_folder(&core, "Renamed");
    save(&mut core, edit(rename));
    let delete = delete(&mut core, "folders", FOLDER);
    let named = named_columns(&core, delete);
    assert_eq!(named, ["created_at", "id", "name", "workspace_id"]);

    let (conflicts, _) = send_to_server_with_folder(&mut core, "Renamed");

    assert_eq!(conflicts, [""; 0]);
}

#[test]
fn a_delete_in_the_same_edit_as_a_change_of_the_record_names_no_computed_value() {
    let (mut core, _computer) = computer_with_downloaded_folder();
    let rename = rename_folder(&core, "Renamed");
    let mut seen = row(&core, "folders", FOLDER).expect("a visible folder");
    seen.insert("name".to_owned(), json!("Renamed"));
    let delete = Change::delete("folders", FOLDER, seen);
    let both = Operation::new(Uuid::new_v4(), Some(WORKSPACE), vec![rename, delete]);
    let both = save(&mut core, both);
    let named = named_columns(&core, both);
    assert_eq!(named, ["created_at", "id", "name", "workspace_id"]);
}

#[test]
fn a_delete_of_a_record_without_own_edits_names_what_the_server_set() {
    let all = ["created_at", "id", "label", "name", "workspace_id"];
    let (mut core, _computer) = computer_with_downloaded_folder();
    let of_downloaded = delete(&mut core, "folders", FOLDER);
    assert_eq!(named_columns(&core, of_downloaded), all);

    let (mut core, _computer) = computer_with_new_folder();
    accept_next(&mut core);
    download_folder(&mut core, "Cases");
    let of_new = delete(&mut core, "folders", FOLDER);
    assert_eq!(named_columns(&core, of_new), all, "the pull brought it");
}

#[test]
fn a_blocked_strict_edit_of_a_record_without_own_edits_names_what_the_server_set() {
    let (mut core, _computer) = computer_with_downloaded_folder();
    save(&mut core, insert_comment(COMMENT));
    refuse_next(&mut core, "constraint_violation");
    let mut changes = insert_reaction(REACTION, COMMENT).changes;
    changes.push(rename_folder_if_unchanged(&core, "Renamed"));
    let strict = Operation::new(Uuid::new_v4(), Some(WORKSPACE), changes);
    let strict = save(&mut core, strict);

    assert_eq!(states(&core), [Refused, OperationState::Blocked]);
    let named = named_columns(&core, strict);
    let all = [
        "created_at",
        "id",
        "label",
        "name",
        "updated_at",
        "workspace_id",
    ];
    assert_eq!(named, all);
}

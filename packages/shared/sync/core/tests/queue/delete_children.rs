//! What a delete says about the child records that go with its record.

use OperationState::Refused;
use sync_core::SyncError;

use super::*;

pub const DATASET: Uuid = id(70);
pub const COLUMN: Uuid = id(71);
const IMPORT: Uuid = id(72);
pub const CHANGED_AT: &str = "2027-01-01T10:00:00.120000+00:00";

/// A table whose records a person can delete.
pub fn deletable(mut table: Value, change_time: Option<&str>) -> Value {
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
pub fn dataset_catalog() -> Catalog {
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

pub fn dataset_rows() -> [(&'static str, Value); 3] {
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
pub fn computer_with_dataset() -> (Core, Computer, SavedRows) {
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
pub fn delete(core: &mut Core, table: &str, key: Uuid) -> Uuid {
    let seen = row(core, table, key).expect("a visible record");
    save(core, edit(Change::delete(table, key, seen)))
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

/// Another dataset with one column.
fn other_dataset_rows(dataset: Uuid, column: Uuid) -> [(&'static str, Value); 2] {
    [
        (
            "datasets",
            json!({"id": dataset, "workspace_id": WORKSPACE, "name": "Contacts",
                "updated_at": CHANGED_AT}),
        ),
        (
            "dataset_columns",
            json!({"id": column, "workspace_id": WORKSPACE, "dataset_id": dataset,
                "name": "age", "updated_at": CHANGED_AT}),
        ),
    ]
}

#[test]
fn an_own_edit_under_another_parent_hides_no_edit_by_somebody_else() {
    let other_dataset = id(74);
    let other_column = id(75);
    let other_rows = other_dataset_rows(other_dataset, other_column);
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

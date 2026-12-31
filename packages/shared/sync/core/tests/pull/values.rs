use sync_core::{Filter, FilterOp};

use super::*;

fn shared_folder(number: u128, kind: &str) -> Value {
    let mut row = folder(number, "newer server");
    row["kind"] = json!(kind);
    row
}

#[test]
fn an_enum_value_newer_than_the_catalog_arrives_and_stays_readable() {
    let (mut core, server, computer) = downloaded();
    server.edit(|rows| {
        rows.put("labels", label(11, 1, "same pull"));
        rows.put("folders", shared_folder(1, "archived"));
    });
    pull(&mut core, &server).expect("pull a newer enum value");
    drop(core);
    let mut core = computer.open();
    assert_matches_server(&core, &server);
    let found = core
        .read(Read::table("folders").filter(Filter {
            column: "kind".to_owned(),
            op: FilterOp::Eq(json!("archived")),
        }))
        .expect("filter by the stored value");
    assert_eq!(found.len(), 1);

    let result = core.submit(edit("folders", 2, "kind", "archived"));
    assert!(
        matches!(&result, Err(SyncError::InvalidValue { column, .. }) if column == "kind"),
        "{result:?}"
    );
    core.submit(edit("folders", 2, "kind", "shared"))
        .expect("a known value can be saved");
}

#[test]
fn a_row_the_store_cannot_hold_keeps_the_whole_previous_snapshot() {
    let (mut core, server, computer) = downloaded();
    let before = [rows(&core, "folders"), rows(&core, "labels")];
    server.edit(|rows| {
        // Folders come first, so their page is staged before the bad label.
        rows.put("folders", folder(1, "staged"));
        rows.put("folders", folder(3, "staged"));
        rows.put(
            "labels",
            json!({"id": id(11), "workspace_id": WORKSPACE_ID,
            "folder_id": id(1), "text": null}),
        );
    });
    let result = pull(&mut core, &server);
    assert!(
        matches!(&result, Err(SyncError::InvalidValue { table, .. }) if table == "labels"),
        "{result:?}"
    );
    drop(core);
    let core = computer.open();
    assert_eq!([rows(&core, "folders"), rows(&core, "labels")], before);
}

#[test]
fn exact_decimal_strings_are_stored_as_the_numbers_a_web_read_returns() {
    let mut json = catalog_json();
    let columns = json["tables"][0]["columns"]
        .as_array_mut()
        .expect("columns");
    columns.push(column("size_in_bytes", "integer", "read_only"));
    columns.push(column("confidence", "real", "read_only"));
    let mut rows_on_server = ServerRows::new();
    let mut row = folder(1, "numbers");
    row["size_in_bytes"] = json!("9007199254740993");
    row["confidence"] = json!("0.75");
    rows_on_server.put("folders", row);
    let mut whole = folder(2, "numbers");
    whole["size_in_bytes"] = json!(7);
    whole["confidence"] = json!(2);
    rows_on_server.put("folders", whole);
    let server = ComparisonServer::new(rows_on_server);
    let mut core = Computer::new(catalog_from(&json)).open();
    pull(&mut core, &server).expect("pull decimal strings");

    let stored = rows(&core, "folders");
    assert_eq!(stored[0]["size_in_bytes"], json!(9_007_199_254_740_993_i64));
    assert_eq!(stored[0]["confidence"], json!(0.75));
    assert_eq!(stored[1]["confidence"], json!(2.0));

    server.edit(|rows| {
        let mut row = folder(1, "numbers");
        row["size_in_bytes"] = json!("many");
        row["confidence"] = json!("0.75");
        rows.put("folders", row);
    });
    assert!(matches!(
        pull(&mut core, &server),
        Err(SyncError::InvalidValue { .. })
    ));
    assert_eq!(rows(&core, "folders"), stored);
}

#[test]
fn a_decimal_keeps_its_exact_value_in_the_snapshot_and_beneath_an_edit() {
    // Reading this text with the usual approximation gives -122.4194155.
    let exact = "-122.41941550000001";
    let mut json = catalog_json();
    json["tables"][0]["columns"]
        .as_array_mut()
        .expect("columns")
        .push(column("longitude", "real", "read_only"));
    let mut rows_on_server = ServerRows::new();
    let as_text = json!(exact);
    let as_number = json!(exact.parse::<f64>().expect("number"));
    for (number, longitude) in [(1, as_text), (2, as_number)] {
        let mut row = folder(number, "place");
        row["longitude"] = longitude;
        rows_on_server.put("folders", row);
    }
    let server = ComparisonServer::new(rows_on_server);
    let mut core = Computer::new(catalog_from(&json)).open();
    let longitudes = |core: &Core| {
        let rows = rows(core, "folders");
        [0, 1].map(|index: usize| rows[index]["longitude"].to_string())
    };

    pull(&mut core, &server).expect("pull the places");
    assert_eq!(longitudes(&core), [exact, exact], "after the pull");

    for number in [1, 2] {
        core.submit(edit("folders", number, "title", "refused"))
            .expect("save");
        settle(&mut core, "refused");
    }
    assert_eq!(longitudes(&core), [exact, exact], "after a refused edit");
}

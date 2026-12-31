use super::*;

#[test]
fn generated_catalog_binds_scoped_defaults_and_preserves_replay_after_reopen() {
    let bytes = include_bytes!("../../../../../../../shared/sync/catalog.gen.json");
    let dir = TempDir::new().expect("tempdir");
    for person in [PERSON_ID, PARENT_ID] {
        let parsed = Catalog::parse(bytes, parse_uuid(WORKSPACE_ID), parse_uuid(person));
        assert!(
            parsed.is_ok(),
            "real generated catalog must parse: {parsed:?}"
        );
        let catalog = parsed.expect("asserted generated catalog");
        let raw: Value = serde_json::from_slice(bytes).expect("raw generated catalog");
        let tables = raw["tables"].as_array().expect("tables");
        assert_eq!(catalog.tables.len(), tables.len());
        for table in &catalog.tables {
            let fact = tables
                .iter()
                .find(|fact| fact["name"] == table.name)
                .expect("matching table");
            assert_eq!(
                serde_json::to_value(&table.scope).expect("scope"),
                fact["scope"]
            );
            assert_eq!(json!(table.deletable), fact["deletable"]);
        }
        let path = dir.path().join(format!("{person}.sqlite"));
        let mut core = Core::open(&path, catalog.clone()).expect("open generated catalog");
        let insert = |operation, key| {
            Operation::new(
                parse_uuid(operation),
                parse_uuid(WORKSPACE_ID),
                vec![Change::insert(
                    "comments",
                    parse_uuid(key),
                    Map::from_iter([
                        ("individual_id".to_owned(), json!(PARENT_ID)),
                        ("body".to_owned(), doc_json("North")),
                        ("body_text".to_owned(), json!("North")),
                    ]),
                )],
            )
        };
        let first = core
            .submit(insert(INSERT_ID, NOTE_ID))
            .expect("first insert");
        let second = core
            .submit(insert(EDIT_ID, NOTE_ID_TWO))
            .expect("second insert");
        assert_eq!(first.rows[0]["author_user_id"], json!(person));
        assert_eq!(second.rows[0]["author_user_id"], json!(person));
        let first_creation = first.rows[0]["created_at"]
            .as_str()
            .expect("first creation time");
        let second_creation = second.rows[0]["created_at"]
            .as_str()
            .expect("second creation time");
        assert!(first_creation < second_creation);
        assert_eq!(first.rows[0]["created_at"], first.rows[0]["updated_at"]);
        let before = core
            .read(Read::table("comments").order_by("id", SortDirection::Asc))
            .expect("rows");
        let request = core
            .operations()
            .expect("operations")
            .into_iter()
            .next()
            .expect("first operation")
            .request_bytes;
        drop(core);
        let mut core = Core::open(&path, catalog).expect("reopen generated catalog");
        let rows: std::collections::BTreeMap<_, Vec<sync_core::Row>> = core
            .catalog()
            .tables
            .iter()
            .map(|table| (table.name.clone(), Vec::new()))
            .collect();
        let response = json!({"rows": rows, "complete": true});
        let transport =
            RecordingTransport::new(vec![Ok(serde_json::to_vec(&response).expect("pull bytes"))]);
        pull(&mut core, &transport).expect("replay waiting operations");
        assert_eq!(
            core.read(Read::table("comments").order_by("id", SortDirection::Asc))
                .expect("replayed rows"),
            before
        );
        assert_eq!(
            core.operations().expect("operations")[0].request_bytes,
            request
        );
        assert_eq!(
            core.submit(insert(INSERT_ID, NOTE_ID))
                .expect("repeat")
                .rows,
            first.rows
        );
        let third = core
            .submit(insert(THIRD_OP_ID, EVENT_ID))
            .expect("insert after reopen");
        let third_creation = third.rows[0]["created_at"]
            .as_str()
            .expect("third creation time");
        assert!(third_creation > second_creation);
    }
}

#[test]
fn real_column_reads_fractional_sqlite_value_and_rejects_text() {
    let dir = TempDir::new().expect("tempdir");
    let path = dir.path().join("real-column.sqlite");
    let mut catalog = fixture_catalog();
    catalog.tables[1].columns.push(writable_col(
        "weight",
        ColumnType::Real,
        false,
        ColumnWritePolicy::InsertRequired,
        None,
    ));
    let mut core = Core::open(&path, catalog.clone()).expect("open fractional fixture");
    let mut insert = insert_note_op(INSERT_ID, NOTE_ID, "fractional weight");
    insert.changes[0]
        .data
        .insert("weight".to_owned(), json!(1.25));
    core.submit(insert).expect("insert fractional value");

    let mut invalid = insert_note_op(EDIT_ID, NOTE_ID_TWO, "text weight");
    invalid.changes[0]
        .data
        .insert("weight".to_owned(), json!("1.25"));
    assert!(matches!(
        core.submit(invalid),
        Err(SyncError::InvalidValue { table, column, .. })
            if table == "notes" && column == "weight"
    ));

    drop(core);
    let core = Core::open(&path, catalog).expect("reopen fractional fixture");
    let rows = core
        .read(Read::table("notes"))
        .expect("read fractional value");
    assert_eq!(rows[0]["weight"], json!(1.25));
}

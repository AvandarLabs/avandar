use super::*;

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
fn generated_catalog_binds_scoped_defaults_and_preserves_replay_after_reopen() {
    let bytes = include_bytes!("../../../../../../shared/sync/catalog.gen.json");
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
        assert!(first.rows[0]["created_at"].as_str() < second.rows[0]["created_at"].as_str());
        assert_eq!(first.rows[0]["created_at"], first.rows[0]["updated_at"]);
        let before = core
            .read(Read::table("comments").order_by("id", SortDirection::Asc))
            .expect("rows");
        let request = core.operations().expect("operations")[0]
            .request_bytes
            .clone();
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
        assert!(third.rows[0]["created_at"].as_str() > second.rows[0]["created_at"].as_str());
    }
}

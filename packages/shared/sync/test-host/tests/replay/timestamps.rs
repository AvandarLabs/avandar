use super::*;

struct SeededOrderingComments {
    edited_earlier_id: Uuid,
    edited_later_id: Uuid,
    unedited_ids: [Uuid; 2],
}

fn seed_comments_for_ordering(fixture: &LocalDbFixture) -> SeededOrderingComments {
    let mut client = Client::connect(&fixture.db_url, NoTls).expect("connect for ordering seed");
    let seeded = SeededOrderingComments {
        edited_earlier_id: Uuid::new_v4(),
        edited_later_id: Uuid::new_v4(),
        unedited_ids: [Uuid::new_v4(), Uuid::new_v4()],
    };
    let body_for = |text: &str| {
        json!({
            "type": "doc",
            "content": [
                {
                    "type": "paragraph",
                    "content": [{ "type": "text", "text": text }]
                }
            ]
        })
        .to_string()
    };

    for (comment_id, text) in [
        (seeded.unedited_ids[0], "unedited one"),
        (seeded.edited_earlier_id, "edited earlier"),
        (seeded.edited_later_id, "edited later"),
        (seeded.unedited_ids[1], "unedited two"),
    ] {
        client
            .execute(
                "INSERT INTO public.comments (
                   id, workspace_id, individual_id, author_user_id, body, body_text, body_schema_version
                 )
                 VALUES ($1, $2, $3, $4, $5::text::jsonb, $6, 1)",
                &[
                    &comment_id,
                    &fixture.workspace_id,
                    &fixture.individual_id,
                    &fixture.author_id,
                    &body_for(text),
                    &text,
                ],
            )
            .expect("seed comment row for ordering parity");
    }

    let mut edit_comment = |comment_id: Uuid, text: &str| {
        client
            .execute(
                "UPDATE public.comments SET body = $2::text::jsonb, body_text = $3 WHERE id = $1",
                &[&comment_id, &body_for(text), &text],
            )
            .expect("edit seeded comment for ordering parity");
    };
    // Separate autocommit updates give the revision trigger distinct now() values.
    edit_comment(seeded.edited_earlier_id, "edited earlier updated");
    thread::sleep(Duration::from_millis(25));
    edit_comment(seeded.edited_later_id, "edited later updated");

    seeded
}

#[test]
fn pull_succeeds_when_server_holds_infinity_and_five_digit_year_deleted_at() {
    let fixture = LocalDbFixture::create();
    let live_id = Uuid::new_v4();
    let inf_id = Uuid::new_v4();
    let future_id = Uuid::new_v4();

    let mut client = Client::connect(&fixture.db_url, NoTls).expect("connect to seed comments");
    let mut tx = client
        .transaction()
        .expect("begin comment seed transaction");
    tx.batch_execute("SET LOCAL ROLE authenticated")
        .expect("assume authenticated role");
    let claims = json!({ "sub": fixture.author_id, "role": "authenticated" });
    tx.query_one(
        "SELECT set_config('request.jwt.claims', $1, true)",
        &[&claims.to_string()],
    )
    .expect("set author claims");
    for id in [live_id, inf_id, future_id] {
        tx.execute(
            r#"INSERT INTO public.comments (
                 id, workspace_id, individual_id, author_user_id, body, body_text, body_schema_version
               )
               VALUES ($1, $2, $3, $4,
                 '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"seeded comment"}]}]}',
                 'seeded comment', 1)"#,
            &[&id, &fixture.workspace_id, &fixture.individual_id, &fixture.author_id],
        )
        .expect("insert live comment");
    }
    for (id, timestamp) in [(inf_id, "infinity"), (future_id, "10000-01-01T00:00:00Z")] {
        let updated = tx
            .execute(
                "UPDATE public.comments SET deleted_at = $2::text::timestamptz WHERE id = $1",
                &[&id, &timestamp],
            )
            .expect("soft-delete as the authenticated author");
        assert_eq!(updated, 1);
    }
    tx.commit().expect("commit seeded comments");

    let dir = TempDir::new().expect("tempdir");
    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &dir.path().join("server-timestamps.sqlite"),
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &format!("page-{}", Uuid::new_v4().simple()),
        control_token: &format!("ctrl-{}", Uuid::new_v4().simple()),
        port: 0,
        dispatch_log: &dir.path().join("dispatch.jsonl"),
        barrier: None,
        start_disconnected: false,
    });

    let (pull_status, pull_body) = host.control_post("/control/pull");
    assert_eq!(
        pull_status, 200,
        "pull server-stored timestamps: {pull_body}"
    );

    let (read_status, read_body) = host.page_request(&json!({
        "table": "comments",
        "orderBy": [
            { "column": "deleted_at", "direction": "asc" },
            { "column": "id", "direction": "asc" }
        ]
    }));
    assert_eq!(read_status, 200, "read ordered timestamps: {read_body}");
    let rows = read_body.as_array().expect("comment rows");
    let expected = [
        (future_id, Some("10000-01-01T00:00:00+00:00")),
        (inf_id, Some("infinity")),
        (live_id, None),
    ];
    assert_eq!(rows.len(), expected.len());
    for (row, (id, deleted_at)) in rows.iter().zip(expected) {
        assert_eq!(row["id"], json!(id));
        assert_eq!(row["deleted_at"], json!(deleted_at));
    }
    host.shutdown();
}

fn assert_ordering_parity(
    host: &SpawnedHost,
    client: &mut Client,
    workspace_id: Uuid,
    direction: &str,
    pg_order: &str,
) -> Vec<String> {
    let pages: &[(Option<i64>, Option<i64>)] = &[
        (None, None),
        (Some(2), Some(0)),
        (Some(2), Some(1)),
        (Some(2), Some(2)),
    ];

    let mut full_ids = Vec::new();
    for &(limit, offset) in pages {
        let mut req = json!({
            "table": "comments",
            "orderBy": [
                { "column": "edited_at", "direction": direction },
                { "column": "id", "direction": "asc" }
            ]
        });
        if let Some(lim) = limit {
            req["limit"] = json!(lim);
        }
        if let Some(off) = offset {
            req["offset"] = json!(off);
        }

        let (status, body) = host.page_request(&req);
        assert_eq!(
            status, 200,
            "local read failed for direction={direction}, limit={limit:?}, offset={offset:?}: {body}"
        );
        let local_ids: Vec<String> = body
            .as_array()
            .expect("read response must be an array")
            .iter()
            .map(|row| {
                row.get("id")
                    .and_then(Value::as_str)
                    .expect("comment id must be string")
                    .to_owned()
            })
            .collect();

        let pg_rows = if let (Some(lim), Some(off)) = (limit, offset) {
            let sql = format!(
                "SELECT id::text FROM public.comments WHERE workspace_id = $1 ORDER BY edited_at {pg_order}, id ASC LIMIT $2 OFFSET $3"
            );
            client
                .query(&sql, &[&workspace_id, &lim, &off])
                .expect("query paged postgres order")
        } else {
            let sql = format!(
                "SELECT id::text FROM public.comments WHERE workspace_id = $1 ORDER BY edited_at {pg_order}, id ASC"
            );
            client
                .query(&sql, &[&workspace_id])
                .expect("query full postgres order")
        };
        let pg_ids: Vec<String> = pg_rows.into_iter().map(|r| r.get(0)).collect();

        assert_eq!(
            local_ids, pg_ids,
            "ordering mismatch for direction={direction}, limit={limit:?}, offset={offset:?}"
        );
        if limit.is_none() && offset.is_none() {
            full_ids = local_ids;
        }
    }
    full_ids
}

#[test]
fn nullable_edited_at_ordering_and_paging_matches_postgres() {
    let fixture = LocalDbFixture::create();
    let seeded = seed_comments_for_ordering(&fixture);

    let mut client =
        Client::connect(&fixture.db_url, NoTls).expect("connect to verify ordering seed");
    let counts = client
        .query_one(
            "SELECT
               COUNT(*)::bigint,
               COUNT(edited_at)::bigint,
               COUNT(DISTINCT edited_at)::bigint,
               COUNT(*) FILTER (WHERE edited_at IS NULL)::bigint
             FROM public.comments
             WHERE workspace_id = $1",
            &[&fixture.workspace_id],
        )
        .expect("count seeded edited_at values");
    assert_eq!(counts.get::<_, i64>(0), 4, "must seed four comments");
    assert_eq!(
        counts.get::<_, i64>(1),
        2,
        "exactly two seeded comments must have non-null edited_at before pull"
    );
    assert_eq!(
        counts.get::<_, i64>(2),
        2,
        "the two edited comments must have distinct edited_at timestamps"
    );
    assert_eq!(
        counts.get::<_, i64>(3),
        2,
        "exactly two seeded comments must have null edited_at before pull"
    );
    let timestamps_in_order: bool = client
        .query_one(
            "SELECT (SELECT edited_at FROM public.comments WHERE id = $1)
                  < (SELECT edited_at FROM public.comments WHERE id = $2)",
            &[&seeded.edited_earlier_id, &seeded.edited_later_id],
        )
        .expect("compare seeded edited_at timestamps")
        .get(0);
    assert!(
        timestamps_in_order,
        "the first edit must have an earlier edited_at than the second edit"
    );

    let dir = TempDir::new().expect("tempdir");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());

    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &dir.path().join("nullable-order-parity.sqlite"),
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dir.path().join("dispatch-order-parity.jsonl"),
        barrier: None,
        start_disconnected: false,
    });

    let (pull_status, pull_body) = host.control_post("/control/pull");
    assert_eq!(pull_status, 200, "initial pull must succeed: {pull_body}");

    let full_asc_ids = assert_ordering_parity(
        &host,
        &mut client,
        fixture.workspace_id,
        "asc",
        "ASC NULLS LAST",
    );
    let full_desc_ids = assert_ordering_parity(
        &host,
        &mut client,
        fixture.workspace_id,
        "desc",
        "DESC NULLS FIRST",
    );

    let mut sorted_null_ids = seeded.unedited_ids.map(|id| id.to_string());
    sorted_null_ids.sort();
    assert_eq!(
        full_asc_ids,
        [
            seeded.edited_earlier_id.to_string(),
            seeded.edited_later_id.to_string(),
            sorted_null_ids[0].clone(),
            sorted_null_ids[1].clone(),
        ],
        "ascending order must place null edited_at values last"
    );
    assert_eq!(
        full_desc_ids,
        [
            sorted_null_ids[0].clone(),
            sorted_null_ids[1].clone(),
            seeded.edited_later_id.to_string(),
            seeded.edited_earlier_id.to_string(),
        ],
        "descending order must place null edited_at values first"
    );
    assert_ne!(full_asc_ids, full_desc_ids);

    host.shutdown();
}

fn read_comment_id_timestamps(host: &SpawnedHost, req: &Value) -> Vec<(String, String)> {
    let (status, body) = host.page_request(req);
    assert_eq!(status, 200, "comments read must succeed: {body}");
    body.as_array()
        .expect("comments read must return JSON array")
        .iter()
        .map(|row| {
            let id = row
                .get("id")
                .and_then(Value::as_str)
                .expect("comment id must be a string")
                .to_owned();
            let created_at = row
                .get("created_at")
                .and_then(Value::as_str)
                .expect("comment created_at must be a string")
                .to_owned();
            (id, created_at)
        })
        .collect()
}

fn assert_waiting_comment_paging(
    host: &SpawnedHost,
    first_id: Uuid,
    second_id: Uuid,
    ts1: &str,
    ts2: &str,
) {
    assert_eq!(
        read_comment_id_timestamps(
            host,
            &json!({
                "table": "comments",
                "orderBy": [{ "column": "created_at", "direction": "desc" }],
                "limit": 1,
                "offset": 0
            })
        ),
        vec![(second_id.to_string(), ts2.to_owned())],
        "first page (limit 1, offset 0) must return second_id with ts2"
    );
    assert_eq!(
        read_comment_id_timestamps(
            host,
            &json!({
                "table": "comments",
                "orderBy": [{ "column": "created_at", "direction": "desc" }],
                "limit": 1,
                "offset": 1
            })
        ),
        vec![(first_id.to_string(), ts1.to_owned())],
        "second page (limit 1, offset 1) must return first_id with ts1"
    );
    assert_eq!(
        read_comment_id_timestamps(
            host,
            &json!({
                "table": "comments",
                "filters": [
                    { "column": "created_at", "op": { "type": "lt", "value": ts2 } }
                ],
                "orderBy": [{ "column": "created_at", "direction": "desc" }],
                "limit": 1
            })
        ),
        vec![(first_id.to_string(), ts1.to_owned())],
        "cursor filter created_at < ts2 must return first_id with ts1"
    );
}

#[test]
fn waiting_inserts_preserve_timestamps_and_paging_across_pull_and_restart() {
    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("waiting-timestamps.sqlite");
    let dispatch_log = dir.path().join("dispatch-waiting-ts.jsonl");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());

    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });

    let (init_pull_status, init_pull_body) = host.control_post("/control/pull");
    assert_eq!(
        init_pull_status, 200,
        "initial pull must succeed: {init_pull_body}"
    );

    let first_id = Uuid::new_v4();
    let (s1, r1) = host.page_request(&comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        first_id,
        "first waiting comment",
    ));
    assert_eq!(s1, 200, "first local insert must succeed: {r1}");
    let ts1 = r1["rows"][0]["created_at"]
        .as_str()
        .expect("first created_at")
        .to_owned();

    let second_id = Uuid::new_v4();
    let (s2, r2) = host.page_request(&comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        second_id,
        "second waiting comment",
    ));
    assert_eq!(s2, 200, "second local insert must succeed: {r2}");
    let ts2 = r2["rows"][0]["created_at"]
        .as_str()
        .expect("second created_at")
        .to_owned();

    assert!(
        ts2 > ts1,
        "second insert must have strictly newer created_at ({ts1} vs {ts2})"
    );

    let expected = vec![
        (second_id.to_string(), ts2.clone()),
        (first_id.to_string(), ts1.clone()),
    ];
    let desc_query = json!({
        "table": "comments",
        "orderBy": [{ "column": "created_at", "direction": "desc" }]
    });

    let (pull_before_send_status, pull_before_send_body) = host.control_post("/control/pull");
    assert_eq!(
        pull_before_send_status, 200,
        "pull while waiting must succeed: {pull_before_send_body}"
    );
    assert_eq!(
        read_comment_id_timestamps(&host, &desc_query),
        expected,
        "pull before send must preserve waiting insert timestamps and DESC order"
    );

    host.kill_hard();

    let restarted = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });
    thread::sleep(Duration::from_millis(10));

    let (pull_after_restart_status, pull_after_restart_body) =
        restarted.control_post("/control/pull");
    assert_eq!(
        pull_after_restart_status, 200,
        "pull after restart while waiting must succeed: {pull_after_restart_body}"
    );
    assert_eq!(
        read_comment_id_timestamps(&restarted, &desc_query),
        expected,
        "pull after restart must preserve exact waiting insert timestamps and DESC order"
    );

    assert_waiting_comment_paging(&restarted, first_id, second_id, &ts1, &ts2);
    restarted.shutdown();
}

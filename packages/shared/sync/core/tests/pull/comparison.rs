use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use rusqlite::Connection;

use super::comparison_server::group_of;
use super::*;

/// Changes when another connection commits a write.
fn data_version(connection: &Connection) -> i64 {
    connection
        .pragma_query_value(None, "data_version", |row| row.get(0))
        .expect("data version")
}

#[test]
fn an_unchanged_pull_sends_digests_and_neither_writes_nor_publishes() {
    let (mut core, server, computer) = downloaded();
    let observer = Connection::open(&computer.path).expect("open observer");
    let before = data_version(&observer);
    let seq = core.change_seq();

    pull(&mut core, &server).expect("unchanged pull");

    let requests = server.take_requests();
    assert_eq!(requests.len(), 1);
    assert_eq!(requests[0]["keys"], json!({}));
    let digests = requests[0]["groups"]["folders"]["digests"]
        .as_object()
        .expect("digests");
    assert!(digests.contains_key(&group_of(&id(1)).to_string()));
    assert_eq!(data_version(&observer), before, "no write was committed");
    assert_eq!(core.change_seq(), seq);
    assert!(core.changes_since(seq).is_empty());
}

#[test]
fn a_pull_reads_and_rewrites_only_the_rows_that_changed() {
    let (mut core, server, computer) = downloaded();
    let raw = Connection::open(&computer.path).expect("open raw store");
    // Reading this row would fail, and rewriting it would repair it.
    raw.execute(
        "UPDATE folders SET kind = NULL, title = NULL WHERE id = ?1",
        [id(2)],
    )
    .expect("mark an unchanged row");
    raw.execute("UPDATE labels SET text = 'marked' WHERE id = ?1", [id(21)])
        .expect("mark an unchanged label");
    server.edit(|rows| rows.put("folders", folder(1, "renamed")));

    let seq = core.change_seq();
    pull(&mut core, &server).expect("pull one changed row");

    assert_eq!(rows(&core, "folders")[0]["title"], "renamed");
    let title: Option<String> = raw
        .query_row("SELECT title FROM folders WHERE id = ?1", [id(2)], |row| {
            row.get(0)
        })
        .expect("marked folder");
    assert_eq!(title, None);
    let tables: Vec<ChangeEvent> = core.changes_since(seq);
    assert_eq!(tables.len(), 1, "one event for the whole pull");
    assert_eq!(tables[0].tables, ["folders"]);
}

#[test]
fn the_first_complete_pull_announces_every_table_even_when_empty() {
    let server = ComparisonServer::new(ServerRows::new());
    let mut core = Computer::workspace().open();
    pull(&mut core, &server).expect("pull an empty workspace");
    assert_eq!(rows(&core, "folders"), Vec::<Value>::new());
    assert_eq!(core.changes_since(0)[0].tables, ["folders", "labels"]);
}

#[test]
fn a_restored_server_replaces_every_row_in_one_step() {
    let (mut core, server, computer) = downloaded();
    server.edit(|rows| {
        rows.server_id = Uuid::new_v4();
        rows.remove("folders", &id(1));
        // Same version text as before, but another server wrote it.
        rows.put_version("folders", folder(2, "restored"), "1005");
    });
    cut_connection_at(&server, 3);
    let before = rows(&core, "folders");
    pull(&mut core, &server).expect_err("cut while the new server answers");
    assert_eq!(rows(&core, "folders"), before);

    server.before_answer(|_, _| Ok(()));
    let seq = core.change_seq();
    pull(&mut core, &server).expect("full comparison with the restored server");
    assert_matches_server(&core, &server);
    assert_eq!(core.changes_since(seq).len(), 1);
    drop(core);
    server.take_requests();
    let mut core = computer.open();
    pull(&mut core, &server).expect("unchanged pull");
    assert_eq!(
        server.take_requests().len(),
        1,
        "the new identity is stored"
    );
}

#[test]
fn a_server_change_between_pages_discards_the_staged_pages() {
    let server = seeded_server();
    server.before_answer(|count, rows| {
        if count == 3 {
            rows.server_id = Uuid::new_v4();
            rows.remove("folders", &id(1));
            rows.remove("folders", &id(2));
        }
        Ok(())
    });
    let mut core = Computer::workspace().open();
    pull(&mut core, &server).expect("pull across a restore");
    assert_matches_server(&core, &server);
    let requests = server.take_requests();
    let staged = &requests[2]["groups"]["folders"]["digests"];
    assert_ne!(*staged, json!({}), "pages were staged before");
    assert_eq!(requests[3]["keys"], json!({}));
    assert_eq!(requests[3]["groups"]["folders"]["digests"], json!({}));
}

#[test]
fn a_busy_table_lists_every_key_and_settles_within_ten_requests() {
    let server = seeded_server();
    server.edit(|rows| rows.max_changes = 1000);
    let mut core = Computer::workspace().open();
    pull(&mut core, &server).expect("first complete pull");
    server.take_requests();
    let num_live_labels = Arc::new(AtomicUsize::new(0));
    server.before_answer(move |_, rows| {
        // Keep changing rows in groups that the last reply did not name.
        let number = 100 + num_live_labels.fetch_add(1, Ordering::SeqCst) as u128;
        rows.put("labels", label(number, 1, "live"));
        rows.put(
            "labels",
            label(11 + number % 3, 1, &format!("edit {number}")),
        );
        Ok(())
    });

    pull(&mut core, &server).expect("the busy table settles");

    let requests = server.take_requests();
    assert!((4..=10).contains(&requests.len()), "{}", requests.len());
    let last = requests.last().expect("last request");
    assert_eq!(last["groups"]["labels"]["digests"], json!({}));
    assert!(
        last["keys"]["labels"]
            .as_object()
            .expect("listed keys")
            .len()
            > 6
    );
    assert_ne!(
        last["groups"]["folders"]["digests"],
        json!({}),
        "quiet table"
    );
    assert_matches_server(&core, &server);
}

#[test]
fn replies_cut_short_by_the_size_limits_do_not_exhaust_a_pull() {
    let mut rows = ServerRows::new();
    rows.max_changes = 1;
    for number in 1..=40 {
        rows.put("folders", folder(number, "many"));
    }
    let server = ComparisonServer::new(rows);
    let mut core = Computer::workspace().open();
    pull(&mut core, &server).expect("a long first download");
    assert!(server.take_requests().len() >= 40);
    assert_matches_server(&core, &server);
}

/// Size the server counts, which prints a space after each colon and comma.
fn printed_len(request: &Value) -> usize {
    match request {
        Value::Object(fields) => {
            let inner: usize = fields
                .iter()
                .map(|(key, value)| json!(key).to_string().len() + 2 + printed_len(value))
                .sum();
            inner + 2 + 2 * fields.len().saturating_sub(1)
        }
        Value::Array(items) => {
            let inner: usize = items.iter().map(printed_len).sum();
            inner + 2 + 2 * items.len().saturating_sub(1)
        }
        other => other.to_string().len(),
    }
}

const REQUEST_LIMIT: usize = 16 * 1024 * 1024;

/// A store whose keys and versions together pass the request limit.
fn oversized_listing() -> (Core, ComparisonServer) {
    let mut rows = ServerRows::new();
    let filler = "v".repeat(64 * 1024);
    for number in 1..=300 {
        rows.put_version(
            "labels",
            label(number, 1, "wide"),
            &format!("{number}{filler}"),
        );
    }
    let server = ComparisonServer::new(rows);
    let mut core = Computer::workspace().open();
    pull(&mut core, &server).expect("first complete pull");
    server.take_requests();
    (core, server)
}

#[test]
fn a_listing_over_the_request_limit_is_split_and_still_completes() {
    let (mut core, server) = oversized_listing();
    server.edit(|rows| {
        for number in 1..=300 {
            rows.put("labels", label(number, 1, "narrow"));
        }
    });
    pull(&mut core, &server).expect("compare in parts");
    let requests = server.take_requests();
    for request in &requests {
        assert!(printed_len(request) <= REQUEST_LIMIT);
    }
    assert!(requests.len() > 2, "one listing would not fit");
    assert_matches_server(&core, &server);
}

#[test]
fn a_busy_table_too_large_to_list_falls_back_to_the_unfinished_groups() {
    let (mut core, server) = oversized_listing();
    server.before_answer(|count, rows| {
        if count <= 5 {
            rows.put("labels", label(count as u128, 1, &format!("edit {count}")));
        }
        Ok(())
    });
    pull(&mut core, &server).expect("finishes once writes pause");
    let requests = server.take_requests();
    assert!(requests.len() > 5);
    let last = requests.last().expect("last request");
    assert_ne!(last["groups"]["labels"]["digests"], json!({}));
    assert!(
        requests
            .iter()
            .all(|request| printed_len(request) <= REQUEST_LIMIT)
    );
    assert_matches_server(&core, &server);
}

#[test]
fn a_table_that_never_settles_is_named_after_ten_replies() {
    let (mut core, server) = oversized_listing();
    let before = rows(&core, "labels");
    server.before_answer(|count, rows| {
        rows.put("labels", label(count as u128, 1, &format!("edit {count}")));
        Ok(())
    });
    let result = pull(&mut core, &server);
    assert!(
        matches!(&result, Err(SyncError::TableBusy { table }) if table == "labels"),
        "{result:?}"
    );
    assert_eq!(server.take_requests().len(), 10);
    assert_eq!(rows(&core, "labels"), before);
}

#[test]
fn a_refused_request_is_reported_and_never_repeated_unchanged() {
    struct Refusing(std::sync::Mutex<Vec<Vec<u8>>>);
    impl Transport for Refusing {
        fn request(&self, _: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
            self.0.lock().expect("requests").push(bytes.to_vec());
            Ok(br#"{"status":"error","reason":"request_too_large"}"#.to_vec())
        }
    }
    let (mut core, _server, _computer) = downloaded();
    let refusing = Refusing(std::sync::Mutex::new(Vec::new()));
    for _ in 0..3 {
        assert!(matches!(
            pull(&mut core, &refusing),
            Err(SyncError::RequestTooLarge)
        ));
    }
    let mut sent = refusing.0.into_inner().expect("requests");
    let num_sent = sent.len();
    sent.dedup();
    assert_eq!(sent.len(), num_sent, "a refused request was repeated");
    assert_eq!(rows(&core, "folders").len(), 2);
}

#[test]
fn typed_replies_without_a_page_keep_the_last_snapshot() {
    let (mut core, server, _computer) = downloaded();
    let result = pull(
        &mut core,
        &Script::new([json!({"status": "update_required"})]),
    );
    assert!(matches!(result, Err(SyncError::UpdateRequired)));

    let reason = json!({"status": "error", "reason": "response_too_large"});
    let result = pull(&mut core, &Script::new([reason]));
    assert!(matches!(result, Err(SyncError::IncompletePull { .. })));
    assert_matches_server(&core, &server);
}

#[test]
fn a_reply_cut_short_before_its_first_row_is_rejected() {
    let (mut core, server, _computer) = downloaded();
    let server_id = server.edit(|rows| rows.server_id);
    let held: Vec<u8> = [1, 2].map(|number| group_of(&id(number))).to_vec();
    let empty_group = (0..=u8::MAX).find(|group| !held.contains(group));
    for gone in [json!({}), json!({"folders": [id(9)]})] {
        let stalled = json!({"serverId": server_id, "changes": {"folders": []},
            "gone": gone, "more": {"folders": [empty_group]}, "complete": false});
        // The same reply again and again would keep the pull going forever.
        let result = pull(&mut core, &Script::new([stalled.clone(), stalled]));
        assert!(
            matches!(result, Err(SyncError::InvalidResponse { .. })),
            "{result:?}"
        );
        assert_matches_server(&core, &server);
    }
}

#[test]
fn contradictory_replies_are_rejected_without_a_partial_install() {
    let (mut core, server, _computer) = downloaded();
    let server_id = server.edit(|rows| rows.server_id);
    let valid = json!({"serverId": server_id, "changes": {}, "gone": {}, "more": {},
        "complete": true});
    let with = |field: &str, value: Value| {
        let mut reply = valid.clone();
        reply[field] = value;
        reply
    };
    let change = json!([{"key": id(1), "version": "2", "row": folder(9, "other key")}]);
    for reply in [
        with("more", json!({"folders": [1]})),
        with("complete", json!(false)),
        with("changes", json!({"folders": change})),
        with("changes", json!({"unknown": []})),
        with("serverId", json!(Uuid::new_v4())),
    ] {
        pull(&mut core, &Script::new([reply.clone()])).expect_err(&reply.to_string());
        assert_matches_server(&core, &server);
    }
}

use super::held_pull::{Workspace, assert_code, assert_quick, post_in_background, read_names};
use super::*;

/// Returns the state of each stored edit, in the order of the line.
fn states(host: &SpawnedHost) -> Vec<Value> {
    let operations = list_operations(host);
    operations.iter().map(|op| op["state"].clone()).collect()
}

fn comment_counts(fixture: &LocalDbFixture, comment_ids: [Uuid; 2]) -> [i64; 2] {
    comment_ids.map(|id| fixture.comment_count(id))
}

#[test]
fn reads_and_saves_finish_while_the_server_delays_a_send() {
    for trigger in ["poll loop", "/control/sync", "/control/send-next"] {
        let workspace = Workspace::downloaded();
        let fixture = &workspace.fixture;
        let is_polling = trigger == "poll loop";
        let poll_ms = if is_polling { 50 } else { 0 };
        let mut host = workspace.spawn_held_at("after_server_commit", poll_ms);
        let held = submit_comment(&host, fixture, fixture.individual_id);
        let request = (!is_polling).then(|| post_in_background(&host, trigger));
        wait_for_barrier(workspace.dir.path(), &mut host.child);

        let names = assert_quick("read during a send", || read_names(&host));
        assert_eq!(names, ["Replay Case Record"], "{trigger}");
        let later = assert_quick("save during a send", || {
            submit_comment(&host, fixture, fixture.individual_id)
        });
        assert_eq!(states(&host), ["sending", "waiting"], "{trigger}");
        assert_eq!(comment_counts(fixture, [held, later]), [1, 0], "{trigger}");

        workspace.release();
        if let Some(request) = request {
            let (status, body) = request.join().expect("request thread");
            assert_eq!(status, 200, "{trigger}: {body}");
        }
        let num_sent = if trigger == "/control/send-next" {
            assert_eq!(states(&host), ["accepted", "waiting"]);
            1
        } else {
            wait_until_synced(&host);
            2
        };
        // The host writes its log while it polls, so stop it first.
        host.shutdown();
        let dispatches = read_apply_dispatches(&workspace.dispatch_log());
        assert_eq!(dispatches.len(), num_sent, "{trigger}");
        let counts = comment_counts(fixture, [held, later]);
        assert_eq!(counts, [1, i64::from(num_sent == 2)], "{trigger}");
        assert_eq!(fixture.created_events_count(held), 1, "{trigger}");
    }
}

/// Changes the stored identity of the server, without which no pull can start.
fn set_server_id(store: &Path, expression: &str) {
    let num_changed = rusqlite::Connection::open(store)
        .expect("open the store")
        .execute(&format!("UPDATE state SET server_id = {expression}"), [])
        .expect("change the server identity");
    assert_eq!(num_changed, 1);
}

#[test]
fn an_edit_is_sent_after_a_failed_pull_and_the_error_is_still_reported() {
    let workspace = Workspace::downloaded();
    let fixture = &workspace.fixture;
    let mut host = workspace.spawn_held_at("before_dispatch", 0);
    let comment_id = submit_comment(&host, fixture, fixture.individual_id);
    set_server_id(&workspace.db_path(), "'damaged ' || server_id");
    let request = post_in_background(&host, "/control/sync");
    wait_for_barrier(workspace.dir.path(), &mut host.child);
    // The pull after the send works, so the error can only be that of the first.
    set_server_id(&workspace.db_path(), "replace(server_id, 'damaged ', '')");
    workspace.release();

    let response = request.join().expect("request thread");
    assert_code(&response, 500, "sync_failed");
    assert_eq!(response.1["error"], "invalid UUID value");
    assert_eq!(fixture.comment_count(comment_id), 1);
    assert_eq!(list_operations(&host), Vec::<Value>::new());
    host.shutdown();
}

/// Ends the connection over which the host sends, as a server that restarts does.
/// The host may notice the end before it reads the reason, which is `57P01`.
fn end_server_connection(fixture: &LocalDbFixture) {
    let num_ended: i64 = Client::connect(&fixture.db_url, NoTls)
        .expect("connect")
        .query_one(
            "SELECT count(*) FILTER (WHERE pg_terminate_backend(pid))
             FROM pg_stat_activity WHERE application_name = $1",
            &[&fixture.host_application_name()],
        )
        .expect("end the connection")
        .get(0);
    assert_eq!(num_ended, 1, "the host sends over one connection");
}

fn wait_until_blocked(fixture: &LocalDbFixture) {
    let mut client = Client::connect(&fixture.db_url, NoTls).expect("connect");
    let deadline = Instant::now() + Duration::from_secs(10);
    let is_blocked = |client: &mut Client| -> bool {
        client
            .query_one(
                "SELECT EXISTS (
                   SELECT 1 FROM pg_stat_activity
                   WHERE application_name = $1 AND wait_event_type = 'Lock'
                 )",
                &[&fixture.host_application_name()],
            )
            .expect("read the activity")
            .get(0)
    };
    while !is_blocked(&mut client) {
        assert!(Instant::now() < deadline, "the request is not blocked");
        thread::sleep(Duration::from_millis(10));
    }
}

/// Checks that the delivery is unknown, sends the edit once more and expects one
/// comment after requests with the same bytes.
fn assert_sent_again(
    workspace: &Workspace,
    host: &SpawnedHost,
    comment_id: Uuid,
    num_requests: usize,
) {
    let operations = list_operations(host);
    assert_eq!(operations.len(), 1);
    assert_eq!(operations[0]["state"], "sending");
    let saved_request = ApplyDispatchDigest::from_operation(&operations[0]);
    assert_eq!(workspace.fixture.comment_count(comment_id), 0);

    let (status, body) = host.control_post("/control/sync");
    assert_eq!(status, 200, "send it again: {body}");
    assert_eq!(list_operations(host), Vec::<Value>::new());
    assert_eq!(workspace.fixture.comment_count(comment_id), 1);
    assert_eq!(workspace.fixture.created_events_count(comment_id), 1);
    assert_eq!(
        read_apply_dispatches(&workspace.dispatch_log()),
        vec![saved_request; num_requests]
    );
}

#[test]
fn a_connection_that_ends_before_the_commit_leaves_the_delivery_unknown() {
    let workspace = Workspace::downloaded();
    let fixture = &workspace.fixture;
    let mut host = workspace.spawn_held_at("after_dispatch", 0);
    let comment_id = submit_comment(&host, fixture, fixture.individual_id);
    let request = post_in_background(&host, "/control/sync");
    wait_for_barrier(workspace.dir.path(), &mut host.child);
    end_server_connection(fixture);
    workspace.release();

    let response = request.join().expect("request thread");
    assert_code(&response, 502, "unconfirmed_send");
    assert_sent_again(&workspace, &host, comment_id, 2);
    host.shutdown();
}

#[test]
fn nothing_is_pulled_while_ended_connections_leave_a_delivery_unknown() {
    let workspace = Workspace::downloaded();
    let fixture = &workspace.fixture;
    let host = workspace.spawn(0, |_| {});
    let comment_id = submit_comment(&host, fixture, fixture.individual_id);
    let mut client = Client::connect(&fixture.db_url, NoTls).expect("connect");
    let mut lock = client.transaction().expect("begin");
    lock.execute(
        "SELECT 1 FROM public.individuals WHERE id = $1 FOR UPDATE",
        &[&fixture.individual_id],
    )
    .expect("lock the record that the comment belongs to");
    let fail_to_send = || {
        let request = post_in_background(&host, "/control/sync");
        wait_until_blocked(fixture);
        end_server_connection(fixture);
        let response = request.join().expect("request thread");
        assert_code(&response, 502, "unconfirmed_send");
        workspace.pull_count()
    };

    let num_pulls = fail_to_send();
    assert_eq!(fail_to_send(), num_pulls);

    lock.rollback().expect("unlock the record");
    assert_sent_again(&workspace, &host, comment_id, 3);
    host.shutdown();
}

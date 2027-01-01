use super::held_pull::{Workspace, change_seq, read_names, wait_for_change};
use super::visible_rows::damage_waiting_edit;
use super::*;

/// Longer than any test runs, so that only a signal can start another sync.
const NEVER_MS: u64 = 3_600_000;

fn signal(host: &SpawnedHost, kind: &str) -> Value {
    let (status, body) = host.control_post_body("/control/signal", &json!({ "signal": kind }));
    assert_eq!(status, 200, "{kind}: {body}");
    body["syncs"].clone()
}

/// Starts a host that only a signal, a save or the end of a wait makes sync, and
/// waits for its first download.
fn spawn_unpolled(workspace: &Workspace) -> SpawnedHost {
    let host = workspace.spawn(NEVER_MS, |_| {});
    wait_for_change(&host, 0);
    host
}

fn wait_until_failed(host: &SpawnedHost) {
    let deadline = Instant::now() + Duration::from_secs(10);
    while list_operations(host)[0]["lastError"].is_null() {
        assert!(Instant::now() < deadline, "no attempt has failed");
        thread::sleep(Duration::from_millis(10));
    }
}

#[test]
fn a_host_downloads_at_start_and_syncs_again_on_each_lifecycle_signal() {
    let workspace = Workspace::new();
    let host = workspace.spawn(NEVER_MS, |_| {});
    wait_for_change(&host, 0);
    assert_eq!(read_names(&host), ["Replay Case Record"]);

    for kind in ["foreground", "wake", "network"] {
        let since = change_seq(&host);
        workspace.rename_individual(kind);
        assert_eq!(signal(&host, kind), json!(true));
        wait_for_change(&host, since);
        assert_eq!(read_names(&host), [kind]);
    }
    assert_eq!(signal(&host, "beforeClose"), json!(false));
    host.shutdown();
}

#[test]
fn a_save_is_sent_at_once_while_the_schedule_runs() {
    let workspace = Workspace::new();
    let fixture = &workspace.fixture;
    let host = spawn_unpolled(&workspace);

    let comment_id = submit_comment(&host, fixture, fixture.individual_id);

    wait_until_synced(&host);
    assert_eq!(fixture.comment_count(comment_id), 1);
    host.shutdown();
}

#[test]
fn a_save_waits_while_the_schedule_is_off() {
    let workspace = Workspace::downloaded();
    let fixture = &workspace.fixture;
    let host = workspace.spawn(0, |_| {});
    submit_comment(&host, fixture, fixture.individual_id);
    assert_eq!(signal(&host, "network"), json!(false));
    thread::sleep(Duration::from_millis(300));
    assert_eq!(list_operations(&host)[0]["attempts"], 0);
    host.shutdown();
}

/// Replaces a part of the stored request.
fn replace_in_request(store: &Path, from: &str, to: &str) {
    let expression =
        format!("CAST(replace(CAST(request_bytes AS TEXT), '{from}', '{to}') AS BLOB)");
    damage_waiting_edit(store, &expression);
}

#[test]
fn a_failed_edit_is_sent_again_when_its_wait_ends() {
    let workspace = Workspace::downloaded();
    let fixture = &workspace.fixture;
    let offline = workspace.spawn(0, |_| {});
    let comment_id = submit_comment(&offline, fixture, fixture.individual_id);
    offline.shutdown();
    replace_in_request(&workspace.db_path(), "queued comment", r"\u0000");

    // Nothing but the end of the wait, after one or two seconds, can make this
    // host sync a second time.
    let host = workspace.spawn(NEVER_MS, |_| {});
    wait_until_failed(&host);
    replace_in_request(&workspace.db_path(), r"\u0000", "queued comment");

    wait_until_synced(&host);
    assert_eq!(fixture.comment_count(comment_id), 1);
    host.shutdown();
}

#[test]
fn a_lifecycle_signal_ends_the_wait_of_a_failed_edit() {
    let workspace = Workspace::downloaded();
    let fixture = &workspace.fixture;
    let offline = workspace.spawn(0, |_| {});
    let comment_id = submit_comment(&offline, fixture, fixture.individual_id);
    offline.shutdown();
    replace_in_request(&workspace.db_path(), r#""contract":1"#, r#""contract":0"#);

    // The server wants a newer app, which makes the edit wait five minutes.
    let host = workspace.spawn(NEVER_MS, |_| {});
    wait_until_failed(&host);
    replace_in_request(&workspace.db_path(), r#""contract":0"#, r#""contract":1"#);

    assert_eq!(signal(&host, "network"), json!(true));
    wait_until_synced(&host);
    assert_eq!(fixture.comment_count(comment_id), 1);
    host.shutdown();
}

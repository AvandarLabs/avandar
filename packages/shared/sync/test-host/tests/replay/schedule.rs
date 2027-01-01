use super::held_pull::{Workspace, assert_code, change_seq, read_names, wait_for_change};
use super::visible_rows::damage_waiting_edit;
use super::*;

/// Longer than any test runs, so that only a signal can start another sync.
const NEVER_MS: u64 = 3_600_000;

const CURRENT_CONTRACT: &str = r#""contract":1"#;

/// Makes the server ask for a newer app. The edit then waits five minutes, which
/// is longer than any test runs.
const OLD_CONTRACT: &str = r#""contract":0"#;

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
fn replace_in_request(workspace: &Workspace, from: &str, to: &str) {
    let expression =
        format!("CAST(replace(CAST(request_bytes AS TEXT), '{from}', '{to}') AS BLOB)");
    damage_waiting_edit(&workspace.db_path(), &expression);
}

/// Saves a comment that no host has tried to send, and returns its ID.
fn save_unsent_comment(workspace: &Workspace) -> Uuid {
    let fixture = &workspace.fixture;
    let host = workspace.spawn(0, |_| {});
    let comment_id = submit_comment(&host, fixture, fixture.individual_id);
    host.shutdown();
    comment_id
}

#[test]
fn a_failed_edit_is_sent_again_when_its_wait_ends() {
    let workspace = Workspace::downloaded();
    let comment_id = save_unsent_comment(&workspace);
    replace_in_request(&workspace, "queued comment", r"\u0000");

    // Nothing but the end of the wait, after one or two seconds, can make this
    // host sync a second time.
    let host = workspace.spawn(NEVER_MS, |_| {});
    wait_until_failed(&host);
    replace_in_request(&workspace, r"\u0000", "queued comment");

    wait_until_synced(&host);
    assert_eq!(workspace.fixture.comment_count(comment_id), 1);
    host.shutdown();
}

#[test]
fn a_lifecycle_signal_ends_the_wait_of_a_failed_edit() {
    let workspace = Workspace::downloaded();
    let comment_id = save_unsent_comment(&workspace);
    replace_in_request(&workspace, CURRENT_CONTRACT, OLD_CONTRACT);

    let host = workspace.spawn(NEVER_MS, |_| {});
    wait_until_failed(&host);
    replace_in_request(&workspace, OLD_CONTRACT, CURRENT_CONTRACT);

    assert_eq!(signal(&host, "network"), json!(true));
    wait_until_synced(&host);
    assert_eq!(workspace.fixture.comment_count(comment_id), 1);
    host.shutdown();
}

#[test]
fn a_lifecycle_signal_during_a_send_ends_the_wait_that_its_failure_starts() {
    let workspace = Workspace::downloaded();
    let comment_id = save_unsent_comment(&workspace);
    replace_in_request(&workspace, CURRENT_CONTRACT, OLD_CONTRACT);

    let mut host = workspace.spawn_held_at("after_server_commit", NEVER_MS);
    wait_for_barrier(workspace.dir.path(), &mut host.child);
    assert_eq!(signal(&host, "network"), json!(true));
    // The held attempt has read its bytes, so only the next one can succeed.
    replace_in_request(&workspace, OLD_CONTRACT, CURRENT_CONTRACT);
    workspace.release();

    wait_until_synced(&host);
    assert_eq!(workspace.fixture.comment_count(comment_id), 1);
    host.shutdown();
    let dispatches = read_apply_dispatches(&workspace.dispatch_log());
    assert_eq!(dispatches.len(), 2);
}

/// Keeps the files in a directory from being deleted, and returns the
/// permissions that allow it again.
fn forbid_deletion(dir: &Path) -> fs::Permissions {
    let original = fs::metadata(dir).expect("read permissions").permissions();
    let mut read_only = original.clone();
    read_only.set_readonly(true);
    fs::set_permissions(dir, read_only).expect("forbid deletion");
    original
}

#[test]
fn the_schedule_stops_with_the_removal_of_the_workspace_even_if_its_files_remain() {
    let workspace = Workspace::downloaded();
    let fixture = &workspace.fixture;
    // Without a connection, no sync can find out that the workspace is gone.
    let host = workspace.spawn(NEVER_MS, |command| {
        command.arg("--start-disconnected");
    });
    submit_comment(&host, fixture, fixture.individual_id);

    let refused = host.control_post("/control/remove");
    assert_code(&refused, 409, "unsent_edits");
    assert_eq!(signal(&host, "network"), json!(true));

    let permissions = forbid_deletion(workspace.dir.path());
    let discard = json!({ "discardUnsent": true });
    let failed = host.control_post_body("/control/remove", &discard);
    fs::set_permissions(workspace.dir.path(), permissions).expect("allow deletion");
    assert_code(&failed, 500, "storage_error");
    assert!(workspace.db_path().exists());
    assert_eq!(signal(&host, "network"), json!(false));

    assert_eq!(host.control_post("/control/remove").0, 200);
    assert!(!workspace.db_path().exists());
    host.shutdown();
}

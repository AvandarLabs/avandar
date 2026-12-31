use super::held_pull::{Workspace, change_seq, read_names, wait_for_change};
use super::*;

/// Longer than any test runs, so that only a signal can start another sync.
const NEVER_MS: u64 = 3_600_000;

fn signal(host: &SpawnedHost, kind: &str) -> Value {
    let (status, body) = host.control_post_body("/control/signal", &json!({ "signal": kind }));
    assert_eq!(status, 200, "{kind}: {body}");
    body["syncs"].clone()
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

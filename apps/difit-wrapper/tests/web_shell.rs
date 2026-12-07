//! Integration test for the web-shell server: routing, embedded assets, the
//! groups fail-open, and the proxy error path — all without a running difit.

use std::path::Path;
use std::time::Duration;

use dif::github::registry::SharedRegistry;
use dif::web::{CommentChannels, ShellConfig, WebShell};

#[path = "support/shell_assets.rs"]
mod shell_assets;
mod support;
use support::free_port;

fn config(difit_port: u16, shell_port: u16, worktree: &str) -> ShellConfig {
    let review = support::review_paths(Path::new("/no/such/state"));
    let mut config = support::shell_config(difit_port, shell_port, review, "/no/such/repo".into());
    config.branch = "develop".into();
    config.worktree = worktree.into();
    config
}

fn start_develop_shell(difit_port: u16, shell_port: u16, channels: CommentChannels) -> WebShell {
    WebShell::start(config(difit_port, shell_port, "develop"), channels).expect("shell binds")
}

fn channels() -> CommentChannels {
    support::channels(SharedRegistry::in_memory())
}

/// The response's media type without parameters (`text/css; charset=utf-8` ->
/// `text/css`).
fn mime(resp: &ureq::http::Response<ureq::Body>) -> String {
    resp.headers()
        .get("content-type")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(';').next())
        .unwrap_or_default()
        .trim()
        .to_owned()
}

#[test]
fn meta_json_counts_difit_restarts_so_an_open_tab_reloads_itself() {
    let shell_port = free_port();
    let mut shell = start_develop_shell(free_port(), shell_port, channels());
    std::thread::sleep(Duration::from_millis(50));
    let restarts = || -> serde_json::Value {
        let meta: serde_json::Value =
            ureq::get(&format!("http://127.0.0.1:{shell_port}/__wrap/meta.json"))
                .call()
                .unwrap()
                .into_body()
                .read_json()
                .unwrap();
        meta["difitRestarts"].clone()
    };
    assert_eq!(restarts(), 0);
    shell.note_difit_restart();
    assert_eq!(restarts(), 1);
    shell.shutdown();
}

#[test]
fn serves_shell_assets_and_fails_soft_without_difit() {
    let shell_port = free_port();
    // Nothing is listening on this port, so proxied routes must 502, not hang.
    let difit_port = free_port();
    // A worktree named for a different branch: the pill should show.
    let mut shell = WebShell::start(config(difit_port, shell_port, "avandar"), channels())
        .expect("shell binds");
    std::thread::sleep(Duration::from_millis(50));
    let base = format!("http://127.0.0.1:{shell_port}");

    assert_header(&base);

    shell_assets::assert_assets(&base);

    assert_optional_documents(&base);

    assert_shell_actions(&base, &shell);

    shell.shutdown();
}

#[test]
fn delivery_mode_round_trips_and_send_all_reaches_the_tui() {
    let shell_port = free_port();
    let channels = channels();
    let mut shell = start_develop_shell(free_port(), shell_port, channels.clone());
    std::thread::sleep(Duration::from_millis(50));
    let base = format!("http://127.0.0.1:{shell_port}");

    let state: serde_json::Value = ureq::get(&format!("{base}/__wrap/dispatch.json"))
        .call()
        .unwrap()
        .into_body()
        .read_json()
        .unwrap();
    assert_eq!(state["mode"], "bulk", "bulk delivery is the default");

    let state: serde_json::Value = ureq::post(&format!("{base}/__wrap/dispatch"))
        .send(r#"{"mode":"eager"}"#)
        .unwrap()
        .into_body()
        .read_json()
        .unwrap();
    assert_eq!(state["mode"], "eager");
    assert!(!channels.dispatch.is_bulk());

    let sent = ureq::post(&format!("{base}/__wrap/send-all"))
        .send_empty()
        .unwrap();
    assert_eq!(sent.status(), 202);
    assert!(channels.dispatch.take_send_all());

    let github: serde_json::Value = ureq::get(&format!("{base}/__wrap/github.json"))
        .call()
        .unwrap()
        .into_body()
        .read_json()
        .unwrap();
    assert_eq!(github["available"], false, "no PR looked up yet");
    shell.shutdown();
}

/// A stand-in difit that holds one comment and accepts saves, recording the
/// body of each `POST /api/comments` it receives.
fn fake_difit(port: u16) -> std::sync::mpsc::Receiver<String> {
    let server = tiny_http::Server::http(("127.0.0.1", port)).unwrap();
    let (saved, received) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        for mut request in server.incoming_requests() {
            let body = if request.url().starts_with("/api/comments-json") {
                r#"{"version":1,"threads":[{"id":"t1","messages":[{"id":"m1","body":"held"}]}]}"#
                    .to_owned()
            } else {
                let mut posted = String::new();
                request.as_reader().read_to_string(&mut posted).unwrap();
                let _ = saved.send(posted);
                r#"{"success":true,"version":2}"#.to_owned()
            };
            let _ = request.respond(tiny_http::Response::from_string(body));
        }
    });
    received
}

#[test]
fn a_pr_bound_save_marks_only_the_new_comment_and_still_reaches_difit() {
    let difit_port = free_port();
    let saves = fake_difit(difit_port);
    let dir = tempfile::tempdir().unwrap();
    let channels = support::channels(SharedRegistry::load(dir.path().join("r-github.json")));
    let shell_port = free_port();
    let mut shell = start_develop_shell(difit_port, shell_port, channels.clone());
    std::thread::sleep(Duration::from_millis(50));
    let url = format!("http://127.0.0.1:{shell_port}/api/comments");
    let body = r#"{"threads":[{"id":"t1","messages":[{"id":"m1","body":"held"},{"id":"m2","body":"to the PR"}]}],"baseVersion":1}"#;

    // An untagged save (a TUI-bound comment) marks nothing.
    ureq::post(&url).send(body).unwrap();
    assert!(channels.github.github_ids().is_empty());

    ureq::post(&url)
        .header("X-Dif-Destination", "github")
        .send(body)
        .unwrap();
    let ids = channels.github.github_ids();
    assert_eq!(ids.len(), 1);
    assert!(ids.contains("m2"), "{ids:?}");
    assert_eq!(saves.recv_timeout(Duration::from_secs(1)).unwrap(), body);
    assert_eq!(saves.recv_timeout(Duration::from_secs(1)).unwrap(), body);
    assert!(
        channels.dispatch.take_send_now().is_empty(),
        "only a send-now save skips the bulk queue"
    );

    // A send-now save hands only the new comment to the LLM at once.
    ureq::post(&url)
        .header("X-Dif-Send", "now")
        .send(body)
        .unwrap();
    assert_eq!(channels.dispatch.take_send_now(), vec!["m2"]);
    assert_eq!(saves.recv_timeout(Duration::from_secs(1)).unwrap(), body);
    shell.shutdown();
}

#[test]
fn browser_connection_reports_reach_the_github_session() {
    let channels = channels();
    let shell = start_develop_shell(free_port(), free_port(), channels.clone());
    let response = ureq::post(&format!("{}__wrap/github/connection", shell.url()))
        .send_json(serde_json::json!({"online": false}))
        .unwrap();
    assert_eq!(response.status(), 202);
    assert!(
        !channels
            .github
            .read(|state| state.session.connection.is_online())
    );
}

fn assert_header(base: &str) {
    // Shell page.
    let html = ureq::get(&format!("{base}/"))
        .call()
        .unwrap()
        .into_body()
        .read_to_string()
        .unwrap();
    assert!(
        html.contains("id=\"brandTitle\""),
        "serves the shell document"
    );
    assert_eq!(
        html.matches(" title=\"").count(),
        1,
        "only the iframe keeps a native title (its accessible name); every other hint uses the shell's styled tooltip"
    );

    // meta.json carries the branch + worktree pill decision.
    let meta: serde_json::Value = ureq::get(&format!("{base}/__wrap/meta.json"))
        .call()
        .unwrap()
        .into_body()
        .read_json()
        .unwrap();
    assert_eq!(meta["branch"], "develop", "branch titles the header");
    assert_eq!(meta["worktree"], "avandar");
    assert_eq!(
        meta["showWorktree"], true,
        "pill shows when worktree differs from branch"
    );
}

fn assert_optional_documents(base: &str) {
    // inject.js.
    let inject = ureq::get(&format!("{base}/__wrap/inject.js"))
        .call()
        .unwrap()
        .into_body()
        .read_to_string()
        .unwrap();
    assert!(
        inject.contains("difit-viewed-index-v1/"),
        "serves inject.js"
    );

    // groups.json fail-open: missing guide → empty roster.
    let groups = ureq::get(&format!("{base}/__wrap/groups.json"))
        .call()
        .unwrap()
        .into_body()
        .read_to_string()
        .unwrap();
    let groups: serde_json::Value = serde_json::from_str(&groups).unwrap();
    assert_eq!(groups["status"], "missing");
    assert_eq!(groups["groups"], serde_json::json!([]));

    let summary = ureq::get(&format!("{base}/__wrap/diff-summary.md"))
        .call()
        .unwrap()
        .into_body()
        .read_to_string()
        .unwrap();
    assert_eq!(summary, "", "missing summary fails soft");
    let test_plan = ureq::get(&format!("{base}/__wrap/test-plan.md"))
        .call()
        .unwrap()
        .into_body()
        .read_to_string()
        .unwrap();
    assert_eq!(test_plan, "", "missing test plan fails soft");
}

fn assert_shell_actions(base: &str, shell: &WebShell) {
    // Regenerate bridge: POST flags the request; the TUI's poll takes it once.
    assert!(
        !shell.take_regen_request(),
        "no request pending before the POST"
    );
    let regen = ureq::post(&format!("{base}/__wrap/regenerate"))
        .send(b"")
        .unwrap();
    assert_eq!(regen.status(), 202, "regenerate is accepted");
    assert!(shell.take_regen_request(), "the POST set the flag");
    assert!(
        !shell.take_regen_request(),
        "the flag is cleared after one take"
    );

    // Unknown shell asset → 404.
    match ureq::get(&format!("{base}/__wrap/nope.css")).call() {
        Err(ureq::Error::StatusCode(404)) => {}
        other => panic!("expected 404 for unknown asset, got {other:?}"),
    }

    // Proxied routes with difit down → 502 (never hang).
    for path in ["/api/diff", "/__wrap/difit", "/assets/x.js"] {
        match ureq::get(&format!("{base}{path}")).call() {
            Err(ureq::Error::StatusCode(502)) => {}
            other => panic!("expected 502 for {path} with difit down, got {other:?}"),
        }
    }
}

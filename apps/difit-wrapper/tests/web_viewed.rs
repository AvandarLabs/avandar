//! The viewed routes over HTTP, without difit: toggles write viewed.json under
//! the lock with the disk hash, unsafe paths and read-only files are refused,
//! external writes bump the revision, and GitHub queueing follows the PR state.

mod support;

use std::path::Path;

use dif::github::registry::SharedRegistry;
use dif::github::session::PrState;
use dif::protocol::store::{ReadOutcome, read_doc};
use dif::protocol::viewed::{ViewedDoc, ViewedSource, ViewedStatus};
use dif::protocol::viewed_ops::sha256_hash;
use dif::web::WebShell;
use serde_json::{Value, json};

struct Rig {
    _tmp: tempfile::TempDir,
    base: String,
    viewed: std::path::PathBuf,
    registry: SharedRegistry,
    _shell: WebShell,
}

fn rig() -> Rig {
    rig_with_difit(support::free_port())
}

fn rig_with_difit(difit_port: u16) -> Rig {
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    std::fs::create_dir_all(repo.join("src")).unwrap();
    std::fs::write(repo.join("src/a.rs"), "test").unwrap();
    let review = support::review_paths(&tmp.path().join("state"));
    std::fs::create_dir_all(&review.review_dir).unwrap();
    let viewed = review.viewed_json();
    let registry = SharedRegistry::in_memory();
    let shell_port = support::free_port();
    let config = support::shell_config(difit_port, shell_port, review, repo);
    let channels = support::channels(registry.clone());
    let shell = WebShell::start(config, channels).unwrap();
    Rig {
        _tmp: tmp,
        base: format!("http://127.0.0.1:{shell_port}"),
        viewed,
        registry,
        _shell: shell,
    }
}

fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .http_status_as_error(false)
        .build()
        .into()
}

fn toggle(rig: &Rig, body: &Value) -> u16 {
    agent()
        .post(&format!("{}/__wrap/viewed", rig.base))
        .send_json(body)
        .unwrap()
        .status()
        .as_u16()
}

fn state(rig: &Rig) -> Value {
    agent()
        .get(&format!("{}/__wrap/viewed.json", rig.base))
        .call()
        .unwrap()
        .body_mut()
        .read_json()
        .unwrap()
}

fn doc(path: &Path) -> ViewedDoc {
    let ReadOutcome::Valid { doc, .. } = read_doc::<ViewedDoc>(path) else {
        panic!("viewed.json unreadable")
    };
    doc
}

#[test]
fn a_toggle_writes_the_disk_hash_and_queues_github_while_the_pr_is_unknown() {
    let rig = rig();
    assert_eq!(
        toggle(&rig, &json!({"path": "src/a.rs", "viewed": true})),
        200
    );
    let entry = doc(&rig.viewed).files.get("src/a.rs").cloned().unwrap();
    assert_eq!(
        (entry.state, entry.source),
        (ViewedStatus::Viewed, ViewedSource::Local)
    );
    assert_eq!(
        entry.content_hash.as_deref(),
        Some(sha256_hash(b"test").as_str())
    );
    assert_eq!(
        rig.registry.snapshot().queued_viewed.get("src/a.rs"),
        Some(&true)
    );
    assert_eq!(
        toggle(&rig, &json!({"path": "src/a.rs", "viewed": false})),
        200
    );
    let entry = doc(&rig.viewed).files.get("src/a.rs").cloned().unwrap();
    assert_eq!(
        (entry.state, entry.content_hash),
        (ViewedStatus::Unviewed, None)
    );
    assert_eq!(
        rig.registry.snapshot().queued_viewed.get("src/a.rs"),
        Some(&false)
    );
}

#[test]
fn a_branch_known_to_have_no_pr_does_not_queue() {
    let rig = rig();
    rig.registry
        .session(|session| session.pr = PrState::Unavailable("no PR".into()));
    assert_eq!(
        toggle(&rig, &json!({"path": "src/a.rs", "viewed": true})),
        200
    );
    assert!(rig.registry.snapshot().queued_viewed.is_empty());
}

#[test]
fn unsafe_paths_and_bad_bodies_are_refused_and_nothing_is_written() {
    let rig = rig();
    for body in [
        json!({"path": "../x", "viewed": true}),
        json!({"path": ".git/config", "viewed": true}),
        json!({"viewed": true}),
    ] {
        assert_eq!(toggle(&rig, &body), 400, "{body}");
    }
    assert!(!rig.viewed.exists());
}

#[test]
fn a_corrupt_viewed_json_is_read_only() {
    let rig = rig();
    std::fs::write(&rig.viewed, "{").unwrap();
    assert_eq!(
        toggle(&rig, &json!({"path": "src/a.rs", "viewed": true})),
        409
    );
    assert_eq!(std::fs::read_to_string(&rig.viewed).unwrap(), "{");
    assert_eq!(state(&rig)["status"], "invalid");
}

#[test]
fn the_revision_grows_on_external_writes() {
    let rig = rig();
    let first = state(&rig);
    assert_eq!(first["status"], "missing");
    assert_eq!(
        state(&rig)["revision"],
        first["revision"],
        "no change, same revision"
    );
    std::fs::write(&rig.viewed, "{\n  \"version\": 1,\n  \"files\": {\n    \"src/a.rs\": {\n      \"state\": \"DISMISSED\",\n      \"contentHash\": null,\n      \"updatedAt\": \"2026-12-07T00:00:00Z\",\n      \"source\": \"github\"\n    }\n  }\n}\n").unwrap();
    let next = state(&rig);
    assert!(next["revision"].as_u64() > first["revision"].as_u64());
    assert_eq!(next["files"]["src/a.rs"]["state"], "DISMISSED");
    assert_eq!(next["sessionId"], first["sessionId"]);
}

#[test]
fn a_toggle_after_relaunch_respects_the_last_definitive_no_pr_lookup() {
    let rig = rig();
    rig.registry.update(|registry| {
        registry.viewed_unlinked = true;
        registry.queued_viewed.insert("src/a.rs".into(), true);
    });
    assert_eq!(
        toggle(&rig, &json!({"path": "src/a.rs", "viewed": false})),
        200
    );
    assert!(rig.registry.snapshot().queued_viewed.is_empty());
}

#[test]
fn a_filtered_frame_receives_viewed_hashes_for_the_full_diff() {
    let upstream = tiny_http::Server::http("127.0.0.1:0").unwrap();
    let rig = rig_with_difit(upstream.server_addr().to_ip().unwrap().port());
    let worker = std::thread::spawn(move || {
        let request = upstream
            .recv_timeout(std::time::Duration::from_secs(2))
            .unwrap()
            .unwrap();
        let diff = json!({"baseCommitish": "main", "targetCommitish": ".", "repositoryId": "repo",
        "files": [{"path": "a.rs", "status": "modified", "chunks": [{
            "header": "@@ -1 +1 @@",
            "lines": [{"type": "hunk", "content": "ignored"},
                      {"type": "delete", "content": "before"},
                      {"type": "add", "content": "after"}]
        }]}]});
        request
            .respond(tiny_http::Response::from_string(diff.to_string()))
            .unwrap();
    });
    let diff: Value = agent()
        .get(&format!("{}/api/diff", rig.base))
        .header("X-Dif-Viewed-Frame", "1")
        .header("Referer", format!("{}/__wrap/difit?group=1", rig.base))
        .call()
        .unwrap()
        .into_body()
        .read_json()
        .unwrap();
    let hash = sha256_hash(b"a.rs\nmodified\n@@ -1 +1 @@\ndelete:before\nadd:after");
    assert_eq!(diff["files"], json!([]));
    assert_eq!(
        diff["difViewedProjection"],
        json!([["a.rs", hash.trim_start_matches("sha256:")]])
    );
    worker.join().unwrap();
}

//! Live end-to-end smoke against a real difit: proves the proxy injects our
//! script into difit's document and filters `/api/diff` by the group in the
//! `Referer`. `#[ignore]` because it spawns difit (node) and binds ports; run
//! it on demand with `cargo test --test web_shell_live -- --ignored`.

use std::process::{Child, Command};
use std::time::{Duration, Instant};

use dif::web::WebShell;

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

mod support;
use support::free_port;

/// Kills the difit child on drop so a panicking assertion can't leak a
/// `--keep-alive` server.
struct Difit(Child);
impl Drop for Difit {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

fn git(dir: &std::path::Path, args: &[&str]) {
    let ok = Command::new("git")
        .args(args)
        .current_dir(dir)
        .status()
        .unwrap()
        .success();
    assert!(ok, "git {args:?} failed");
}

#[test]
#[ignore = "spawns difit + binds ports; run with --ignored"]
fn injects_and_filters_against_real_difit() {
    let repo = tempfile::tempdir().unwrap();
    let root = repo.path();
    init_working_diff(root);

    let difit_port = free_port();
    let _difit = start_difit(root, difit_port);

    let state = tempfile::tempdir().unwrap();
    let mut shell = start_review_shell(root, difit_port, state.path());
    let base = shell.url();
    let base = base.trim_end_matches('/');

    assert_injected_document(base);

    assert_group_filter(base);

    assert_watch_streams(base);

    assert_proxied_comments(base);

    shell.shutdown();
}

fn init_working_diff(root: &std::path::Path) {
    git(root, &["init", "-q"]);
    git(root, &["config", "user.email", "t@t.co"]);
    git(root, &["config", "user.name", "t"]);
    std::fs::write(root.join("a.ts"), "export const a = 1;\n").unwrap();
    std::fs::write(root.join("b.ts"), "export const b = 2;\n").unwrap();
    git(root, &["add", "-A"]);
    git(root, &["commit", "-qm", "init"]);
    // Working-tree changes to review.
    std::fs::write(
        root.join("a.ts"),
        "export const a = 11;\nexport const added = true;\n",
    )
    .unwrap();
    std::fs::write(root.join("b.ts"), "export const b = 22;\n").unwrap();
}

fn start_difit(root: &std::path::Path, difit_port: u16) -> Difit {
    let child = Command::new("difit")
        .args([
            ".",
            "--port",
            &difit_port.to_string(),
            "--no-open",
            "--keep-alive",
            "--include-untracked",
        ])
        .current_dir(root)
        .spawn()
        .expect("difit must be on PATH for this test");
    let server = Difit(child);

    // Wait for difit to answer.
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        if ureq::get(&format!("http://localhost:{difit_port}/api/diff"))
            .call()
            .is_ok()
        {
            break;
        }
        assert!(Instant::now() < deadline, "difit never became ready");
        std::thread::sleep(Duration::from_millis(150));
    }
    server
}

fn start_review_shell(
    root: &std::path::Path,
    difit_port: u16,
    state: &std::path::Path,
) -> WebShell {
    // A guide.json putting only a.ts in group 1.
    let review = support::review_paths(state);
    std::fs::create_dir_all(&review.review_dir).unwrap();
    std::fs::write(
        review.guide_json(),
        r#"{"version": 1, "comparison": "develop", "generatedAt": "2026-12-07T00:00:00Z",
            "groups": [{"n": 1, "kind": "bug", "name": "g1", "orient": "", "files": [{"path": "a.ts", "tag": ""}]}]}"#,
    )
    .unwrap();

    let shell_port = free_port();
    let shell = WebShell::start(
        support::shell_config(difit_port, shell_port, review, root.to_path_buf()),
        support::channels(dif::github::registry::SharedRegistry::in_memory()),
    )
    .unwrap();
    std::thread::sleep(Duration::from_millis(50));

    shell
}

fn assert_injected_document(base: &str) {
    // 1) difit document is proxied AND our script is injected.
    let doc = ureq::get(&format!("{base}/__wrap/difit"))
        .call()
        .unwrap()
        .into_body()
        .read_to_string()
        .unwrap();
    assert!(
        doc.contains(r#"<script src="/__wrap/inject.js"></script>"#),
        "script injected"
    );
    assert!(
        doc.contains("id=\"root\"") || doc.to_lowercase().contains("<div id=root"),
        "difit markup present"
    );
}

fn assert_group_filter(base: &str) {
    // 2) Unfiltered /api/diff has both files.
    let full: serde_json::Value = ureq::get(&format!("{base}/api/diff"))
        .call()
        .unwrap()
        .into_body()
        .read_json()
        .unwrap();
    let full_paths: Vec<&str> = full["files"]
        .as_array()
        .unwrap()
        .iter()
        .map(|f| f["path"].as_str().unwrap())
        .collect();
    assert!(
        full_paths.contains(&"a.ts") && full_paths.contains(&"b.ts"),
        "full diff has both: {full_paths:?}"
    );

    // The group filter preserves the comparison identity used for viewed state.
    let filtered: serde_json::Value = ureq::get(&format!("{base}/api/diff"))
        .header("Referer", &format!("{base}/__wrap/difit?group=1"))
        .call()
        .unwrap()
        .into_body()
        .read_json()
        .unwrap();
    let filtered_paths: Vec<&str> = filtered["files"]
        .as_array()
        .unwrap()
        .iter()
        .map(|f| f["path"].as_str().unwrap())
        .collect();
    assert_eq!(
        filtered_paths,
        vec!["a.ts"],
        "group 1 filtered to a.ts only"
    );
    for key in ["baseCommitish", "targetCommitish", "commit"] {
        assert_eq!(
            filtered[key], full[key],
            "field {key} must survive filtering"
        );
    }
}

fn assert_watch_streams(base: &str) {
    // 4) SSE endpoint STREAMS (not buffered): headers must arrive promptly with
    //    the event-stream content type. difit's /api/watch never ends, so if the
    //    shell buffered it, this call would block until the client timeout.
    let sse: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(3)))
        .build()
        .into();
    let watch = sse
        .get(&format!("{base}/api/watch"))
        .call()
        .expect("SSE headers should stream through promptly (not buffer)");
    assert_eq!(
        mime(&watch),
        "text/event-stream",
        "watch is streamed as SSE"
    );
    drop(watch); // never read the infinite body
}

fn assert_proxied_comments(base: &str) {
    // 5) Comment round-trip through the shell: POST an import, then read it back
    //    from /api/comments-json; both proxied. This is the skill→difit→browser
    //    path the shell must carry.
    let import = r#"[{"type":"thread","id":"live-test-c1","filePath":"a.ts","position":{"side":"new","line":1},"body":"live-test-marker","author":"claude","createdAt":"2026-07-25T00:00:00Z","updatedAt":"2026-07-25T00:00:00Z"}]"#;
    ureq::post(&format!("{base}/api/comment-imports"))
        .header("Content-Type", "application/json")
        .send(import)
        .expect("comment-import POST proxied to difit");
    let comments = ureq::get(&format!("{base}/api/comments-json"))
        .call()
        .unwrap()
        .into_body()
        .read_to_string()
        .unwrap();
    assert!(
        comments.contains("live-test-marker") || comments.contains("live-test-c1"),
        "posted comment is visible through the shell: {comments}"
    );
}

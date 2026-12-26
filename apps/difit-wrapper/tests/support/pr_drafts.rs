use super::*;

const POST: &str = r#"{"threads":[{"id":"t1","messages":[{"id":"m1","body":"held"},{"id":"draft","body":"private text"},{"id":"other","body":"unrelated local"}]}],"baseVersion":1}"#;

fn submit_draft(shell: &WebShell, body: &str) -> ureq::http::Response<ureq::Body> {
    submit_drafts(shell, "draft", body)
}

fn submit_drafts(shell: &WebShell, ids: &str, body: &str) -> ureq::http::Response<ureq::Body> {
    ureq::post(&format!("{}api/comments", shell.url()))
        .config()
        .http_status_as_error(false)
        .build()
        .header("X-Dif-Destination", "github")
        .header("X-Dif-Pr-Messages", ids)
        .send(body)
        .unwrap()
}

#[test]
fn a_pr_draft_is_on_disk_when_the_save_response_reaches_the_browser() {
    let port = free_port();
    let saved = fake_difit(port);
    let dir = tempfile::tempdir().unwrap();
    let record = dir.path().join("github.json");
    let channels = support::channels(SharedRegistry::load(record.clone()));
    let shell = start_develop_shell(port, free_port(), channels);
    assert_eq!(submit_draft(&shell, POST).status(), 200);
    assert_eq!(saved.recv_timeout(Duration::from_secs(1)).unwrap(), POST);
    let recovered = SharedRegistry::load(record).snapshot();
    assert_eq!(recovered.content.local_replies.len(), 1);
    let reply = &recovered.content.local_replies[0];
    assert_eq!(reply.local_thread_id, "t1");
    assert_eq!(reply.message["id"], "draft");
    assert_eq!(reply.message["body"], "private text");
}

#[test]
fn a_pr_draft_is_rejected_when_the_private_record_stops_accepting_writes() {
    let port = free_port();
    let saved = fake_difit(port);
    let dir = tempfile::tempdir().unwrap();
    let record = dir.path().join("github.json");
    let registry = SharedRegistry::load(record.clone());
    let shell = start_develop_shell(port, free_port(), support::channels(registry.clone()));
    std::fs::create_dir(record).unwrap();
    assert_eq!(submit_draft(&shell, POST).status(), 503);
    assert!(saved.try_recv().is_err());
    assert!(registry.github_ids().is_empty());
}

#[test]
fn a_new_pr_thread_journals_only_its_selected_private_messages() {
    let port = free_port();
    let _saved = fake_difit(port);
    let dir = tempfile::tempdir().unwrap();
    let record = dir.path().join("github.json");
    let channels = support::channels(SharedRegistry::load(record.clone()));
    let shell = start_develop_shell(port, free_port(), channels);
    let posted = r#"{"threads":[{"id":"pr-thread","filePath":"a.rs","position":{"side":"new","line":1},"messages":[{"id":"draft","body":"private root"},{"id":"other","body":"unrelated local"}]}],"baseVersion":1}"#;
    assert_eq!(submit_draft(&shell, posted).status(), 200);
    let actual = SharedRegistry::load(record).snapshot();
    assert_eq!(actual.content.threads[0]["id"], "pr-thread");
    let messages = actual.content.threads[0]["messages"].as_array().unwrap();
    assert_eq!(messages[0]["body"], "private root");
    assert_eq!(messages.len(), 1);
}

#[test]
fn a_tagged_message_without_a_thread_id_is_rejected_before_saving() {
    let port = free_port();
    let saved = fake_difit(port);
    let dir = tempfile::tempdir().unwrap();
    let registry = SharedRegistry::load(dir.path().join("github.json"));
    let shell = start_develop_shell(port, free_port(), support::channels(registry.clone()));
    let malformed = r#"{"threads":[{"filePath":"a.rs","position":{"side":"new","line":1},"messages":[{"id":"draft","body":"private text"}]}]}"#;
    assert_eq!(submit_draft(&shell, malformed).status(), 400);
    assert!(saved.try_recv().is_err());
    assert!(registry.github_ids().is_empty());
}

#[test]
fn a_tagged_retry_cannot_replace_a_durable_draft_missing_from_preflight() {
    let port = free_port();
    let saved = fake_difit(port);
    let dir = tempfile::tempdir().unwrap();
    let record = dir.path().join("github.json");
    let channels = support::channels(SharedRegistry::load(record.clone()));
    let shell = start_develop_shell(port, free_port(), channels);
    let newest = POST.replace("private text", "new private text");
    assert_eq!(submit_draft(&shell, &newest).status(), 200);
    assert_eq!(saved.recv_timeout(Duration::from_secs(1)).unwrap(), newest);
    assert_eq!(submit_draft(&shell, &newest).status(), 200);
    assert_eq!(saved.recv_timeout(Duration::from_secs(1)).unwrap(), newest);
    let returned = submit_draft(&shell, POST).status();
    let private = SharedRegistry::load(record).snapshot();
    assert_eq!(
        private.content.local_replies[0].message["body"],
        "new private text"
    );
    assert_eq!(returned, 409);
    assert!(saved.try_recv().is_err());
}

#[test]
fn a_coalesced_retry_cannot_overwrite_a_private_message_that_difit_still_holds() {
    let port = free_port();
    let saved = fake_difit(port);
    let dir = tempfile::tempdir().unwrap();
    let record = dir.path().join("github.json");
    let registry = SharedRegistry::load(record);
    registry.mark_pending(&["m1".into()]);
    registry.set_content(dif::github::content::content_from_snapshot(
        &[serde_json::json!({"id":"t1","messages":[{"id":"m1","body":"held"}]})],
        |_| true,
    ));
    let shell = start_develop_shell(port, free_port(), support::channels(registry.clone()));
    let stale = POST.replace(r#""body":"held""#, r#""body":"obsolete""#);
    assert_eq!(submit_drafts(&shell, "m1,draft", &stale).status(), 409);
    assert!(saved.try_recv().is_err());
    assert!(!registry.is_pr_comment("draft"));
    assert_eq!(submit_drafts(&shell, "m1,draft", POST).status(), 200);
    assert_eq!(saved.recv_timeout(Duration::from_secs(1)).unwrap(), POST);
    assert!(registry.is_pr_comment("draft"));
}

#[test]
fn an_orphaned_draft_cache_cannot_make_a_replayed_tagged_message_local() {
    let port = free_port();
    let saved = fake_difit(port);
    let dir = tempfile::tempdir().unwrap();
    let record = dir.path().join("github.json");
    let registry = SharedRegistry::load(record.clone());
    let shell = start_develop_shell(port, free_port(), support::channels(registry.clone()));
    assert_eq!(submit_draft(&shell, POST).status(), 200);
    assert_eq!(saved.recv_timeout(Duration::from_secs(1)).unwrap(), POST);
    registry.update(|state| {
        state.comments.remove("draft");
    });
    drop(shell);
    let restored = SharedRegistry::load(record);
    assert!(!restored.is_pr_comment("draft"));
    assert_eq!(restored.snapshot().content.local_replies.len(), 1);
    let shell = start_develop_shell(port, free_port(), support::channels(restored));
    assert_eq!(submit_draft(&shell, POST).status(), 409);
    assert!(saved.try_recv().is_err());
}

#[test]
fn a_registered_message_without_a_trusted_body_is_not_a_new_draft() {
    let port = free_port();
    let saved = fake_difit(port);
    let dir = tempfile::tempdir().unwrap();
    let record = dir.path().join("github.json");
    let registry = SharedRegistry::load(record.clone());
    registry.mark_pending(&["draft".into()]);
    registry.update(|status| {
        let entry = status.comments.get_mut("draft").unwrap();
        entry.status = dif::github::registry::SyncStatus::Published;
        entry.body = Some("already published and newer".into());
    });
    let shell = start_develop_shell(port, free_port(), support::channels(registry));
    assert_eq!(submit_draft(&shell, POST).status(), 409);
    assert!(saved.try_recv().is_err());
    assert!(
        SharedRegistry::load(record)
            .snapshot()
            .content
            .local_replies
            .is_empty()
    );
}

#[test]
fn a_mixed_retry_is_rejected_if_a_held_message_has_no_classifiable_parent() {
    let port = free_port();
    let saved = fake_difit_with_comments(
        port,
        r#"{"version":1,"threads":[{"messages":[{"id":"m1","body":"held"}]}]}"#,
    );
    let dir = tempfile::tempdir().unwrap();
    let registry = SharedRegistry::load(dir.path().join("github.json"));
    registry.mark_pending(&["m1".into()]);
    let shell = start_develop_shell(port, free_port(), support::channels(registry.clone()));
    assert_eq!(submit_drafts(&shell, "m1,draft", POST).status(), 502);
    assert!(!registry.is_pr_comment("draft"));
    assert!(saved.try_recv().is_err());
}

#[test]
fn a_restored_queued_removal_cannot_be_replayed_with_a_new_draft() {
    assert_queued_removal_rejects_retry(
        r#"{"version":1,"threads":[{"id":"t1","messages":[{"id":"m1","body":"held"}]}]}"#,
    );
}

#[test]
fn a_queued_removal_rejects_an_exact_held_message_with_a_new_draft() {
    assert_queued_removal_rejects_retry(
        r#"{"version":1,"threads":[{"id":"t1","messages":[{"id":"m1","body":"held"},{"id":"draft","body":"private text"}]}]}"#,
    );
}

fn assert_queued_removal_rejects_retry(preflight: &'static str) {
    let port = free_port();
    let saved = fake_difit_with_comments(port, preflight);
    let dir = tempfile::tempdir().unwrap();
    let record = dir.path().join("github.json");
    let registry = SharedRegistry::load(record.clone());
    registry.mark_pending(&["draft".into()]);
    registry.update(|state| {
        let entry = state.comments.get_mut("draft").unwrap();
        entry.status = dif::github::registry::SyncStatus::Draft;
        entry.removal = Some(dif::github::registry::Removal::Delete);
    });
    let restored = SharedRegistry::load(record);
    let shell = start_develop_shell(port, free_port(), support::channels(restored.clone()));
    assert_eq!(submit_drafts(&shell, "draft,other", POST).status(), 409);
    assert!(saved.try_recv().is_err());
    assert!(!restored.is_pr_comment("other"));
    assert!(restored.snapshot().content.local_replies.is_empty());
}

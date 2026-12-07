//! Tests for uncertain GitHub-origin difit saves.

use super::*;

#[test]
fn a_status_only_pull_preserves_a_refused_browser_edit() {
    let github = FakeGithub {
        fail_update: true,
        ..FakeGithub::default()
    };
    let mut thread = remote_thread();
    thread.comments[0].viewer_did_author = true;
    thread.comments[0].pending = true;
    github.remote.lock().unwrap().threads.push(thread);
    let mut harness = rig(github, "develop");
    harness.sync.tick(&snapshot_from_json(EMPTY));
    harness.editor.0.lock().unwrap().clear();

    request_merged_body(
        &mut harness,
        "remote one",
        "t1",
        &pulled_comment("from a bot"),
    );
    let mut remote = harness.github.remote.lock().unwrap();
    let comment = &mut remote.threads[0].comments[0];
    comment.pending = false;
    comment.body = "remote two".into();
    drop(remote);
    harness.sync.ports.editor = Box::new(harness.editor.clone());
    let local = pulled_comment_at("from a bot", "t2");
    harness.sync.tick(&local);
    assert_eq!(status(&harness, "gh:C9"), SyncStatus::Published);

    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&local);
    let updates = harness
        .github
        .calls()
        .into_iter()
        .filter(|call| call == "update C9 from a bot")
        .count();
    assert_eq!(updates, 2);
    assert!(harness.editor.0.lock().unwrap().is_empty());
}

struct LostRemoval(Vec<serde_json::Value>);

impl crate::difit::editor::DifitEditor for LostRemoval {
    fn apply(
        &self,
        edits: &[DifitEdit],
        _observed: &Snapshot,
        register: crate::difit::editor::PreparePull<'_>,
    ) -> anyhow::Result<Option<crate::bridge::difit_shape::DifitSnapshot>> {
        assert!(matches!(edits, [DifitEdit::Remove { message_id }] if message_id == "gh:C9"));
        register(&self.0)?;
        anyhow::bail!("difit lost its removal acknowledgment")
    }
}

#[test]
fn a_lost_remote_resolve_acknowledgment_does_not_delete_private_drafts() {
    let github = FakeGithub::default();
    let mut thread = remote_thread();
    let mut draft = thread.comments[0].clone();
    "C10".clone_into(&mut draft.node_id);
    draft.pending = true;
    thread.comments.push(draft);
    github.remote.lock().unwrap().threads.push(thread);
    let mut harness = rig(github, "develop");
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);

    let mut held = pulled_comment("from a bot");
    let mut reply = held.threads[0].messages[0].clone();
    reply.id = Some("gh:C10".into());
    held.threads[0].messages.push(reply);
    harness.github.remote.lock().unwrap().threads[0].resolved = true;
    harness.sync.ports.editor = Box::new(LostRemoval(Vec::new()));
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&held);

    harness.sync.ports.editor = Box::new(harness.editor.clone());
    harness.sync.tick(&empty);
    assert!(!harness.github.calls().contains(&"delete C10".to_owned()));
    assert!(!harness.github.calls().contains(&"resolve T9".to_owned()));
}

#[test]
fn retrying_a_lost_remote_resolve_forgets_vanished_failed_replies() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().threads.push(remote_thread());
    let mut harness = rig(github, "develop");
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);
    harness.registry.update(|registry| {
        let mut failed = crate::github::registry::SyncedComment::pending();
        failed.status = SyncStatus::Failed;
        failed.body = Some("from a bot".into());
        registry.comments.insert("failed-reply".into(), failed);
    });
    let mut held = pulled_comment("from a bot");
    let mut reply = held.threads[0].messages[0].clone();
    reply.id = Some("failed-reply".into());
    held.threads[0].messages.push(reply);

    harness.github.remote.lock().unwrap().threads[0].resolved = true;
    harness.sync.ports.editor = Box::new(LostRemoval(Vec::new()));
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&held);

    harness.sync.ports.editor = Box::new(harness.editor.clone());
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&empty);
    assert_eq!(harness.registry.snapshot().failed_count(), 0);
    assert!(harness.registry.github_ids().contains("failed-reply"));
    assert!(
        !harness
            .github
            .calls()
            .iter()
            .any(|call| call.starts_with("delete"))
    );
}

#[test]
fn a_remote_reopen_restores_the_thread_and_its_failed_local_reply() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().threads.push(remote_thread());
    let mut harness = rig(github, "develop");
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);
    cache_mixed_pr_thread(&harness);
    harness.editor.0.lock().unwrap().clear();

    let mut raw = cached_thread_snapshot(&harness);
    harness.github.remote.lock().unwrap().threads[0].resolved = true;
    harness.sync.ports.editor = Box::new(LostRemoval(Vec::new()));
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&raw);

    harness.github.remote.lock().unwrap().threads[0].resolved = false;
    harness.sync.ports.editor = Box::new(harness.editor.clone());
    harness
        .registry
        .session(|session| session.pull_requested = true);
    raw.threads.clear();
    raw.version += 1;
    harness.sync.tick(&raw);
    assert!(
        matches!(&harness.editor.0.lock().unwrap()[..], [DifitEdit::AddThread(thread)]
        if thread["messages"][1]["id"] == "failed-reply")
    );
    assert_eq!(harness.registry.snapshot().failed_count(), 1);
    assert!(
        !harness
            .github
            .calls()
            .iter()
            .any(|call| call.starts_with("delete"))
    );
}

fn cache_mixed_pr_thread(harness: &Rig) {
    harness.registry.update(|registry| {
        let mut failed = crate::github::registry::SyncedComment::pending();
        failed.status = SyncStatus::Failed;
        failed.body = Some("private draft".into());
        registry.comments.insert("failed-reply".into(), failed);
        registry.content.threads = vec![serde_json::json!({
            "id": "gh:C9", "filePath": "a.rs", "position": {"side": "new", "line": 2},
            "messages": [
                {"id": "gh:C9", "body": "from a bot", "updatedAt": "t0"},
                {"id": "failed-reply", "body": "private draft", "updatedAt": "t0"},
            ]
        })];
    });
}

fn cached_thread_snapshot(harness: &Rig) -> Snapshot {
    let raw = serde_json::json!({
        "version": 2,
        "threads": harness.registry.snapshot().content.threads,
    });
    snapshot_from_json(&raw.to_string())
}

#[test]
fn a_failed_removal_journal_prevents_the_difit_save() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().threads.push(remote_thread());
    let mut harness = rig(github, "develop");
    harness.sync.tick(&snapshot_from_json(EMPTY));
    harness.editor.0.lock().unwrap().clear();

    let path = harness.registry.path();
    std::fs::remove_file(path).unwrap();
    std::fs::create_dir(path).unwrap();
    harness.github.remote.lock().unwrap().threads[0].resolved = true;
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&pulled_comment("from a bot"));
    assert!(harness.editor.0.lock().unwrap().is_empty());
    assert_eq!(status(&harness, "gh:C9"), SyncStatus::Published);
}

struct StaleBeforeSave;

impl crate::difit::editor::DifitEditor for StaleBeforeSave {
    fn apply(
        &self,
        _edits: &[DifitEdit],
        _observed: &Snapshot,
        _register: crate::difit::editor::PreparePull<'_>,
    ) -> anyhow::Result<Option<crate::bridge::difit_shape::DifitSnapshot>> {
        Err(crate::difit::editor::CommentSnapshotChanged.into())
    }
}

#[test]
fn a_pull_that_rejects_a_stale_snapshot_invalidates_the_poll() {
    let mut harness = rig(FakeGithub::default(), "develop");
    let previous = harness.registry.pull_write_revision();
    harness.sync.ports.editor = Box::new(StaleBeforeSave);
    harness.sync.tick(&snapshot_from_json(EMPTY));
    assert!(harness.registry.pull_write_revision() > previous);
}

#[test]
fn removal_journal_keeps_the_fresh_private_reply_before_the_save() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().threads.push(remote_thread());
    let mut harness = rig(github, "develop");
    harness.sync.tick(&snapshot_from_json(EMPTY));
    cache_mixed_pr_thread(&harness);
    let mut fresh = harness.registry.snapshot().content.threads;
    fresh[0]["messages"][1]["body"] = serde_json::json!("latest private reply");
    fresh[0]["messages"][1]["updatedAt"] = serde_json::json!("2026-12-07T12:00:00Z");
    let raw = serde_json::json!({"version": 2, "threads": fresh});
    let observed = snapshot_from_json(&raw.to_string());
    harness.registry.update(|registry| {
        registry.comments.get_mut("failed-reply").unwrap().body =
            Some("latest private reply".into());
    });
    harness.github.remote.lock().unwrap().threads[0].resolved = true;
    harness.sync.ports.editor = Box::new(LostRemoval(fresh));
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&observed);

    let reopened = SharedRegistry::load(harness.registry.path().to_owned());
    assert!(reopened.pending_pull_removals().contains("failed-reply"));
    assert_eq!(
        reopened.snapshot().content.threads[0]["messages"][1]["body"],
        "latest private reply"
    );
}

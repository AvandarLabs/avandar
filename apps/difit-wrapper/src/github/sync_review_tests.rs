//! GitHub synchronization regressions for stale comments and viewed state.

use super::*;

#[test]
fn forgotten_draft_ids_remain_private_when_a_stale_snapshot_restores_them() {
    let mut harness = rig(FakeGithub::default(), "develop");
    harness.registry.mark_pending(&["m1".to_owned()]);
    let stale = one_comment_snapshot("a private draft");
    harness.sync.tick(&stale);
    assert_eq!(status(&harness, "m1"), SyncStatus::Draft);

    harness.sync.tick(&snapshot_from_json(EMPTY));
    assert!(harness.github.calls().contains(&"delete C1".to_owned()));
    assert!(harness.registry.snapshot().comments.is_empty());
    assert!(harness.registry.github_ids().contains("m1"));

    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&stale);
    assert!(
        harness
            .editor
            .0
            .lock()
            .unwrap()
            .contains(&DifitEdit::Remove {
                message_id: "m1".to_owned(),
            })
    );
}

#[test]
fn dismissed_remote_files_are_unmarked_when_local_state_is_unviewed() {
    let mut harness = rig(FakeGithub::default(), "develop");
    harness.github.remote.lock().unwrap().files = vec![("a.rs".into(), ViewedState::Dismissed)];
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);
    harness.registry.update(|registry| {
        registry.queued_viewed.insert("a.rs".to_owned(), false);
    });
    harness.sync.tick(&empty);
    assert!(
        harness
            .github
            .calls()
            .contains(&"viewed a.rs false".to_owned())
    );
    assert!(harness.registry.snapshot().queued_viewed.is_empty());
}

#[test]
fn removing_an_unplaceable_projection_does_not_delete_its_pr_draft() {
    let mut harness = rig(FakeGithub::default(), "develop");
    harness.registry.mark_pending(&["m1".to_owned()]);
    harness.sync.tick(&one_comment_snapshot("private draft"));
    assert_eq!(status(&harness, "m1"), SyncStatus::Draft);

    harness.sync.exclude_unplaced(&["t1".to_owned()].into());
    harness.sync.tick(&snapshot_from_json(EMPTY));
    assert_eq!(status(&harness, "m1"), SyncStatus::Draft);
    assert!(!harness.github.calls().contains(&"delete C1".to_owned()));
}

struct FailedPull(SharedRegistry);

impl crate::difit::editor::DifitEditor for FailedPull {
    fn apply(
        &self,
        _edits: &[DifitEdit],
        _observed: &Snapshot,
        register: crate::difit::editor::PreparePull<'_>,
    ) -> anyhow::Result<Option<crate::bridge::difit_shape::DifitSnapshot>> {
        register(&[])?;
        assert!(self.0.github_ids().contains("gh:C9"));
        anyhow::bail!("difit closed the connection without acknowledging the pull")
    }
}

#[test]
fn a_failed_pull_keeps_ids_private_and_retries_missing_comments() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().threads.push(remote_thread());
    let mut harness = rig(github, "develop");
    harness.sync.ports.editor = Box::new(FailedPull(harness.registry.clone()));
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);

    let reopened = SharedRegistry::load(harness.registry.path().to_owned());
    assert!(reopened.is_pr_comment("gh:C9"));
    reopened.mark_pending(&["gh:C9".to_owned()]);
    assert!(reopened.snapshot().comments.is_empty());

    harness.sync.ports.editor = Box::new(harness.editor.clone());
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&empty);
    assert!(
        matches!(&harness.editor.0.lock().unwrap()[..], [DifitEdit::AddThread(thread)] if thread["id"] == "gh:C9")
    );
    assert_eq!(
        harness.registry.snapshot().message_for_node("C9"),
        Some("gh:C9")
    );
}

fn pulled_comment(body: &str) -> Snapshot {
    pulled_comment_at(body, "t0")
}

fn pulled_comment_at(body: &str, updated_at: &str) -> Snapshot {
    let raw = serde_json::json!({"version": 2, "threads": [{
        "id": "gh:C9", "filePath": "a.rs", "position": {"side": "new", "line": 2},
        "messages": [{"id": "gh:C9", "body": body, "author": "User", "updatedAt": updated_at}]
    }]});
    snapshot_from_json(&raw.to_string())
}

#[test]
fn a_failed_import_that_reached_difit_is_removed_if_github_resolves_it() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().threads.push(remote_thread());
    let mut harness = rig(github, "develop");
    harness.sync.ports.editor = Box::new(FailedPull(harness.registry.clone()));
    harness.sync.tick(&snapshot_from_json(EMPTY));

    harness.github.remote.lock().unwrap().threads[0].resolved = true;
    harness.sync.ports.editor = Box::new(harness.editor.clone());
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&pulled_comment("from a bot"));
    assert_eq!(
        *harness.editor.0.lock().unwrap(),
        vec![DifitEdit::Remove {
            message_id: "gh:C9".into()
        }]
    );
    assert!(!harness.registry.is_pr_comment("gh:C9"));
    assert!(harness.registry.github_ids().contains("gh:C9"));
}

struct MergedPull(&'static str);

impl crate::difit::editor::DifitEditor for MergedPull {
    fn apply(
        &self,
        edits: &[DifitEdit],
        _observed: &Snapshot,
        register: crate::difit::editor::PreparePull<'_>,
    ) -> anyhow::Result<Option<crate::bridge::difit_shape::DifitSnapshot>> {
        assert!(matches!(edits, [DifitEdit::SetBody { body, .. }] if body == self.0));
        register(&[])?;
        Err(crate::difit::editor::CommentSnapshotChanged.into())
    }
}

#[test]
fn a_merged_remote_body_cannot_overwrite_a_newer_github_edit_on_retry() {
    let github = FakeGithub::default();
    let mut thread = remote_thread();
    thread.comments[0].viewer_did_author = true;
    github.remote.lock().unwrap().threads.push(thread);
    let mut harness = rig(github, "develop");
    harness.sync.tick(&snapshot_from_json(EMPTY));
    harness.editor.0.lock().unwrap().clear();

    harness.github.remote.lock().unwrap().threads[0].comments[0].body = "remote one".into();
    harness.sync.ports.editor = Box::new(MergedPull("remote one"));
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&pulled_comment("from a bot"));

    harness.github.remote.lock().unwrap().threads[0].comments[0].body = "remote two".into();
    harness.sync.ports.editor = Box::new(harness.editor.clone());
    harness.sync.tick(&pulled_comment("remote one"));
    assert!(
        !harness
            .github
            .calls()
            .iter()
            .any(|call| call.starts_with("update"))
    );
    assert!(matches!(
        &harness.editor.0.lock().unwrap()[..],
        [DifitEdit::SetBody { body, .. }] if body == "remote two"
    ));
}

#[test]
fn the_retry_updates_a_reserved_import_to_the_latest_remote_body() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().threads.push(remote_thread());
    let mut harness = rig(github, "develop");
    harness.sync.ports.editor = Box::new(FailedPull(harness.registry.clone()));
    harness.sync.tick(&snapshot_from_json(EMPTY));

    harness.github.remote.lock().unwrap().threads[0].comments[0].body = "new body".into();
    harness.sync.ports.editor = Box::new(harness.editor.clone());
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&pulled_comment("from a bot"));
    assert!(matches!(
        &harness.editor.0.lock().unwrap()[..],
        [DifitEdit::SetBody { body, .. }] if body == "new body"
    ));
}

#[test]
fn a_new_browser_edit_can_reuse_the_body_of_an_uncertain_pull() {
    let github = FakeGithub::default();
    let mut thread = remote_thread();
    thread.comments[0].viewer_did_author = true;
    github.remote.lock().unwrap().threads.push(thread);
    let mut harness = rig(github, "develop");
    harness.sync.tick(&snapshot_from_json(EMPTY));

    request_merged_body(
        &mut harness,
        "remote one",
        "t1",
        &pulled_comment("from a bot"),
    );
    request_merged_body(
        &mut harness,
        "remote two",
        "t2",
        &pulled_comment_at("remote one", "t1"),
    );
    harness.sync.ports.editor = Box::new(harness.editor.clone());
    harness.sync.tick(&pulled_comment_at("remote one", "t3"));
    assert!(
        harness
            .github
            .calls()
            .contains(&"update C9 remote one".to_owned())
    );
}

fn request_merged_body(
    harness: &mut Rig,
    body: &'static str,
    updated_at: &str,
    observed: &Snapshot,
) {
    let mut remote = harness.github.remote.lock().unwrap();
    let comment = &mut remote.threads[0].comments[0];
    body.clone_into(&mut comment.body);
    updated_at.clone_into(&mut comment.updated_at);
    drop(remote);
    harness.sync.ports.editor = Box::new(MergedPull(body));
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(observed);
}

#[test]
fn an_observed_reserved_import_can_be_resolved_while_github_is_offline() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().threads.push(remote_thread());
    let mut harness = rig(github, "develop");
    harness.sync.ports.editor = Box::new(FailedPull(harness.registry.clone()));
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);

    harness.github.set_offline(true);
    harness.sync.tick(&pulled_comment("from a bot"));
    harness.sync.tick(&empty);
    assert_eq!(harness.registry.snapshot().queued_removal_count(), 1);
    harness.github.set_offline(false);
    harness
        .registry
        .session(|session| session.report_connection(true));
    harness.sync.ports.editor = Box::new(harness.editor.clone());
    harness.sync.tick(&empty);

    assert!(harness.github.calls().contains(&"resolve T9".to_owned()));
    assert!(harness.editor.0.lock().unwrap().is_empty());
    assert!(harness.registry.github_ids().contains("gh:C9"));
}

#[test]
fn a_browser_can_restore_the_last_agreed_body_after_an_uncertain_pull() {
    let github = FakeGithub::default();
    let mut thread = remote_thread();
    thread.comments[0].viewer_did_author = true;
    github.remote.lock().unwrap().threads.push(thread);
    let mut harness = rig(github, "develop");
    harness.sync.tick(&snapshot_from_json(EMPTY));

    request_merged_body(
        &mut harness,
        "remote one",
        "t1",
        &pulled_comment("from a bot"),
    );
    harness.github.remote.lock().unwrap().threads[0].comments[0].body = "remote two".into();
    harness.sync.ports.editor = Box::new(harness.editor.clone());
    harness.sync.tick(&pulled_comment_at("from a bot", "t2"));

    assert!(
        harness
            .github
            .calls()
            .contains(&"update C9 from a bot".to_owned())
    );
    assert!(matches!(
        &harness.editor.0.lock().unwrap()[..],
        [DifitEdit::AddThread(_)]
    ));
}

#[path = "sync_pull_recovery_tests.rs"]
mod recovery;

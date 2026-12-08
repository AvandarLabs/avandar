use super::*;
use crate::comparison::ComparisonKey;
use crate::difit::editor::{DifitEdit, DifitEditor, PreparePull, apply_edits};
use crate::github::anchor::Side;
use crate::github::checkout::Relation;
use crate::github::fakes::{FakeCheckout, FakeGithub, synced_comment_on_github};
use crate::github::graphql::{RemoteComment, RemoteThread};
use crate::github::registry::{SyncStatus, SyncedComment};
use crate::github::sync::SyncPorts;
use std::sync::atomic::AtomicBool;

struct LostRemovalEditor {
    before: Vec<Value>,
    fail_reopen_once: AtomicBool,
}

impl DifitEditor for LostRemovalEditor {
    fn apply(
        &self,
        edits: &[DifitEdit],
        observed: &Snapshot,
        prepare: PreparePull<'_>,
    ) -> anyhow::Result<Option<DifitSnapshot>> {
        if edits
            .iter()
            .any(|edit| matches!(edit, DifitEdit::Remove { .. }))
        {
            prepare(&self.before)?;
            anyhow::bail!("difit committed the removal but lost the response");
        }
        if edits.is_empty() {
            prepare(&[])?;
            return Ok(None);
        }
        let mut threads = if observed.threads.is_empty() {
            Vec::new()
        } else {
            self.before.clone()
        };
        prepare(&threads)?;
        if self.fail_reopen_once.swap(false, Ordering::SeqCst) {
            anyhow::bail!("the first reopen save did not apply");
        }
        apply_edits(&mut threads, edits);
        Ok(Some(DifitSnapshot {
            version: observed.version + 1,
            selection_revision: observed.selection_revision,
            threads,
        }))
    }
}

#[test]
fn a_lost_pull_response_then_reopen_keeps_the_newer_private_reply() {
    check_reopened_reply(false, false);
}

#[test]
fn reopening_with_the_stale_reply_still_present_recovers_the_newer_reply() {
    check_reopened_reply(true, false);
}

#[test]
fn reopening_preserves_an_unsent_reply_over_a_later_remote_edit() {
    check_reopened_reply(true, true);
}

fn check_reopened_reply(reopen_with_stale_reply: bool, competing_remote_edit: bool) {
    let dir = tempfile::tempdir().unwrap();
    let registry = SharedRegistry::load(dir.path().join("github.json"));
    let before = pr_thread("older", "2026-12-07T11:00:00Z");
    seed_private_recovery(&registry, competing_remote_edit);
    let github = resolved_github(competing_remote_edit);
    let mut parts = parts(&Arc::new(AtomicUsize::new(0)), registry.clone());
    let poll = json!({"version": 2, "threads": [before]});
    parts.github = Some(Box::new(sync(
        &registry,
        github.clone(),
        vec![before],
        false,
    )));
    let seeded = json!({"version": 1, "threads": [pr_thread("newer", "2026-12-07T12:00:00Z")]});
    assert!(tick(&mut parts, &seeded, 0).is_some());
    assert!(tick(&mut parts, &poll, 0).is_none());
    assert_eq!(
        registry.snapshot().content.threads[0]["messages"][1]["body"],
        "newer"
    );

    assert!(tick(&mut parts, &poll, 0).is_some());
    assert_eq!(
        registry.snapshot().content.threads[0]["messages"][1]["body"],
        "newer"
    );
    reopen_on_github(&github, competing_remote_edit);
    registry.session(|session| session.pull_requested = true);
    let current = if reopen_with_stale_reply {
        poll
    } else {
        json!({"version": 3, "threads": []})
    };
    let reopened = tick(&mut parts, &current, 0).unwrap();
    assert_eq!(reopened.threads[0].messages[1].body, "newer");
    let persisted = SharedRegistry::load(registry.path().to_owned()).snapshot();
    assert_eq!(persisted.content.threads[0]["messages"][1]["body"], "newer");
    assert_eq!(
        persisted.content.threads[0]["messages"][1]["updatedAt"],
        "2026-12-07T12:00:00Z"
    );
}

fn pr_thread(body: &str, updated_at: &str) -> Value {
    json!({"id": "gh:C9", "filePath": "a.rs", "position": {"side": "new", "line": 2},
           "messages": [{"id": "gh:C9", "body": "root"},
                        {"id": "private", "body": body, "updatedAt": updated_at}]})
}

fn seed_private_recovery(registry: &SharedRegistry, is_synced_reply: bool) {
    registry.update(|stored| {
        stored.comments.insert(
            "gh:C9".into(),
            synced_comment_on_github(SyncStatus::Published, "C9", true, "root"),
        );
        let reply = if is_synced_reply {
            synced_comment_on_github(SyncStatus::Published, "C10", false, "older")
        } else {
            SyncedComment {
                status: SyncStatus::Failed,
                body: Some("older".into()),
                ..SyncedComment::pending()
            }
        };
        stored.comments.insert("private".into(), reply);
        stored
            .content
            .threads
            .push(pr_thread("newer", "2026-12-07T12:00:00Z"));
    });
}

fn resolved_github(is_synced_reply: bool) -> FakeGithub {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().threads.push(RemoteThread {
        node_id: "T1".into(),
        resolved: true,
        path: "a.rs".into(),
        side: Side::Right,
        line: 2,
        start_line: None,
        comments: vec![RemoteComment {
            node_id: "C9".into(),
            body: "root".into(),
            url: String::new(),
            author: "reviewer".into(),
            viewer_did_author: true,
            pending: false,
            created_at: String::new(),
            updated_at: String::new(),
        }],
        complete: true,
    });
    if is_synced_reply {
        let mut remote = github.remote.lock().unwrap();
        let mut reply = remote.threads[0].comments[0].clone();
        "C10".clone_into(&mut reply.node_id);
        "older".clone_into(&mut reply.body);
        "2026-12-07T11:00:00Z".clone_into(&mut reply.updated_at);
        remote.threads[0].comments.push(reply);
    }
    github
}

fn reopen_on_github(github: &FakeGithub, competing_remote_edit: bool) {
    let mut remote = github.remote.lock().unwrap();
    remote.threads[0].resolved = false;
    if competing_remote_edit {
        let reply = &mut remote.threads[0].comments[1];
        "remote edit".clone_into(&mut reply.body);
        "2026-12-07T13:00:00Z".clone_into(&mut reply.updated_at);
    }
    drop(remote);
}

fn sync(
    registry: &SharedRegistry,
    github: FakeGithub,
    before: Vec<Value>,
    fail_reopen_once: bool,
) -> GithubSync {
    GithubSync::new(
        registry.clone(),
        ComparisonKey::parse("develop"),
        SyncPorts {
            api: Box::new(github),
            checkout: Box::new(FakeCheckout {
                head: Arc::new(Mutex::new("head".into())),
                relation: Relation::Same,
                clean: true,
                conflicts: Arc::default(),
                stash_log: Arc::default(),
            }),
            editor: Box::new(LostRemovalEditor {
                before,
                fail_reopen_once: AtomicBool::new(fail_reopen_once),
            }),
        },
    )
}

#[test]
fn retrying_a_failed_reopen_does_not_push_the_older_agreed_reply() {
    check_retry_after_failed_reopen(false);
}

#[test]
fn a_stale_replay_after_a_failed_absent_reopen_cannot_push_the_agreed_reply() {
    check_retry_after_failed_reopen(true);
}

fn check_retry_after_failed_reopen(first_reopen_absent: bool) {
    let dir = tempfile::tempdir().unwrap();
    let registry = SharedRegistry::load(dir.path().join("github.json"));
    seed_private_recovery(&registry, true);
    let seeded = pr_thread("older", "2026-12-07T12:00:00Z");
    registry.update(|stored| stored.content.threads = vec![seeded.clone()]);
    let before = pr_thread("older", "2026-12-07T11:00:00Z");
    let github = resolved_github(true);
    let mut parts = parts(&Arc::new(AtomicUsize::new(0)), registry.clone());
    parts.github = Some(Box::new(sync(
        &registry,
        github.clone(),
        vec![before.clone()],
        true,
    )));

    let held = json!({"version": 2, "threads": [before]});
    tick(&mut parts, &json!({"version": 1, "threads": [seeded]}), 0);
    assert!(tick(&mut parts, &held, 0).is_none());
    reopen_on_github(&github, true);
    registry.session(|session| session.pull_requested = true);
    let first_reopen = if first_reopen_absent {
        json!({"version": 3, "threads": []})
    } else {
        held.clone()
    };
    assert!(tick(&mut parts, &first_reopen, 0).is_none());

    registry.session(|session| session.pull_requested = true);
    let replay = if first_reopen_absent {
        json!({"version": 4, "threads": [seeded]})
    } else {
        held
    };
    assert_remote_retry_wins(&mut parts, &registry, &github, &replay);
}

fn assert_remote_retry_wins(
    parts: &mut PollerParts,
    registry: &SharedRegistry,
    github: &FakeGithub,
    replay: &Value,
) {
    let accepted = tick(parts, replay, 0).unwrap();
    assert_eq!(accepted.threads[0].messages[1].body, "remote edit");
    let stored = registry.snapshot();
    assert_eq!(
        stored.content.threads[0]["messages"][1]["body"],
        "remote edit"
    );
    tick(
        parts,
        &json!({"version": accepted.version, "threads": stored.content.threads}),
        0,
    );
    assert!(!github.calls().iter().any(|call| call.starts_with("update")));
}

#[test]
fn a_pre_save_poll_cannot_erase_an_acknowledged_private_draft() {
    let dir = tempfile::tempdir().unwrap();
    let record = dir.path().join("github.json");
    let registry = SharedRegistry::load(record.clone());
    let mut parts = parts(&Arc::new(AtomicUsize::new(0)), registry.clone());
    let before = json!({"version": 2, "threads": []});
    tick(&mut parts, &before, 0);
    let draft_revision = registry.draft_save_revision();
    let draft = json!({"id": "draft", "filePath": "a.rs", "position": {"side":"new","line":1},
        "messages": [{"id": "draft", "body": "wait for GitHub"}]});
    registry
        .save_pending_drafts(&["draft".into()], &[draft], &[])
        .unwrap();

    tick_at_draft_revision(&mut parts, &before, 0, draft_revision);
    let first = SharedRegistry::load(record.clone()).snapshot();
    assert_eq!(
        first.content.threads[0]["messages"][0]["body"],
        "wait for GitHub"
    );

    tick(&mut parts, &json!({"version": 3, "threads": []}), 0);
    let persisted = SharedRegistry::load(record).snapshot();
    assert_eq!(
        persisted.content.threads[0]["messages"][0]["body"],
        "wait for GitHub"
    );
}

#[test]
fn a_new_private_reply_survives_when_its_published_thread_is_absent() {
    let dir = tempfile::tempdir().unwrap();
    let record = dir.path().join("github.json");
    let registry = SharedRegistry::load(record.clone());
    registry.update(|stored| {
        stored.comments.insert(
            "gh:C9".into(),
            synced_comment_on_github(SyncStatus::Published, "C9", true, "root"),
        );
    });
    let mut parts = parts(&Arc::new(AtomicUsize::new(0)), registry.clone());
    tick(&mut parts, &json!({"version": 1, "threads": []}), 0);
    let posted = pr_thread("private draft reply", "2026-12-07T12:00:00Z");
    registry
        .save_pending_drafts(&["private".into()], &[posted], &[])
        .unwrap();
    tick(&mut parts, &json!({"version": 2, "threads": []}), 0);

    let persisted = SharedRegistry::load(record).snapshot();
    let replies = persisted.content.threads[0]["messages"].as_array().unwrap();
    assert_eq!(replies[0]["id"], "gh:C9");
    assert_eq!(replies[1]["body"], "private draft reply");
}

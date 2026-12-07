use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use serde_json::json;

use super::*;
use crate::bridge::difit_api::DifitComments;
use crate::bridge::difit_api::SaveAcknowledgment;
use crate::bridge::difit_shape::DifitSnapshot;
use crate::bridge::live::BridgeLive;
use crate::bridge::sync::{BridgeConfig, BridgeSync};
use crate::git_watcher::SignatureSource;
use crate::github::registry::SharedRegistry;
use crate::protocol::lock::LockOptions;

fn tick(parts: &mut PollerParts, raw: &Value, revision: u64) -> Option<Snapshot> {
    tick_at_draft_revision(parts, raw, revision, parts.registry.draft_save_revision())
}

struct CountingPass(Arc<AtomicUsize>);

impl GithubPass for CountingPass {
    fn tick(&mut self, _snapshot: &Snapshot, _unplaced: &HashSet<String>) -> Option<DifitSnapshot> {
        self.0.fetch_add(1, Ordering::SeqCst);
        None
    }
}

struct ResetCounter(Arc<AtomicUsize>);

impl GithubPass for ResetCounter {
    fn reset_snapshot(&mut self) {
        self.0.fetch_add(1, Ordering::SeqCst);
    }

    fn tick(&mut self, _snapshot: &Snapshot, _unplaced: &HashSet<String>) -> Option<DifitSnapshot> {
        None
    }
}

struct NullDifit;

impl DifitComments for NullDifit {
    fn fetch(&self) -> Option<DifitSnapshot> {
        None
    }
    fn save(&self, threads: &[Value], base_version: i64) -> anyhow::Result<SaveAcknowledgment> {
        Ok(SaveAcknowledgment {
            snapshot: DifitSnapshot {
                selection_revision: 0,
                threads: threads.to_vec(),
                version: base_version + 1,
            },
            merged: false,
        })
    }
    fn diff(&self, _query: &str) -> Option<Vec<u8>> {
        None
    }
}

fn parts(passes: &Arc<AtomicUsize>, registry: SharedRegistry) -> PollerParts {
    let config = BridgeConfig {
        threads_path: None,
        guide_path: "/no/guide.json".into(),
        reviewer: "jp".into(),
        lock: LockOptions::default(),
        commit: Box::new(|| None),
        signature: SignatureSource::default(),
        live: BridgeLive::default(),
    };
    PollerParts {
        github: Some(Box::new(CountingPass(Arc::clone(passes)))),
        registry,
        bridge: BridgeSync::new(config, Box::new(NullDifit)),
    }
}

#[test]
fn a_seed_tick_skips_the_github_pass() {
    let passes = Arc::new(AtomicUsize::new(0));
    let mut parts = parts(&passes, SharedRegistry::in_memory());
    let empty = json!({"version": 0, "threads": []});
    tick(&mut parts, &empty, 0);
    assert_eq!(passes.load(Ordering::SeqCst), 0, "the first fetch seeds");
    tick(&mut parts, &empty, 0);
    assert_eq!(passes.load(Ordering::SeqCst), 1);
    tick(&mut parts, &json!({"version": 4, "threads": []}), 0);
    assert_eq!(passes.load(Ordering::SeqCst), 2);
    tick(&mut parts, &empty, 0);
    assert_eq!(
        passes.load(Ordering::SeqCst),
        2,
        "a restarted session seeds again"
    );
}

#[test]
fn a_restart_clears_the_previous_github_snapshot_before_the_next_tick() {
    let resets = Arc::new(AtomicUsize::new(0));
    let mut parts = parts(&resets, SharedRegistry::in_memory());
    parts.github = Some(Box::new(ResetCounter(Arc::clone(&resets))));
    tick(&mut parts, &json!({"version": 0, "threads": []}), 0);
    tick(&mut parts, &json!({"version": 4, "threads": []}), 0);
    assert_eq!(resets.load(Ordering::SeqCst), 1);
    tick(&mut parts, &json!({"version": 0, "threads": []}), 0);
    tick(&mut parts, &json!({"version": 1, "threads": []}), 0);
    assert_eq!(resets.load(Ordering::SeqCst), 2);
}

#[test]
fn a_normal_tick_keeps_pr_content_privately() {
    let passes = Arc::new(AtomicUsize::new(0));
    let registry = SharedRegistry::in_memory();
    registry.mark_pending(&["gh-1".to_owned()]);
    let mut parts = parts(&passes, registry.clone());
    let snapshot = json!({"version": 2, "threads": [
        {"id": "gh-1", "filePath": "a.rs", "position": {"side": "new", "line": 1},
         "messages": [{"id": "gh-1", "body": "pr", "author": "User"}]}]});
    tick(&mut parts, &snapshot, 0);
    tick(&mut parts, &snapshot, 0);
    assert_eq!(registry.snapshot().content.threads.len(), 1);
}

#[test]
fn an_absent_local_projection_keeps_tracked_private_replies() {
    let passes = Arc::new(AtomicUsize::new(0));
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("github.json");
    let registry = SharedRegistry::load(path.clone());
    registry.mark_pending(&["pr-reply".to_owned()]);
    let mut parts = parts(&passes, registry.clone());
    let snapshot = json!({"version": 2, "threads": [
        {"id": "local", "filePath": "a.rs", "position": {"side": "new", "line": 1},
         "messages": [{"id": "local-root", "body": "local", "author": "User"},
                      {"id": "pr-reply", "body": "private", "author": "User"}]}]});
    tick(&mut parts, &snapshot, 0);
    tick(&mut parts, &snapshot, 0);
    tick(&mut parts, &json!({"version": 3, "threads": []}), 0);
    let content = registry.snapshot().content;
    assert_eq!(content.local_replies.len(), 1);
    assert_eq!(content.local_replies[0].local_thread_id, "local");
    assert_eq!(content.local_replies[0].message["id"], "pr-reply");

    registry.update(|state| {
        state.comments.get_mut("pr-reply").unwrap().removal =
            Some(crate::github::registry::Removal::Delete);
    });
    let reopened = SharedRegistry::load(path.clone()).snapshot();
    assert_eq!(reopened.content.local_replies.len(), 1);
    assert!(
        pr_seed_content(&reopened, &HashSet::new())
            .local_replies
            .is_empty()
    );
    tick(&mut parts, &json!({"version": 4, "threads": []}), 0);
    assert!(registry.snapshot().content.local_replies.is_empty());
    assert!(
        SharedRegistry::load(path)
            .snapshot()
            .content
            .local_replies
            .is_empty()
    );
}

#[test]
fn a_restored_projection_keeps_a_newer_private_reply_it_omitted() {
    let calls = Arc::new(AtomicUsize::new(0));
    let registry = SharedRegistry::in_memory();
    registry.mark_pending(&["fresh-pr".to_owned()]);
    let parts = parts(&calls, registry.clone());
    let current: DifitSnapshot = serde_json::from_value(json!({
        "version": 2, "threads": [
            {"id": "local", "messages": [{"id": "root", "body": "local"},
                                          {"id": "fresh-pr", "body": "private"}]}
        ]
    }))
    .unwrap();
    refresh_pr_content(
        &parts,
        &current,
        &HashSet::new(),
        parts.registry.draft_save_revision(),
    );
    let stale: DifitSnapshot = serde_json::from_value(json!({
        "version": 3, "threads": [{"id": "local", "messages": [{"id": "root", "body": "local"}]}]
    }))
    .unwrap();
    refresh_pr_content(
        &parts,
        &stale,
        &["local".to_owned()].into(),
        parts.registry.draft_save_revision(),
    );
    assert_eq!(
        registry.snapshot().content.local_replies[0].message["id"],
        "fresh-pr"
    );
}

#[test]
fn a_fresh_private_edit_on_a_stale_projection_survives_withdrawal() {
    let calls = Arc::new(AtomicUsize::new(0));
    let registry = SharedRegistry::in_memory();
    registry.mark_pending(&["pr-reply".to_owned()]);
    let parts = parts(&calls, registry.clone());
    let original = json!({"version": 2, "threads": [{"id": "local", "messages": [
        {"id": "root", "body": "local"},
        {"id": "pr-reply", "body": "before", "updatedAt": "2026-12-07T00:00:00Z"}
    ]}]});
    let difit = serde_json::from_value(original.clone()).unwrap();
    refresh_pr_content(
        &parts,
        &difit,
        &HashSet::new(),
        parts.registry.draft_save_revision(),
    );
    let mut edit = original;
    edit["threads"][0]["messages"][1]["body"] = json!("fresh private edit");
    edit["threads"][0]["messages"][1]["updatedAt"] = json!("2026-12-07T00:00:00.123Z");
    let difit = serde_json::from_value(edit).unwrap();
    let withdrawn = ["local".to_owned()].into();
    let observed = protected_pr_snapshot(&difit, &registry.snapshot(), &withdrawn, false);
    assert_eq!(
        observed.threads[0]["messages"][1]["body"],
        "fresh private edit"
    );
    refresh_pr_content(
        &parts,
        &difit,
        &withdrawn,
        parts.registry.draft_save_revision(),
    );
    assert_eq!(
        registry.snapshot().content.local_replies[0].message["body"],
        "fresh private edit"
    );
}

#[test]
fn a_pull_acknowledgment_updates_private_content_before_the_next_comparison() {
    let calls = Arc::new(AtomicUsize::new(0));
    let registry = SharedRegistry::in_memory();
    registry.mark_pending(&["pr-reply".to_owned()]);
    let mut parts = parts(&calls, registry.clone());
    let before = json!({"version": 2, "threads": [{"id": "local", "messages": [
        {"id": "root", "body": "local"},
        {"id": "pr-reply", "body": "before pull", "updatedAt": "2026-12-07T00:00:00Z"}
    ]}]});
    let mut after = before.clone();
    after["version"] = json!(3);
    after["threads"][0]["messages"][1]["body"] = json!("new GitHub body");
    after["threads"][0]["messages"][1]["updatedAt"] = json!("2026-12-08T00:00:00Z");
    tick(&mut parts, &before, 0);
    tick(&mut parts, &before, 0);

    parts.github = Some(Box::new(PullAcknowledging(
        serde_json::from_value(after).unwrap(),
    )));
    tick(&mut parts, &before, 0);
    assert_eq!(
        registry.snapshot().content.local_replies[0].message["body"],
        "new GitHub body"
    );
}

struct PullAcknowledging(DifitSnapshot);
impl GithubPass for PullAcknowledging {
    fn tick(
        &mut self,
        _snapshot: &Snapshot,
        _withdrawn: &HashSet<String>,
    ) -> Option<DifitSnapshot> {
        Some(self.0.clone())
    }
}

#[test]
fn a_pull_removal_replaces_the_polled_snapshot_before_local_reconciliation() {
    let calls = Arc::new(AtomicUsize::new(0));
    let mut parts = parts(&calls, SharedRegistry::in_memory());
    let before = json!({"version": 2, "threads": [{"id": "gh-root", "messages": [
        {"id": "gh-root", "body": "removed in the pull"}
    ]}]});
    tick(&mut parts, &before, 0);
    parts.github = Some(Box::new(PullAcknowledging(DifitSnapshot {
        version: 3,
        selection_revision: 0,
        threads: Vec::new(),
    })));
    let observed = tick(&mut parts, &before, 0).unwrap();
    assert_eq!(observed.version, 3);
    assert!(observed.threads.is_empty());
}

#[test]
fn a_pr_thread_is_kept_privately_until_its_uncertain_removal_settles() {
    let passes = Arc::new(AtomicUsize::new(0));
    let registry = SharedRegistry::in_memory();
    registry.mark_pending(&["gh-root".to_owned()]);
    let mut parts = parts(&passes, registry.clone());
    let raw = json!({"version": 2, "threads": [{"id": "gh-root", "messages": [
        {"id": "gh-root", "body": "private"}
    ]}]});
    tick(&mut parts, &raw, 0);
    tick(&mut parts, &raw, 0);
    registry.note_pending_pull_removals_for_test("gh-root");
    tick(&mut parts, &json!({"version": 3, "threads": []}), 0);
    assert_eq!(registry.snapshot().content.threads.len(), 1);
}

#[test]
fn a_pull_without_a_save_acknowledgment_does_not_reconcile_the_old_snapshot() {
    struct LostAcknowledgment(SharedRegistry);
    impl GithubPass for LostAcknowledgment {
        fn tick(
            &mut self,
            _snapshot: &Snapshot,
            _withdrawn: &HashSet<String>,
        ) -> Option<DifitSnapshot> {
            self.0.note_pending_pull_removals_for_test("gh-root");
            None
        }
    }
    let passes = Arc::new(AtomicUsize::new(0));
    let registry = SharedRegistry::in_memory();
    let mut parts = parts(&passes, registry.clone());
    let raw = json!({"version": 2, "threads": [{"id": "gh-root", "messages": [
        {"id": "gh-root", "body": "private"}
    ]}]});
    tick(&mut parts, &raw, 0);
    let live = parts.bridge.live().clone();
    live.update(|state| state.canonical = Some(crate::protocol::threads::ThreadsDoc::empty()));
    assert!(live.read_dispatch_document(|_| ()).is_some());
    parts.github = Some(Box::new(LostAcknowledgment(registry)));
    assert!(tick(&mut parts, &raw, 0).is_none());
    assert!(live.read(|state| state.canonical.is_some()));
    assert!(live.read_dispatch_document(|_| ()).is_none());
}

#[test]
fn an_uncertain_partial_pr_removal_keeps_the_missing_reply_privately() {
    let passes = Arc::new(AtomicUsize::new(0));
    let registry = SharedRegistry::in_memory();
    registry.mark_pending(&["gh-root".into(), "gh-reply".into()]);
    let mut parts = parts(&passes, registry.clone());
    let mut raw = json!({"version": 2, "threads": [{"id": "gh-root", "messages": [
        {"id": "gh-root", "body": "root"}, {"id": "gh-reply", "body": "private"}
    ]}]});
    tick(&mut parts, &raw, 0);
    tick(&mut parts, &raw, 0);
    registry.note_pending_pull_removals_for_test("gh-reply");
    raw["version"] = json!(3);
    raw["threads"][0]["messages"].as_array_mut().unwrap().pop();
    tick(&mut parts, &raw, 0);
    assert_eq!(
        registry.snapshot().content.threads[0]["messages"]
            .as_array()
            .unwrap()
            .len(),
        2
    );
}

#[test]
fn an_uncertain_removal_stays_out_of_offline_reseed_after_relaunch() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("github.json");
    let registry = SharedRegistry::load(path.clone());
    registry.mark_pending(&["gh-root".into()]);
    let mut parts = parts(&Arc::new(AtomicUsize::new(0)), registry.clone());
    let raw = json!({"version": 2, "threads": [{"id": "gh-root", "messages": [
        {"id": "gh-root", "body": "private"}
    ]}]});
    tick(&mut parts, &raw, 0);
    tick(&mut parts, &raw, 0);
    registry.note_pending_pull_removals_for_test("gh-root");

    let reopened = SharedRegistry::load(path);
    assert_eq!(reopened.snapshot().content.threads.len(), 1);
    assert!(
        pr_seed_content(&reopened.snapshot(), &reopened.pending_pull_removals())
            .threads
            .is_empty()
    );
}

#[path = "poller_pull_recovery_tests.rs"]
mod pull_recovery;

//! Tests for [`super`] (the persisted registry and the shared lock over it).

use super::*;
use crate::github::session::{PrState, ReviewEvent};

#[test]
fn marking_persists_and_reloads() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("r-github.json");
    let registry = SharedRegistry::load(path.clone());
    registry.mark_pending(&["m1".to_owned()]);

    let reloaded = SharedRegistry::load(path);
    assert_eq!(
        reloaded.snapshot().comments["m1"].status,
        SyncStatus::Pending
    );
    assert!(reloaded.github_ids().contains("m1"));
}

#[test]
fn marking_never_resets_a_posted_comment() {
    let dir = tempfile::tempdir().unwrap();
    let registry = SharedRegistry::load(dir.path().join("r.json"));
    registry.update(|r| {
        r.comments.insert(
            "m1".to_owned(),
            SyncedComment {
                status: SyncStatus::Draft,
                node_id: Some("PRRC_1".to_owned()),
                ..SyncedComment::pending()
            },
        );
    });
    registry.mark_pending(&["m1".to_owned()]);
    assert_eq!(
        registry.snapshot().comments["m1"].node_id.as_deref(),
        Some("PRRC_1")
    );
}

#[test]
fn session_state_is_not_persisted() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("r.json");
    let registry = SharedRegistry::load(path.clone());
    registry.update_state(|s| s.session.pr = PrState::Unavailable("no PR".to_owned()));
    assert_eq!(
        SharedRegistry::load(path).read(|s| s.session.pr.clone()),
        PrState::Unknown
    );
}

#[test]
fn tombstoned_ids_are_kept_from_the_llm() {
    let dir = tempfile::tempdir().unwrap();
    let registry = SharedRegistry::load(dir.path().join("r.json"));
    registry.session(|s| s.tombstones.insert("gh:gone".to_owned()));
    assert!(registry.github_ids().contains("gh:gone"));
}

#[test]
fn counts_drafts_and_failures() {
    let mut registry = Registry::default();
    for (id, status) in [
        ("a", SyncStatus::Pending),
        ("b", SyncStatus::Draft),
        ("c", SyncStatus::Published),
        ("d", SyncStatus::Failed),
    ] {
        registry.comments.insert(
            id.to_owned(),
            SyncedComment {
                status,
                ..SyncedComment::pending()
            },
        );
    }
    assert_eq!(registry.draft_count(), 2);
    assert_eq!(registry.failed_count(), 1);
    assert_eq!(registry.unposted_count(), 1);
}

#[test]
fn a_draft_with_a_queued_removal_is_no_longer_counted_as_a_draft() {
    let mut registry = Registry::default();
    registry.comments.insert(
        "a".to_owned(),
        SyncedComment {
            status: SyncStatus::Draft,
            removal: Some(Removal::Delete),
            ..SyncedComment::pending()
        },
    );
    assert_eq!(registry.draft_count(), 0);
    assert_eq!(registry.queued_removal_count(), 1);
}

#[test]
fn a_queued_submit_persists_and_reloads() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("r-github.json");
    SharedRegistry::load(path.clone()).update(|registry| {
        registry.queued_submit = Some(SubmitRequest {
            event: ReviewEvent::Approve,
            body: "LGTM".to_owned(),
        });
    });
    let text = fs::read_to_string(&path).unwrap();
    assert!(text.contains("\"APPROVE\""), "{text}");
    assert_eq!(
        SharedRegistry::load(path).snapshot().queued_submit,
        Some(SubmitRequest {
            event: ReviewEvent::Approve,
            body: "LGTM".to_owned(),
        })
    );
}

#[test]
fn queued_viewed_changes_persist_and_reload() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("r-github.json");
    SharedRegistry::load(path.clone()).update(|registry| {
        registry.queued_viewed.insert("a.rs".to_owned(), true);
    });
    let text = fs::read_to_string(&path).unwrap();
    assert!(text.contains("\"queuedViewed\""), "{text}");
    assert_eq!(
        SharedRegistry::load(path)
            .snapshot()
            .queued_viewed
            .get("a.rs"),
        Some(&true)
    );
}

#[test]
fn a_corrupt_record_is_moved_aside_and_the_session_starts_empty() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("github.json");
    std::fs::write(&path, "{ not json").unwrap();
    let registry = SharedRegistry::load(path.clone());
    assert!(registry.snapshot().comments.is_empty());
    assert!(!path.exists());
    assert_eq!(
        std::fs::read_to_string(dir.path().join("github.json.corrupt")).unwrap(),
        "{ not json"
    );
    let notice = registry.take_load_notice().unwrap();
    assert!(notice.contains("github.json.corrupt"), "{notice}");
    assert_eq!(registry.take_load_notice(), None);
}

#[test]
fn saved_records_are_versioned_owner_only_and_keep_content() {
    use std::os::unix::fs::PermissionsExt;
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("github.json");
    let registry = SharedRegistry::load(path.clone());
    let content = crate::github::content::PrContent {
        threads: vec![serde_json::json!({"id": "gh-1", "messages": [{"id": "gh-1"}]})],
        local_replies: Vec::new(),
    };
    registry.set_content(content.clone());
    let saved: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
    assert_eq!(saved["version"], 1);
    assert_eq!(
        std::fs::metadata(&path).unwrap().permissions().mode() & 0o777,
        0o600
    );
    assert_eq!(SharedRegistry::load(path).snapshot().content, content);
}

#[test]
fn unchanged_content_is_not_rewritten() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("github.json");
    let registry = SharedRegistry::load(path.clone());
    registry.set_content(crate::github::content::PrContent::default());
    assert!(!path.exists(), "an unchanged empty content writes nothing");
}

#[test]
fn an_in_memory_registry_never_touches_disk() {
    let registry = SharedRegistry::in_memory();
    registry.mark_pending(&["m1".to_owned()]);
    assert!(registry.github_ids().contains("m1"));
    assert_eq!(registry.take_load_notice(), None);
}

#[test]
fn a_non_utf8_record_is_backed_up_before_new_private_state_is_written() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("github.json");
    let bytes = [b'{', 0xff, b'}'];
    fs::write(&path, bytes).unwrap();
    let registry = SharedRegistry::load(path);
    registry.mark_pending(&["new".to_owned()]);
    assert_eq!(
        fs::read(dir.path().join("github.json.corrupt")).unwrap(),
        bytes
    );
}

#[test]
fn a_failed_corruption_backup_leaves_the_original_bytes_intact() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("github.json");
    let bytes = [b'{', 0xff, b'}'];
    fs::write(&path, bytes).unwrap();
    fs::create_dir(dir.path().join("github.json.corrupt")).unwrap();
    let registry = SharedRegistry::load(path.clone());
    registry.mark_pending(&["new".to_owned()]);
    assert_eq!(fs::read(path).unwrap(), bytes);
}

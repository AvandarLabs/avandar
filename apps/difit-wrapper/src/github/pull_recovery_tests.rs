use super::*;
use crate::github::content::content_from_snapshot;
use crate::github::registry::SyncedComment;

#[test]
fn removing_projection_journals_newer_private_bodies_than_a_stale_tab() {
    let mut registry = Registry::default();
    for id in ["pr-root", "pr-reply", "private-reply"] {
        registry
            .comments
            .insert(id.to_owned(), SyncedComment::pending());
    }
    let current = pr_threads("newer", "2026-12-07T12:00:00Z");
    registry.content = content_from_snapshot(&current, |id| registry.holds_pr_id(id));
    let stale = pr_threads("older", "2026-12-07T11:00:00Z");
    capture_removal_content(
        &mut registry,
        &stale,
        &["pr-root".into(), "pr-reply".into(), "private-reply".into()],
    );
    assert_eq!(registry.content.threads[0]["messages"][1]["body"], "newer");
    assert_eq!(registry.content.local_replies[0].message["body"], "newer");
    assert_eq!(
        registry.content.local_replies[0].message["updatedAt"],
        "2026-12-07T12:00:00Z"
    );
}

fn pr_threads(body: &str, updated_at: &str) -> Vec<Value> {
    vec![
        json!({"id": "pr-root", "messages": [
            {"id": "pr-root", "body": "remote"},
            {"id": "pr-reply", "body": body, "updatedAt": updated_at}
        ]}),
        json!({"id": "local", "messages": [
            {"id": "local-root", "body": "local"},
            {"id": "private-reply", "body": body, "updatedAt": updated_at}
        ]}),
    ]
}

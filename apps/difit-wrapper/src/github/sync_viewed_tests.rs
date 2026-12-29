//! Tests for [`super`]: queued skip, pull writes per GitHub state, promote,
//! external enqueue, and DISMISSED never queued.

use std::collections::BTreeMap;

use super::*;
use crate::protocol::viewed::{ViewedEntry, ViewedSource, ViewedStatus};

fn entry(state: ViewedStatus, hash: Option<&str>, source: ViewedSource, at: &str) -> ViewedEntry {
    ViewedEntry {
        state,
        content_hash: hash.map(ToOwned::to_owned),
        updated_at: at.into(),
        source,
    }
}

fn doc(entries: &[(&str, ViewedEntry)]) -> ViewedDoc {
    let mut doc = ViewedDoc::empty();
    for (path, entry) in entries {
        doc.files.insert((*path).to_owned(), entry.clone());
    }
    doc
}

fn disk(path: &str) -> Option<String> {
    (!path.is_empty()).then(|| format!("sha256:{path}"))
}

const T0: &str = "2026-12-07T00:00:00Z";

#[test]
fn a_queued_path_is_skipped_by_the_pull() {
    let remote = [("a.rs".to_owned(), ViewedState::Unviewed)];
    let current = doc(&[(
        "a.rs",
        entry(
            ViewedStatus::Viewed,
            disk("a.rs").as_deref(),
            ViewedSource::Local,
            T0,
        ),
    )]);
    let queued = BTreeMap::from([("a.rs".to_owned(), true)]);
    assert!(plan_pull(&remote, &current, &queued, &disk).is_empty());
}

#[test]
fn the_pull_writes_each_github_state() {
    let remote = [
        ("viewed.rs".to_owned(), ViewedState::Viewed),
        ("same.rs".to_owned(), ViewedState::Viewed),
        ("unviewed.rs".to_owned(), ViewedState::Unviewed),
        ("absent.rs".to_owned(), ViewedState::Unviewed),
        ("dismissed.rs".to_owned(), ViewedState::Dismissed),
    ];
    let current = prior_pull_state();
    let writes = plan_pull(&remote, &current, &BTreeMap::new(), &disk);
    assert_eq!(
        writes,
        vec![
            PullWrite::Viewed {
                path: "viewed.rs".into(),
                hash: "sha256:viewed.rs".into()
            },
            PullWrite::Unviewed {
                path: "unviewed.rs".into()
            },
            PullWrite::Dismissed {
                path: "dismissed.rs".into()
            },
        ]
    );
    let mut applied = current;
    assert_eq!(apply_pull(&mut applied, &writes, "2026-12-07T01:00:00Z"), 3);
    let dismissed = applied.files.get("dismissed.rs").unwrap();
    assert_eq!(
        (dismissed.state, dismissed.source),
        (ViewedStatus::Dismissed, ViewedSource::Github)
    );
    assert_eq!(
        dismissed.content_hash.as_deref(),
        Some("sha256:prior"),
        "the prior hash is kept"
    );
    let viewed = applied.files.get("viewed.rs").unwrap();
    assert_eq!(
        (viewed.state, viewed.source),
        (ViewedStatus::Viewed, ViewedSource::Github)
    );
    assert_eq!(applied.files.get("unviewed.rs").unwrap().content_hash, None);
}

#[test]
fn promote_queues_local_views_github_lacks_at_their_disk_hash() {
    let remote = [
        ("a.rs".to_owned(), ViewedState::Unviewed),
        ("b.rs".to_owned(), ViewedState::Viewed),
        ("stale.rs".to_owned(), ViewedState::Unviewed),
        ("theirs.rs".to_owned(), ViewedState::Unviewed),
    ];
    let current = local_promotion_candidates();
    assert_eq!(
        promote(&current, &remote, &disk),
        vec![("a.rs".to_owned(), true)]
    );
}

#[test]
fn external_local_changes_since_the_last_pull_are_queued_but_never_dismissals() {
    let before = doc(&[(
        "a.rs",
        entry(ViewedStatus::Unviewed, None, ViewedSource::Local, T0),
    )]);
    let after = doc(&[
        (
            "a.rs",
            entry(
                ViewedStatus::Viewed,
                Some("sha256:a"),
                ViewedSource::Local,
                "2026-12-07T02:00:00Z",
            ),
        ),
        (
            "b.rs",
            entry(ViewedStatus::Unviewed, None, ViewedSource::Local, T0),
        ),
        (
            "c.rs",
            entry(
                ViewedStatus::Dismissed,
                Some("sha256:c"),
                ViewedSource::Local,
                T0,
            ),
        ),
        (
            "d.rs",
            entry(
                ViewedStatus::Viewed,
                Some("sha256:d"),
                ViewedSource::Github,
                T0,
            ),
        ),
    ]);
    assert_eq!(
        external_changes(&before, &after),
        vec![("a.rs".to_owned(), true), ("b.rs".to_owned(), false)]
    );
}

#[test]
fn a_missing_hash_cannot_be_promoted() {
    let remote = [("a.rs".into(), ViewedState::Unviewed)];
    let current = doc(&[(
        "a.rs",
        entry(ViewedStatus::Viewed, None, ViewedSource::Local, T0),
    )]);
    assert!(promote(&current, &remote, &|_| None).is_empty());
}

fn prior_pull_state() -> ViewedDoc {
    doc(&[
        (
            "same.rs",
            entry(
                ViewedStatus::Viewed,
                disk("same.rs").as_deref(),
                ViewedSource::Github,
                T0,
            ),
        ),
        (
            "unviewed.rs",
            entry(
                ViewedStatus::Viewed,
                Some("sha256:x"),
                ViewedSource::Local,
                T0,
            ),
        ),
        (
            "dismissed.rs",
            entry(
                ViewedStatus::Viewed,
                Some("sha256:prior"),
                ViewedSource::Local,
                T0,
            ),
        ),
    ])
}

fn local_promotion_candidates() -> ViewedDoc {
    doc(&[
        (
            "a.rs",
            entry(
                ViewedStatus::Viewed,
                disk("a.rs").as_deref(),
                ViewedSource::Local,
                T0,
            ),
        ),
        (
            "b.rs",
            entry(
                ViewedStatus::Viewed,
                disk("b.rs").as_deref(),
                ViewedSource::Local,
                T0,
            ),
        ),
        (
            "stale.rs",
            entry(
                ViewedStatus::Viewed,
                Some("sha256:old"),
                ViewedSource::Local,
                T0,
            ),
        ),
        (
            "theirs.rs",
            entry(
                ViewedStatus::Viewed,
                disk("theirs.rs").as_deref(),
                ViewedSource::Github,
                T0,
            ),
        ),
    ])
}

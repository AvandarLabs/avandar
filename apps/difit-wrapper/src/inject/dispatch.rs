//! Select pending human messages from open canonical threads.

use std::collections::HashSet;
use std::hash::BuildHasher;

use serde_json::Value;

use crate::difit::imports::Snapshot;

use crate::protocol::threads::{Anchor, AnchorKind, AuthorRole, ThreadsDoc};

/// Claude’s reply author in difit snapshots.
pub const AGENT: &str = "claude";

/// A reviewer comment ready to be typed into the LLM pane.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PendingComment {
    /// The canonical thread id.
    pub thread_id: String,
    /// The last (human) message id, the dedup key.
    pub message_id: String,
    /// The anchored file, if any.
    pub file_path: Option<String>,
    /// `L<start>`, `L<start>-<end>`, `file`, or `diff`.
    pub line_label: String,
    /// The message body.
    pub body: String,
}

/// Open threads whose last message is human, minus `dispatched`.
#[must_use]
pub fn pending_dispatches<S: BuildHasher>(
    doc: &ThreadsDoc,
    dispatched: &HashSet<String, S>,
) -> Vec<PendingComment> {
    doc.threads
        .iter()
        .filter(|thread| thread.is_open())
        .filter_map(|thread| {
            let last = thread
                .messages
                .last()
                .filter(|last| last.author_role == AuthorRole::Human)?;
            (!dispatched.contains(&last.id)).then(|| PendingComment {
                thread_id: thread.id.clone(),
                message_id: last.id.clone(),
                file_path: thread.anchor.file.clone().flatten(),
                line_label: anchor_label(&thread.anchor),
                body: last.body.clone(),
            })
        })
        .collect()
}

/// Every human message id, the launch baseline.
#[must_use]
pub fn human_message_ids(doc: &ThreadsDoc) -> HashSet<String> {
    doc.threads
        .iter()
        .flat_map(|thread| thread.messages.iter())
        .filter(|message| message.author_role == AuthorRole::Human)
        .map(|message| message.id.clone())
        .collect()
}

/// The canonical anchor's location label.
#[must_use]
pub fn anchor_label(anchor: &Anchor) -> String {
    let start = anchor.start.flatten().unwrap_or_default();
    match anchor.kind {
        AnchorKind::Line => format!("L{start}"),
        AnchorKind::Range => format!("L{start}-{}", anchor.end.flatten().unwrap_or_default()),
        AnchorKind::File => "file".to_owned(),
        AnchorKind::Diff => "diff".to_owned(),
    }
}
/// Every `claude`-authored message id in a snapshot — used to seed the
/// reply-log baseline so only replies posted *after* launch are logged.
#[must_use]
pub fn claude_message_ids(snapshot: &Snapshot) -> HashSet<String> {
    message_ids(snapshot, |a| a == Some(AGENT))
}

/// Collect the ids of every message whose author satisfies `pred`.
fn message_ids(snapshot: &Snapshot, pred: impl Fn(Option<&str>) -> bool) -> HashSet<String> {
    let mut ids = HashSet::new();
    for thread in &snapshot.threads {
        for message in &thread.messages {
            if pred(message.author.as_deref())
                && let Some(id) = &message.id
            {
                ids.insert(id.clone());
            }
        }
    }
    ids
}

/// A location like `src/a.rs:L42`, `src/a.rs (file)`, or `the diff`.
#[must_use]
pub fn location_label(file_path: Option<&str>, line_label: &str) -> String {
    match (file_path, line_label) {
        (None, _) | (_, "diff") => "the diff".to_owned(),
        (Some(path), "" | "file") => format!("{path} (file)"),
        (Some(path), label) => format!("{path}:{label}"),
    }
}
/// Render a difit `position` into a line label: `L42` for a single line,
/// `L10-12` for a range, empty when the shape is unknown.
pub(crate) fn line_label(position: Option<&Value>) -> String {
    let Some(line) = position.and_then(|p| p.get("line")) else {
        return String::new();
    };
    if let Some(n) = line.as_i64() {
        return format!("L{n}");
    }
    if let (Some(start), Some(end)) = (
        line.get("start").and_then(Value::as_i64),
        line.get("end").and_then(Value::as_i64),
    ) {
        return format!("L{start}-{end}");
    }
    String::new()
}

#[cfg(test)]
mod canonical_tests {
    use std::collections::HashSet;

    use super::*;
    use crate::protocol::threads::{
        Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState, ThreadsDoc,
    };

    fn message(id: &str, role: AuthorRole) -> Message {
        Message {
            id: id.into(),
            author: "x".into(),
            author_role: role,
            body: format!("body {id}"),
            created_at: "2026-12-07T00:00:00Z".into(),
            updated_at: "2026-12-07T00:00:00Z".into(),
        }
    }

    fn thread(
        id: &str,
        kind: AnchorKind,
        bounds: (Option<u64>, Option<u64>),
        messages: Vec<Message>,
    ) -> Thread {
        let file = (kind != AnchorKind::Diff).then(|| "src/a.rs".to_owned());
        Thread {
            id: id.into(),
            anchor: Anchor {
                kind,
                file: Some(file),
                side: Side::Right,
                start: Some(bounds.0),
                end: Some(bounds.1),
                commit: None,
                snapshot: None,
            },
            state: ThreadState::Open,
            outdated: false,
            category: Category::Comment,
            severity: None,
            messages,
        }
    }

    #[test]
    fn an_open_thread_ending_in_a_human_message_is_a_candidate() {
        let doc = ThreadsDoc {
            version: 1,
            threads: vec![
                thread(
                    "t1",
                    AnchorKind::Line,
                    (Some(42), Some(42)),
                    vec![message("m1", AuthorRole::Human)],
                ),
                thread(
                    "t2",
                    AnchorKind::Range,
                    (Some(7), Some(9)),
                    vec![
                        message("m2", AuthorRole::Human),
                        message("m3", AuthorRole::Agent),
                    ],
                ),
                thread(
                    "t3",
                    AnchorKind::File,
                    (None, None),
                    vec![
                        message("m4", AuthorRole::Agent),
                        message("m5", AuthorRole::Human),
                    ],
                ),
            ],
        };
        let pending = pending_dispatches(&doc, &HashSet::<String>::new());
        let keys: Vec<_> = pending
            .iter()
            .map(|c| {
                (
                    c.thread_id.as_str(),
                    c.message_id.as_str(),
                    c.line_label.as_str(),
                )
            })
            .collect();
        assert_eq!(keys, [("t1", "m1", "L42"), ("t3", "m5", "file")]);
    }

    #[test]
    fn resolved_threads_and_dispatched_ids_are_skipped() {
        let mut resolved = thread(
            "t1",
            AnchorKind::Diff,
            (None, None),
            vec![message("m1", AuthorRole::Human)],
        );
        resolved.state = ThreadState::Resolved;
        let open = thread(
            "t2",
            AnchorKind::Diff,
            (None, None),
            vec![message("m2", AuthorRole::Human)],
        );
        let doc = ThreadsDoc {
            version: 1,
            threads: vec![resolved, open],
        };
        assert!(pending_dispatches(&doc, &HashSet::from(["m2".to_owned()])).is_empty());
        assert_eq!(
            human_message_ids(&doc),
            HashSet::from(["m1".to_owned(), "m2".to_owned()])
        );
    }

    #[test]
    fn anchors_label_their_location() {
        let range = thread("t", AnchorKind::Range, (Some(10), Some(12)), vec![]);
        assert_eq!(anchor_label(&range.anchor), "L10-12");
        assert_eq!(location_label(Some("src/a.rs"), "file"), "src/a.rs (file)");
        assert_eq!(location_label(None, "diff"), "the diff");
    }
    #[test]
    fn line_range_is_labelled() {
        let position = serde_json::json!({"line":{"start":10,"end":12}});
        assert_eq!(line_label(Some(&position)), "L10-12");
    }
}

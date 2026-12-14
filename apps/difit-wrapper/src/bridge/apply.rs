//! Apply canonical changes to a fresh `threads.json` read.
//!
//! Skip changes that no longer fit the locked snapshot, including changes to
//! missing threads and edits that lost to a newer stored body.

use super::reconcile::CanonicalChange;
use crate::protocol::threads::{AuthorRole, Message, Thread, ThreadState, ThreadsDoc};
use crate::protocol::timestamp::chronological_key;
use crate::protocol::validate::{Verdict, validate_threads};

/// Apply one change. Returns whether it applied.
pub fn apply_change(doc: &mut ThreadsDoc, change: &CanonicalChange) -> bool {
    match change {
        CanonicalChange::AdoptThread(thread) => adopt(doc, thread),
        CanonicalChange::AppendMessage { thread_id, message } => append(doc, thread_id, message),
        CanonicalChange::SetBody {
            message_id,
            expected_body,
            body,
            updated_at,
        } => set_body(doc, message_id, expected_body, body, updated_at),
        CanonicalChange::Resolve { thread_id } => resolve(doc, thread_id),
        CanonicalChange::RemoveMessage { message_id } => remove_reply(doc, message_id),
    }
}

/// Apply every change in order. Returns how many applied.
pub fn apply_changes(doc: &mut ThreadsDoc, changes: &[CanonicalChange]) -> usize {
    changes
        .iter()
        .filter(|change| apply_change(doc, change))
        .count()
}

/// The indexes of changes that, applied alone to `doc`, break a v1 invariant.
#[must_use]
pub fn find_invalid_changes(doc: &ThreadsDoc, changes: &[CanonicalChange]) -> Vec<usize> {
    changes
        .iter()
        .enumerate()
        .filter(|(_, change)| {
            let mut trial = doc.clone();
            apply_change(&mut trial, change) && !is_valid(&trial)
        })
        .map(|(index, _)| index)
        .collect()
}

fn is_valid(doc: &ThreadsDoc) -> bool {
    serde_json::to_value(doc).is_ok_and(|value| validate_threads(&value) == Verdict::Valid)
}

fn adopt(doc: &mut ThreadsDoc, thread: &Thread) -> bool {
    let clashes = doc.thread(&thread.id).is_some()
        || thread
            .messages
            .iter()
            .any(|message| doc.contains_message(&message.id));
    if !clashes {
        doc.threads.push(thread.clone());
    }
    !clashes
}

fn append(doc: &mut ThreadsDoc, thread_id: &str, message: &Message) -> bool {
    if doc.contains_message(&message.id) {
        return false;
    }
    let Some(thread) = doc
        .threads
        .iter_mut()
        .find(|thread| thread.id == thread_id && thread.is_open())
    else {
        return false;
    };
    thread.messages.push(message.clone());
    true
}

fn set_body(
    doc: &mut ThreadsDoc,
    message_id: &str,
    expected_body: &str,
    body: &str,
    updated_at: &str,
) -> bool {
    let Some(message) = doc
        .threads
        .iter_mut()
        .filter(|thread| thread.is_open())
        .flat_map(|thread| thread.messages.iter_mut())
        .find(|message| message.id == message_id && message.author_role == AuthorRole::Human)
    else {
        return false;
    };
    if message.body == body
        || (message.body != expected_body
            && chronological_key(updated_at) <= chronological_key(&message.updated_at))
    {
        return false;
    }
    body.clone_into(&mut message.body);
    updated_at.clone_into(&mut message.updated_at);
    true
}

fn resolve(doc: &mut ThreadsDoc, thread_id: &str) -> bool {
    let Some(thread) = doc
        .threads
        .iter_mut()
        .find(|thread| thread.id == thread_id && thread.state == ThreadState::Open)
    else {
        return false;
    };
    thread.state = ThreadState::Resolved;
    true
}

fn remove_reply(doc: &mut ThreadsDoc, message_id: &str) -> bool {
    for thread in &mut doc.threads {
        if let Some(index) = thread
            .messages
            .iter()
            .position(|message| message.id == message_id)
        {
            if index == 0
                || !thread.is_open()
                || thread.messages[index].author_role != AuthorRole::Human
            {
                return false;
            }
            thread.messages.remove(index);
            return true;
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::store::{ReadOutcome, parse_doc};
    use crate::protocol::threads::{Anchor, AnchorKind, Category, Side};

    fn message(id: &str, body: &str) -> Message {
        Message {
            id: id.into(),
            author: "jp".into(),
            author_role: AuthorRole::Human,
            body: body.into(),
            created_at: "2026-12-07T00:00:00Z".into(),
            updated_at: "2026-12-07T00:00:00Z".into(),
        }
    }

    fn thread(id: &str, messages: Vec<Message>) -> Thread {
        Thread {
            id: id.into(),
            anchor: Anchor {
                kind: AnchorKind::Diff,
                file: None,
                side: Side::Right,
                start: None,
                end: None,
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

    fn doc() -> ThreadsDoc {
        ThreadsDoc {
            version: 1,
            threads: vec![thread("t1", vec![message("m1", "a"), message("m2", "b")])],
        }
    }

    #[test]
    fn a_change_that_no_longer_fits_is_skipped() {
        let mut current = doc();
        assert!(!apply_change(
            &mut current,
            &CanonicalChange::AdoptThread(thread("t1", vec![message("x", "x")]))
        ));
        assert!(!apply_change(
            &mut current,
            &CanonicalChange::AdoptThread(thread("t9", vec![message("m1", "x")]))
        ));
        let missing_thread = CanonicalChange::AppendMessage {
            thread_id: "gone".into(),
            message: message("m3", "c"),
        };
        assert!(
            !apply_change(&mut current, &missing_thread),
            "never recreates a thread"
        );
        assert!(
            !apply_change(
                &mut current,
                &CanonicalChange::RemoveMessage {
                    message_id: "m1".into()
                }
            ),
            "never removes a root"
        );
        assert_eq!(current, doc());
    }

    #[test]
    fn a_locked_read_protects_resolved_threads_and_agent_messages() {
        let mut fresh = doc();
        fresh.threads[0].messages[1].author_role = AuthorRole::Agent;
        let remove = CanonicalChange::RemoveMessage {
            message_id: "m2".into(),
        };
        assert!(!apply_change(&mut fresh, &remove));
        fresh.threads[0].state = ThreadState::Resolved;
        let append = CanonicalChange::AppendMessage {
            thread_id: "t1".into(),
            message: message("m3", "late"),
        };
        assert!(!apply_change(&mut fresh, &append));
        assert_eq!(fresh.threads[0].messages.len(), 2);
    }

    #[test]
    fn fitting_changes_apply() {
        let mut current = doc();
        let changes = [
            CanonicalChange::AppendMessage {
                thread_id: "t1".into(),
                message: message("m3", "c"),
            },
            CanonicalChange::SetBody {
                message_id: "m1".into(),
                expected_body: "a".into(),
                body: "edited".into(),
                updated_at: "2026-12-07T01:00:00Z".into(),
            },
            CanonicalChange::RemoveMessage {
                message_id: "m2".into(),
            },
            CanonicalChange::Resolve {
                thread_id: "t1".into(),
            },
        ];
        assert_eq!(apply_changes(&mut current, &changes), 4);
        let ids: Vec<_> = current.threads[0]
            .messages
            .iter()
            .map(|m| m.id.as_str())
            .collect();
        assert_eq!(ids, ["m1", "m3"]);
        assert_eq!(current.threads[0].messages[0].body, "edited");
        assert_eq!(current.threads[0].state, ThreadState::Resolved);
        let bytes = crate::protocol::json_format::to_pretty_bytes(&current).unwrap();
        assert!(matches!(
            parse_doc::<ThreadsDoc>(bytes),
            ReadOutcome::Valid { .. }
        ));
    }

    #[test]
    fn invalid_changes_are_found_individually() {
        let changes = [
            CanonicalChange::SetBody {
                message_id: "m1".into(),
                expected_body: "a".into(),
                body: "fine".into(),
                updated_at: "2026-12-07T01:00:00Z".into(),
            },
            CanonicalChange::SetBody {
                message_id: "m2".into(),
                expected_body: "b".into(),
                body: "   ".into(),
                updated_at: "2026-12-07T01:00:00Z".into(),
            },
        ];
        assert_eq!(find_invalid_changes(&doc(), &changes), vec![1]);
    }
}

//! Apply one tick's canonical changes under the protocol lock.
//!
//! The write uses a fresh read and skips changes that no longer apply.

use std::path::Path;

use super::apply::apply_changes;
use super::reconcile::CanonicalChange;
use crate::protocol::lock::LockOptions;
use crate::protocol::store::{StoreError, update_doc};
use crate::protocol::threads::ThreadsDoc;

/// Apply `changes` under `threads.lock`. Returns the document and file bytes
/// after the write.
pub fn apply_under_lock(
    path: &Path,
    options: &LockOptions,
    changes: &[CanonicalChange],
) -> Result<(ThreadsDoc, Vec<u8>), StoreError> {
    let written = update_doc::<ThreadsDoc, ThreadsDoc>(path, options, |fresh| {
        apply_changes(fresh, changes);
        fresh.clone()
    })?;
    Ok((written.result, written.bytes))
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;
    use crate::protocol::store::{ReadOutcome, read_doc, update_doc};
    use crate::protocol::threads::{
        Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState,
    };

    fn thread(id: &str) -> Thread {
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
            messages: vec![Message {
                id: format!("{id}-m"),
                author: "jp".into(),
                author_role: AuthorRole::Human,
                body: "b".into(),
                created_at: "2026-12-07T00:00:00Z".into(),
                updated_at: "2026-12-07T00:00:00Z".into(),
            }],
        }
    }

    fn quick() -> LockOptions {
        LockOptions {
            timeout: Duration::from_millis(200),
            stale_after: Duration::from_secs(30),
        }
    }

    #[test]
    fn an_external_write_between_read_and_lock_is_kept() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.json");
        update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| doc.threads.push(thread("a"))).unwrap();
        // The tick planned against a read that held only "a".
        let planned = [CanonicalChange::AdoptThread(thread("b"))];
        // A skill writes "c" before the tick takes the lock.
        update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| doc.threads.push(thread("c"))).unwrap();
        let (after, _) = apply_under_lock(&path, &quick(), &planned).unwrap();
        let ids: Vec<_> = after.threads.iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids, ["a", "c", "b"]);
        let ReadOutcome::Valid { doc, .. } = read_doc::<ThreadsDoc>(&path) else {
            panic!()
        };
        assert_eq!(doc, after);
    }

    #[test]
    fn an_append_to_a_thread_the_fresh_read_lacks_is_deferred() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.json");
        update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| doc.threads.push(thread("a"))).unwrap();
        let planned = [CanonicalChange::AppendMessage {
            thread_id: "deleted-meanwhile".into(),
            message: thread("x").messages[0].clone(),
        }];
        let (after, _) = apply_under_lock(&path, &quick(), &planned).unwrap();
        assert_eq!(after.threads.len(), 1);
        assert!(after.thread("deleted-meanwhile").is_none());
    }

    #[test]
    fn a_newer_external_edit_on_the_same_message_survives_lock_acquisition() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.json");
        let edit = CanonicalChange::SetBody {
            message_id: "a-m".into(),
            expected_body: "b".into(),
            body: "browser edit".into(),
            updated_at: "2026-12-07T00:05:00Z".into(),
        };
        let mut external = thread("a");
        external.messages[0].body = "external edit".into();
        external.messages[0].updated_at = "2026-12-07T00:10:00Z".into();
        update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| {
            doc.threads.push(external.clone());
        })
        .unwrap();
        let (after, _) = apply_under_lock(&path, &quick(), &[edit]).unwrap();
        assert_eq!(after.threads, [external]);
    }
}

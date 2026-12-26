//! Thread views used to reconcile canonical and difit state.
//!
//! The views exclude PR comments and unplaceable file and diff threads.

use std::collections::{BTreeMap, HashSet};
use std::hash::BuildHasher;

use serde_json::Value;

use super::difit_shape::{message_id, messages, root_message_id, thread_id};
use crate::protocol::threads::ThreadsDoc;

/// One message as the reconcile compares it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ViewMessage {
    /// Message id.
    pub id: String,
    /// Body.
    pub body: String,
    /// Whether both copies had the same body when this baseline was recorded.
    pub agreed_body: bool,
    /// `updatedAt`, compared as a string the way difit's own merge does.
    pub updated_at: String,
}

/// A thread's messages in order.
pub type ViewThread = Vec<ViewMessage>;

/// Threads by id.
pub type View = BTreeMap<String, ViewThread>;

/// Open canonical threads, minus `excluded`.
#[must_use]
pub fn canonical_view<S: BuildHasher>(doc: &ThreadsDoc, excluded: &HashSet<String, S>) -> View {
    doc.threads
        .iter()
        .filter(|thread| thread.is_open() && !excluded.contains(&thread.id))
        .map(|thread| {
            let messages = thread
                .messages
                .iter()
                .map(|message| ViewMessage {
                    id: message.id.clone(),
                    body: message.body.clone(),
                    agreed_body: true,
                    updated_at: message.updated_at.clone(),
                })
                .collect();
            (thread.id.clone(), messages)
        })
        .collect()
}

/// difit's threads without PR-only threads, PR messages, or `excluded` threads.
#[must_use]
pub fn difit_view<S: BuildHasher>(
    threads: &[Value],
    hidden: &dyn Fn(&str) -> bool,
    excluded: &HashSet<String, S>,
) -> View {
    threads
        .iter()
        .filter_map(|thread| {
            let id = thread_id(thread)?;
            if root_message_id(thread).is_none_or(hidden) || excluded.contains(id) {
                return None;
            }
            let kept = messages(thread)
                .iter()
                .filter_map(|message| {
                    let message_id = message_id(message).filter(|id| !hidden(id))?;
                    Some(ViewMessage {
                        id: message_id.to_owned(),
                        body: message["body"].as_str().unwrap_or_default().to_owned(),
                        agreed_body: true,
                        updated_at: message["updatedAt"].as_str().unwrap_or_default().to_owned(),
                    })
                })
                .collect();
            Some((id.to_owned(), kept))
        })
        .collect()
}

/// The message with `id` in `thread`.
#[must_use]
pub fn find<'a>(thread: &'a [ViewMessage], id: &str) -> Option<&'a ViewMessage> {
    thread.iter().find(|message| message.id == id)
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use serde_json::json;

    use super::*;

    #[test]
    fn difit_view_hides_pr_threads_pr_messages_and_excluded_threads() {
        let threads = vec![
            json!({"id": "gh-1", "messages": [{"id": "gh-1", "body": "pr"}]}),
            json!({"id": "thr-1", "messages": [{"id": "m1", "body": "a", "updatedAt": "t"},
                                               {"id": "pr-1", "body": "pr"}]}),
            json!({"id": "thr-file", "messages": [{"id": "mf", "body": "f"}]}),
        ];
        let hidden = |id: &str| id == "gh-1" || id == "pr-1";
        let excluded: HashSet<String> = ["thr-file".to_owned()].into();
        let view = difit_view(&threads, &hidden, &excluded);
        assert_eq!(view.keys().collect::<Vec<_>>(), ["thr-1"]);
        assert_eq!(
            view["thr-1"],
            vec![ViewMessage {
                id: "m1".into(),
                body: "a".into(),
                agreed_body: true,
                updated_at: "t".into()
            }]
        );
    }
}

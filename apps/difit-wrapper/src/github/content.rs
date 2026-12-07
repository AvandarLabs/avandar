//! PR comment content kept in the private `github.json`: PR-only threads in
//! difit's server shape, and PR messages that sit inside a local thread,
//! linked by the local thread id.
//!
//! The record is refreshed from each difit snapshot
//! and projected back into difit when a new comment session is seeded, so PR
//! comments survive a relaunch without ever entering `threads.json`.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::bridge::difit_shape::{message_id, messages, root_message_id, thread_id};
use crate::protocol::timestamp::chronological_key;

/// Everything PR-bound that difit holds.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrContent {
    /// PR-only threads (root message is a PR comment), PR messages only.
    #[serde(default)]
    pub threads: Vec<Value>,
    /// PR messages inside local threads.
    #[serde(default)]
    pub local_replies: Vec<LocalReply>,
}

/// One PR message inside a local thread.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalReply {
    /// The local (canonical) thread id.
    pub local_thread_id: String,
    /// The message in difit's server shape.
    pub message: Value,
}

/// The PR content in `threads`, where `is_pr` says which message ids are PR
/// comments.
#[must_use]
pub fn content_from_snapshot(threads: &[Value], is_pr: impl Fn(&str) -> bool) -> PrContent {
    let mut content = PrContent::default();
    for thread in threads {
        let Some(local_thread_id) = thread_id(thread) else {
            continue;
        };
        let pr_messages: Vec<Value> = messages(thread)
            .iter()
            .filter(|message| message_id(message).is_some_and(&is_pr))
            .cloned()
            .collect();
        if root_message_id(thread).is_some_and(&is_pr) {
            let mut kept = thread.clone();
            kept["messages"] = Value::Array(pr_messages);
            content.threads.push(kept);
            continue;
        }
        content
            .local_replies
            .extend(pr_messages.into_iter().map(|message| LocalReply {
                local_thread_id: local_thread_id.to_owned(),
                message,
            }));
    }
    content
}

/// The PR messages stored for local thread `local_thread_id`, in stored order.
#[must_use]
pub fn replies_for<'a>(content: &'a PrContent, local_thread_id: &str) -> Vec<&'a Value> {
    content
        .local_replies
        .iter()
        .filter(|reply| reply.local_thread_id == local_thread_id)
        .map(|reply| &reply.message)
        .collect()
}

/// Private content wins a tie. A newer browser edit remains eligible to sync.
pub(crate) fn prefers_stored_message(browser: &Value, stored: &Value) -> bool {
    let browser_time = browser["updatedAt"].as_str().and_then(chronological_key);
    let stored_time = stored["updatedAt"].as_str().and_then(chronological_key);
    browser_time <= stored_time
}

pub(crate) fn private_message_ids(content: &PrContent) -> std::collections::HashSet<&str> {
    content
        .threads
        .iter()
        .flat_map(messages)
        .chain(content.local_replies.iter().map(|reply| &reply.message))
        .filter_map(message_id)
        .collect()
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use serde_json::json;

    use super::*;

    fn snapshot_threads() -> Vec<Value> {
        vec![
            json!({"id": "gh-root", "filePath": "a.rs", "position": {"side": "new", "line": 1},
                   "messages": [{"id": "gh-root", "body": "pr", "author": "User"},
                                {"id": "gh-reply", "body": "bot", "author": "bot[bot]"}]}),
            json!({"id": "thr-1", "filePath": "b.rs", "position": {"side": "new", "line": 2},
                   "messages": [{"id": "msg-1", "body": "local", "author": "User"},
                                {"id": "pr-in-local", "body": "to the PR", "author": "User",
                                 "createdAt": "2026-12-07T00:02:00Z"}]}),
        ]
    }

    #[test]
    fn splits_pr_threads_from_pr_replies_inside_local_threads() {
        let pr_ids: HashSet<&str> = ["gh-root", "gh-reply", "pr-in-local"].into();
        let content = content_from_snapshot(&snapshot_threads(), |id| pr_ids.contains(id));
        assert_eq!(content.threads.len(), 1);
        assert_eq!(content.threads[0]["id"], "gh-root");
        assert_eq!(content.threads[0]["messages"].as_array().unwrap().len(), 2);
        assert_eq!(content.local_replies.len(), 1);
        assert_eq!(content.local_replies[0].local_thread_id, "thr-1");
        assert_eq!(content.local_replies[0].message["id"], "pr-in-local");
        assert_eq!(replies_for(&content, "thr-1").len(), 1);
        assert!(replies_for(&content, "thr-2").is_empty());
    }

    #[test]
    fn local_messages_never_enter_the_content() {
        let content = content_from_snapshot(&snapshot_threads(), |_| false);
        assert_eq!(content, PrContent::default());
    }
}

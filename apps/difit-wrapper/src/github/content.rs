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

/// Merge a cached private reply while preserving a newer browser edit.
pub(crate) fn merge_private_reply(
    messages: &mut Vec<Value>,
    stored: &Value,
    include_missing: bool,
) {
    if let Some(current) = messages
        .iter_mut()
        .find(|message| message_id(message) == message_id(stored))
    {
        if prefers_stored_message(current, stored) {
            *current = stored.clone();
        }
    } else if include_missing {
        messages.push(stored.clone());
    }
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

/// A tagged creation retry no longer matches its private record.
#[derive(Debug)]
pub(crate) struct StaleDraft;

impl std::fmt::Display for StaleDraft {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("the PR draft has changed since this save")
    }
}

impl std::error::Error for StaleDraft {}

impl super::registry::SharedRegistry {
    /// Save newly submitted PR draft content before forwarding it to difit.
    pub(crate) fn save_pending_drafts(
        &self,
        ids: &[String],
        posted: &[Value],
        held: &[Value],
    ) -> anyhow::Result<()> {
        self.write_private_state(
            |registry, session| {
                let fresh = fresh_draft_ids(registry, session, ids, posted, held)?;
                registry.mark_pr_ids_pending(&fresh);
                let selected = |id: &str| fresh.iter().any(|key| key == id);
                let proposed = content_from_snapshot(posted, |id| registry.holds_pr_id(id));
                let current = content_from_snapshot(held, |id| registry.holds_pr_id(id));
                registry.content.stage_drafts(proposed, &current, selected);
                Ok(())
            },
            |session| session.draft_save_revision += 1,
        )
    }
}

fn fresh_draft_ids(
    registry: &super::registry::Registry,
    session: &super::session::Session,
    ids: &[String],
    posted: &[Value],
    held: &[Value],
) -> Result<Vec<String>, StaleDraft> {
    let mut fresh = Vec::new();
    for id in ids {
        if session.tombstones.contains(id) || removal_pending(registry, id) {
            return Err(StaleDraft);
        }
        let submitted = find_draft_in_threads(posted, id).ok_or(StaleDraft)?;
        let cached = registry.content.draft_snapshot(id);
        let current = find_draft_in_threads(held, id);
        let registered = registry.holds_pr_id(id);
        if !registered && cached.is_none() && current.is_none() {
            fresh.push(id.clone());
        } else if !registered
            || (cached.is_none() && current.is_none())
            || cached.is_some_and(|cached| !draft_matches(submitted, cached))
            || current.is_some_and(|current| !draft_matches(submitted, current))
        {
            return Err(StaleDraft);
        }
    }
    Ok(fresh)
}

fn removal_pending(registry: &super::registry::Registry, id: &str) -> bool {
    registry
        .projected_entry(id)
        .is_some_and(|entry| entry.removal.is_some())
        || registry
            .pending_pull_removals
            .values()
            .flatten()
            .any(|removed| removed == id)
}

fn find_draft_in_threads<'a>(threads: &'a [Value], id: &str) -> Option<(&'a str, &'a Value)> {
    threads.iter().find_map(|thread| {
        let parent = thread_id(thread)?;
        let message = messages(thread)
            .iter()
            .find(|message| message_id(message) == Some(id))?;
        Some((parent, message))
    })
}

fn draft_matches(submitted: (&str, &Value), stored: (&str, &Value)) -> bool {
    submitted.0 == stored.0
        && ["body", "author", "createdAt", "updatedAt"]
            .iter()
            .all(|field| submitted.1[*field] == stored.1[*field])
}

impl PrContent {
    fn draft_snapshot(&self, id: &str) -> Option<(&str, &Value)> {
        find_draft_in_threads(&self.threads, id).or_else(|| {
            self.local_replies.iter().find_map(|reply| {
                (message_id(&reply.message) == Some(id))
                    .then_some((reply.local_thread_id.as_str(), &reply.message))
            })
        })
    }

    fn stage_drafts(&mut self, proposed: Self, current: &Self, is_selected: impl Fn(&str) -> bool) {
        for thread in proposed.threads {
            let drafts: Vec<_> = messages(&thread)
                .iter()
                .filter(|message| message_id(message).is_some_and(&is_selected))
                .cloned()
                .collect();
            if drafts.is_empty() {
                continue;
            }
            self.stage_thread_drafts(thread, current, drafts);
        }
        for reply in proposed
            .local_replies
            .into_iter()
            .filter(|reply| message_id(&reply.message).is_some_and(&is_selected))
        {
            self.local_replies
                .retain(|existing| message_id(&existing.message) != message_id(&reply.message));
            self.local_replies.push(reply);
        }
    }

    fn stage_thread_drafts(&mut self, thread: Value, current: &Self, drafts: Vec<Value>) {
        let existing = self
            .threads
            .iter_mut()
            .find(|cached| thread_id(cached) == thread_id(&thread));
        if let Some(existing) = existing {
            merge_draft_messages(existing, drafts);
        } else {
            let mut seed = current
                .threads
                .iter()
                .find(|held| thread_id(held) == thread_id(&thread))
                .cloned()
                .unwrap_or_else(|| {
                    let root = messages(&thread).first().cloned();
                    let mut seed = thread;
                    seed["messages"] = Value::Array(root.into_iter().collect());
                    seed
                });
            merge_draft_messages(&mut seed, drafts);
            self.threads.push(seed);
        }
    }
}

fn merge_draft_messages(thread: &mut Value, drafts: Vec<Value>) {
    let Some(messages) = thread["messages"].as_array_mut() else {
        return;
    };
    for draft in drafts {
        if let Some(existing) = messages
            .iter_mut()
            .find(|held| message_id(held) == message_id(&draft))
        {
            *existing = draft;
        } else {
            messages.push(draft);
        }
    }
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

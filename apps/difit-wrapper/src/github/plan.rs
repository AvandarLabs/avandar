//! Pure push planning: compare difit's live comments with the registry and
//! decide which GitHub calls make the PR match what the reviewer did in dif.
//!
//! New PR comments go into the reviewer's pending review as drafts (GitHub's
//! "Start a review"); they become visible when the review is submitted. An edit
//! is mirrored. A single message deleted in difit is deleted on GitHub. A whole
//! thread removed in difit (its "Resolve") resolves the GitHub conversation
//! when it is published, and deletes it while it is still a draft.
//!
//! Removals only count when the previous snapshot still held the comment, so a
//! snapshot that is merely incomplete (difit restarting, a stale read) never
//! changes anything on GitHub. A removal GitHub could not be told about is
//! queued on the comment and planned again on every pass until it goes through.

use std::collections::{HashMap, HashSet};

use crate::difit::imports::{ServerMessage, ServerThread, Snapshot};

use super::anchor::{NewComment, new_comment};
use super::registry::{Registry, Removal, SyncStatus, SyncedComment};

/// One GitHub call (or local bookkeeping step) the push pass should make.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SyncAction {
    /// Open a new draft thread in the pending review.
    AddThread {
        message_id: String,
        comment: NewComment,
    },
    /// Add a draft reply to an existing GitHub thread.
    AddReply {
        message_id: String,
        thread_id: String,
        body: String,
    },
    /// Mirror an edited body.
    Update {
        message_id: String,
        node_id: String,
        body: String,
        updated_at: Option<String>,
    },
    /// Delete a comment (a deleted message, or a draft whose thread was removed).
    Delete { message_id: String, node_id: String },
    /// Resolve a published conversation whose thread was removed in difit.
    Resolve {
        message_id: String,
        thread_id: String,
    },
    /// Drop an entry with nothing left to do on GitHub.
    Forget { message_id: String },
    /// Record a comment that can never be posted as it stands.
    Reject {
        message_id: String,
        body: String,
        reason: String,
    },
}

/// What the previous snapshot held: every message id and the difit thread it
/// was in.
#[derive(Debug, Clone, Default)]
pub struct Previous {
    thread_of: HashMap<String, String>,
}

impl Previous {
    /// Record `snapshot` for the next pass.
    #[must_use]
    pub fn from_snapshot(snapshot: &Snapshot) -> Self {
        let thread_of = snapshot
            .threads
            .iter()
            .flat_map(|thread| {
                let thread_id = thread.id.clone().unwrap_or_default();
                thread
                    .messages
                    .iter()
                    .filter_map(move |message| Some((message.id.clone()?, thread_id.clone())))
            })
            .collect();
        Self { thread_of }
    }

    fn held(&self, id: &str) -> bool {
        self.thread_of.contains_key(id)
    }

    /// Omitted local projections do not represent deletions on GitHub.
    pub fn exclude_threads(&mut self, threads: &HashSet<String>) {
        self.thread_of.retain(|_, thread| !threads.contains(thread));
    }

    /// Omit messages a GitHub pull may already have removed from difit.
    pub(super) fn exclude_messages<'a>(&mut self, messages: impl Iterator<Item = &'a String>) {
        for id in messages {
            self.thread_of.remove(id);
        }
    }

    /// Record restored threads before observing later browser deletions.
    pub fn note_restorations(&mut self, snapshot: &Snapshot) {
        self.thread_of
            .extend(Self::from_snapshot(snapshot).thread_of);
    }
}

/// The actions that bring the PR in line with `snapshot`.
#[must_use]
pub fn plan(snapshot: &Snapshot, previous: &Previous, registry: &Registry) -> Vec<SyncAction> {
    let live_messages = message_ids(snapshot);
    let live_threads: HashSet<&str> = snapshot
        .threads
        .iter()
        .filter_map(|t| t.id.as_deref())
        .collect();
    let removals = registry
        .pull_entries()
        .filter(|(id, entry)| {
            entry.removal.is_some() || (!live_messages.contains(*id) && previous.held(id))
        })
        .map(|(id, entry)| {
            if let Some(queued) = entry.removal {
                return queued_removal(id, entry, queued);
            }
            let thread_removed = previous
                .thread_of
                .get(id)
                .is_none_or(|thread| !live_threads.contains(thread.as_str()));
            removal(id, entry, thread_removed)
        });
    snapshot
        .threads
        .iter()
        .flat_map(|thread| plan_thread(thread, registry))
        .chain(removals)
        .collect()
}

/// Hold changes to messages whose GitHub-origin removal is still uncertain.
pub(super) fn plan_with_pending_removals(
    snapshot: &Snapshot,
    previous: &Previous,
    registry: &Registry,
) -> Vec<SyncAction> {
    let pending = registry.pending_pull_removals.values().flatten();
    let mut previous = previous.clone();
    previous.exclude_messages(pending.clone());
    let pending: HashSet<_> = pending.collect();
    let mut actions = plan(snapshot, &previous, registry);
    actions.retain(|action| match action {
        SyncAction::AddThread { message_id, .. }
        | SyncAction::AddReply { message_id, .. }
        | SyncAction::Update { message_id, .. }
        | SyncAction::Reject { message_id, .. } => !pending.contains(message_id),
        _ => true,
    });
    actions
}

/// What to do on GitHub for a comment that is gone from difit.
fn removal(id: &str, entry: &SyncedComment, thread_removed: bool) -> SyncAction {
    let message_id = id.to_owned();
    let forget = || SyncAction::Forget {
        message_id: id.to_owned(),
    };
    let Some(node_id) = entry.node_id.clone() else {
        return forget();
    };
    match (entry.status, thread_removed, entry.root, &entry.thread_id) {
        (SyncStatus::Published, true, true, Some(thread_id)) => SyncAction::Resolve {
            message_id,
            thread_id: thread_id.clone(),
        },
        (SyncStatus::Draft, _, _, _) | (SyncStatus::Published, false, _, _) => SyncAction::Delete {
            message_id,
            node_id,
        },
        _ => forget(),
    }
}

/// The call for a removal queued while GitHub could not be reached.
fn queued_removal(id: &str, entry: &SyncedComment, queued: Removal) -> SyncAction {
    let message_id = id.to_owned();
    match (queued, &entry.node_id, &entry.thread_id) {
        (Removal::Delete, Some(node_id), _) => SyncAction::Delete {
            message_id,
            node_id: node_id.clone(),
        },
        (Removal::Resolve, _, Some(thread_id)) => SyncAction::Resolve {
            message_id,
            thread_id: thread_id.clone(),
        },
        _ => SyncAction::Forget { message_id },
    }
}

/// Every message id in a snapshot.
#[must_use]
pub fn message_ids(snapshot: &Snapshot) -> HashSet<String> {
    snapshot
        .threads
        .iter()
        .flat_map(|thread| thread.messages.iter().filter_map(|m| m.id.clone()))
        .collect()
}

fn plan_thread(thread: &ServerThread, registry: &Registry) -> Vec<SyncAction> {
    let root = thread
        .messages
        .first()
        .and_then(|m| m.id.as_deref())
        .and_then(|id| registry.projected_entry(id));
    thread
        .messages
        .iter()
        .enumerate()
        .filter_map(|(idx, message)| {
            let id = message.id.as_deref()?;
            let entry = registry.projected_entry(id)?;
            if entry.removal.is_some() {
                return None;
            }
            let parent = if idx == 0 { None } else { root };
            plan_message(thread, id, message, entry, parent, registry)
        })
        .collect()
}

fn plan_message(
    thread: &ServerThread,
    id: &str,
    message: &ServerMessage,
    entry: &SyncedComment,
    parent: Option<&SyncedComment>,
    registry: &Registry,
) -> Option<SyncAction> {
    let body = &message.body;
    match entry.status {
        SyncStatus::Draft | SyncStatus::Published => {
            let node_id = entry.node_id.clone()?;
            (!registry.is_agreed_body(id, entry, message) && !registry.is_pull_body(id, message))
                .then(|| SyncAction::Update {
                    message_id: id.to_owned(),
                    node_id,
                    body: body.clone(),
                    updated_at: message.updated_at.clone(),
                })
        }
        SyncStatus::Failed if entry.body.as_deref() == Some(body) => None,
        SyncStatus::Pending | SyncStatus::Failed => post_action(thread, id, body, parent),
    }
}

/// How to post a comment for the first time: a reply when its thread's root is
/// already on GitHub, otherwise a new thread at the difit thread's position. A
/// reply whose root is still being posted waits for the next pass.
fn post_action(
    thread: &ServerThread,
    id: &str,
    body: &str,
    parent: Option<&SyncedComment>,
) -> Option<SyncAction> {
    if let Some(parent) = parent {
        match (parent.is_on_github(), &parent.thread_id, parent.status) {
            (true, Some(thread_id), _) => {
                return Some(SyncAction::AddReply {
                    message_id: id.to_owned(),
                    thread_id: thread_id.clone(),
                    body: body.to_owned(),
                });
            }
            (_, _, SyncStatus::Pending) => return None,
            _ => {}
        }
    }
    Some(match new_comment(thread, body) {
        Ok(comment) => SyncAction::AddThread {
            message_id: id.to_owned(),
            comment,
        },
        Err(reason) => SyncAction::Reject {
            message_id: id.to_owned(),
            body: body.to_owned(),
            reason,
        },
    })
}

#[cfg(test)]
#[path = "plan_tests.rs"]
mod tests;

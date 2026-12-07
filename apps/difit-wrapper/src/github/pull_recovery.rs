//! Restore private difit projections when GitHub cancels a removal.

use std::borrow::Cow;
use std::collections::{BTreeMap, HashMap, HashSet};

use serde_json::{Value, json};

use super::content::{PrContent, content_from_snapshot, prefers_stored_message};
use super::graphql::{RemoteComment, RemoteState};
use super::plan::message_ids;
use super::pull::{PullPlan, record_projected_body};
use super::registry::Registry;
use crate::bridge::difit_shape::{message_id, messages, root_message_id, thread_id};
use crate::difit::editor::DifitEdit;
use crate::difit::imports::{ServerMessage, Snapshot};

pub(super) fn restore_reopened_comments(
    plan: &mut PullPlan,
    pending: &BTreeMap<String, Vec<String>>,
    registry: &Registry,
    remote: &RemoteState,
    snapshot: &Snapshot,
) {
    if pending.is_empty() {
        return;
    }
    let reopened = open_comments_by_message_id(registry, remote);
    let recovering: HashSet<_> = pending
        .iter()
        .filter(|(id, _)| {
            reopened.contains_key(id.as_str()) && !plan.removal_groups.contains_key(*id)
        })
        .flat_map(|(id, group)| {
            plan.reopened_removals.insert(id.clone());
            group.iter().map(String::as_str)
        })
        .collect();
    let (live_threads, live_messages) = projected_members(snapshot, &plan.edits);
    let missing = |id: &str| recovering.contains(id) && !live_messages.contains(id);
    let mut restore = Restore {
        plan,
        registry,
        reopened,
        missing: &missing,
    };
    for thread in &registry.content.threads {
        restore.thread(thread, &live_threads);
    }
    for reply in &registry.content.local_replies {
        if live_threads.contains(&reply.local_thread_id) {
            restore.reply(&reply.local_thread_id, &reply.message);
        }
    }
}

pub(super) fn recover_held_values<'a>(
    snapshot: &'a Snapshot,
    registry: &Registry,
    remote: &RemoteState,
) -> (Cow<'a, Snapshot>, Vec<DifitEdit>) {
    if registry.pending_pull_removals.is_empty() {
        return (Cow::Borrowed(snapshot), Vec::new());
    }
    let open = open_comments_by_message_id(registry, remote);
    let eligible: HashSet<_> = registry
        .pending_pull_removals
        .iter()
        .filter(|(id, _)| open.contains_key(id.as_str()))
        .flat_map(|(_, members)| members.iter().map(String::as_str))
        .collect();
    let private: HashMap<_, _> = registry
        .content
        .threads
        .iter()
        .flat_map(messages)
        .chain(
            registry
                .content
                .local_replies
                .iter()
                .map(|reply| &reply.message),
        )
        .filter_map(|message| Some((message_id(message)?, message)))
        .filter(|(id, _)| eligible.contains(id))
        .collect();
    let mut reconciled = snapshot.clone();
    let edits = reconciled
        .threads
        .iter_mut()
        .flat_map(|thread| &mut thread.messages)
        .filter_map(|message| recover_held_message(message, &private, registry))
        .collect();
    (Cow::Owned(reconciled), edits)
}

fn recover_held_message(
    observed: &mut ServerMessage,
    private: &HashMap<&str, &Value>,
    registry: &Registry,
) -> Option<DifitEdit> {
    let id = observed.id.as_deref()?;
    let cached = private.get(id)?;
    let (body, updated_at) = cached["body"].as_str().zip(cached["updatedAt"].as_str())?;
    if registry
        .projected_entry(id)
        .is_none_or(|entry| entry.removal.is_some())
        || (observed.body.as_str(), observed.updated_at.as_deref()) == (body, Some(updated_at))
        || !prefers_stored_message(&json!({"updatedAt": observed.updated_at}), cached)
    {
        return None;
    }
    observed.body = body.to_owned();
    observed.updated_at = Some(updated_at.to_owned());
    Some(DifitEdit::SetBody {
        message_id: id.to_owned(),
        body: body.to_owned(),
        updated_at: updated_at.to_owned(),
    })
}

pub(super) fn append_held_repairs(plan: &mut PullPlan, repairs: Vec<DifitEdit>) {
    let remote_replacements: HashSet<_> = plan
        .edits
        .iter()
        .filter_map(|edit| match edit {
            DifitEdit::SetBody { message_id, .. } => Some(message_id.clone()),
            _ => None,
        })
        .collect();
    plan.edits.extend(repairs.into_iter().filter(|edit| {
        matches!(edit, DifitEdit::SetBody { message_id, .. }
            if !remote_replacements.contains(message_id) && !plan.removed.contains(message_id))
    }));
}

fn open_comments_by_message_id<'a>(
    registry: &'a Registry,
    remote: &'a RemoteState,
) -> HashMap<&'a str, &'a RemoteComment> {
    let message_by_node: HashMap<_, _> = registry
        .pull_entries()
        .filter_map(|(id, entry)| Some((entry.node_id.as_deref()?, id.as_str())))
        .collect();
    remote
        .threads
        .iter()
        .filter(|thread| !thread.resolved)
        .flat_map(|thread| &thread.comments)
        .filter_map(|comment| Some((*message_by_node.get(comment.node_id.as_str())?, comment)))
        .collect()
}

fn projected_members(
    snapshot: &Snapshot,
    edits: &[DifitEdit],
) -> (HashSet<String>, HashSet<String>) {
    let mut live_threads: HashSet<_> = snapshot
        .threads
        .iter()
        .filter_map(|thread| thread.id.clone())
        .collect();
    let mut live_messages = message_ids(snapshot);
    for edit in edits {
        match edit {
            DifitEdit::AddThread(thread) => {
                live_threads.extend(thread_id(thread).map(str::to_owned));
                live_messages.extend(
                    messages(thread)
                        .iter()
                        .filter_map(message_id)
                        .map(str::to_owned),
                );
            }
            DifitEdit::AddMessage { message, .. } => {
                live_messages.extend(message_id(message).map(str::to_owned));
            }
            _ => {}
        }
    }
    (live_threads, live_messages)
}

struct Restore<'a> {
    plan: &'a mut PullPlan,
    registry: &'a Registry,
    reopened: HashMap<&'a str, &'a RemoteComment>,
    missing: &'a dyn Fn(&str) -> bool,
}

impl Restore<'_> {
    fn thread(&mut self, thread: &Value, live_threads: &HashSet<String>) {
        let Some(id) = thread_id(thread) else {
            return;
        };
        if live_threads.contains(id) {
            for message in messages(thread) {
                self.reply(id, message);
            }
        } else if root_message_id(thread).is_some_and(self.missing) {
            let restored: Vec<_> = messages(thread)
                .iter()
                .filter_map(|message| self.message(message))
                .collect();
            if let Some(first) = restored.first()
                && message_id(first) == root_message_id(thread)
            {
                let mut thread = thread.clone();
                thread["messages"] = Value::Array(restored);
                self.plan.edits.push(DifitEdit::AddThread(thread));
            }
        }
    }

    fn reply(&mut self, thread_id: &str, message: &Value) {
        if let Some(message) = self.message(message) {
            self.plan.edits.push(DifitEdit::AddMessage {
                thread_id: thread_id.to_owned(),
                message,
            });
        }
    }

    fn message(&mut self, cached: &Value) -> Option<Value> {
        let id = message_id(cached).filter(|id| (self.missing)(id))?;
        let entry = self.registry.projected_entry(id)?;
        if entry.removal.is_some() || self.plan.removed.iter().any(|removed| removed == id) {
            return None;
        }
        let mut message = cached.clone();
        if let Some(remote) = self.reopened.get(id)
            && let Ok(held) = serde_json::from_value::<ServerMessage>(cached.clone())
            && (self.registry.is_agreed_body(id, entry, &held)
                || self.registry.is_pull_body(id, &held))
            && held.body != remote.body
        {
            message["body"] = json!(remote.body);
            message["updatedAt"] = json!(remote.updated_at);
            self.plan
                .recovered_baselines
                .insert(id.to_owned(), (held.body, held.updated_at));
            record_projected_body(self.plan, id, remote);
            if let Some((_, updated)) = self
                .plan
                .upserts
                .iter_mut()
                .rev()
                .find(|(key, _)| key == id)
            {
                updated.body = Some(remote.body.clone());
            } else {
                let mut updated = entry.clone();
                updated.body = Some(remote.body.clone());
                self.plan.upserts.push((id.to_owned(), updated));
            }
        }
        Some(message)
    }
}

/// Journal fresh private content that a remote removal can take out of difit.
pub(super) fn capture_removal_content(
    registry: &mut Registry,
    threads: &[Value],
    removed: &[String],
) {
    let fresh = content_from_snapshot(threads, |id| registry.holds_pr_id(id));
    let removed: HashSet<&str> = removed.iter().map(String::as_str).collect();
    let affected = |message: &Value| message_id(message).is_some_and(|id| removed.contains(id));
    for thread in fresh
        .threads
        .into_iter()
        .filter(|thread| messages(thread).iter().any(affected))
    {
        journal_pr_thread(&mut registry.content, thread, affected);
    }
    for reply in fresh
        .local_replies
        .into_iter()
        .filter(|reply| affected(&reply.message))
    {
        let stored = registry
            .content
            .local_replies
            .iter_mut()
            .find(|cached| message_id(&cached.message) == message_id(&reply.message));
        if let Some(stored) = stored {
            if !prefers_stored_message(&reply.message, &stored.message) {
                *stored = reply;
            }
        } else {
            registry.content.local_replies.push(reply);
        }
    }
}

fn journal_pr_thread(content: &mut PrContent, mut fresh: Value, affected: impl Fn(&Value) -> bool) {
    let Some(stored) = content
        .threads
        .iter_mut()
        .find(|cached| thread_id(cached) == thread_id(&fresh))
    else {
        content.threads.push(fresh);
        return;
    };
    if let Some(fresh_messages) = fresh["messages"].as_array_mut() {
        for cached in messages(stored).iter().filter(|message| affected(message)) {
            let current = fresh_messages
                .iter_mut()
                .find(|message| message_id(message) == message_id(cached));
            if let Some(current) = current {
                if prefers_stored_message(current, cached) {
                    *current = cached.clone();
                }
            } else {
                fresh_messages.push(cached.clone());
            }
        }
    }
    *stored = fresh;
}

#[cfg(test)]
#[path = "pull_recovery_tests.rs"]
mod tests;

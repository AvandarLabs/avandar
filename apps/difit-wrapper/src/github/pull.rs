//! Pure pull reconciliation: bring difit and the registry in line with what
//! is on the PR.
//!
//! Comments anyone added on GitHub (people, bots, or the reviewer on
//! github.com, including drafts in their pending review) are added to difit
//! under their author's login, and recorded as PR comments so they never reach
//! the LLM. Edits made on GitHub replace the local body unless the reviewer
//! has an unsent local edit of the same comment, which wins (the push pass
//! sends it). Comments deleted on GitHub, and threads resolved there, are
//! removed from difit.

use std::collections::{BTreeMap, HashMap, HashSet};

use serde_json::{Value, json};

use crate::difit::editor::DifitEdit;
use crate::difit::imports::{ServerMessage, Snapshot};

use super::anchor::Side;
use super::graphql::{RemoteComment, RemoteState, RemoteThread};
use super::registry::{Registry, SyncStatus, SyncedComment};

/// difit's default author, the only one whose comments difit lets you edit.
const EDITABLE_AUTHOR: &str = "User";

/// What a pull changes locally.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct PullPlan {
    /// Changes to difit's comments.
    pub edits: Vec<DifitEdit>,
    /// Registry entries to add or replace.
    pub upserts: Vec<(String, SyncedComment)>,
    /// Registry entries to drop.
    pub forgets: Vec<String>,
    /// Message ids removed from difit (so a stale browser save that brings one
    /// back is still kept from the LLM).
    pub removed: Vec<String>,
    /// The IDs each explicit remote-origin removal affects.
    pub(super) removal_groups: BTreeMap<String, Vec<String>>,
    pub(super) reopened_removals: HashSet<String>,
    /// Bodies and timestamps the planned save can write.
    pub(super) projected_bodies: BTreeMap<String, (String, String)>,
    /// Agreed values recovered for comments temporarily absent from difit.
    pub(super) recovered_baselines: BTreeMap<String, (String, Option<String>)>,
    /// Reservations settled by this pull if difit acknowledges the plan.
    pub(super) confirmed_bodies: HashSet<String>,
}

/// Where each difit message is: its thread, its index, and its body.
struct Local<'a> {
    messages: HashMap<&'a str, (&'a str, usize, &'a ServerMessage)>,
    threads: HashMap<&'a str, Vec<&'a str>>,
}

impl<'a> Local<'a> {
    fn new(snapshot: &'a Snapshot) -> Self {
        let messages = snapshot
            .threads
            .iter()
            .flat_map(|thread| {
                let thread_id = thread.id.as_deref().unwrap_or_default();
                thread
                    .messages
                    .iter()
                    .enumerate()
                    .filter_map(move |(idx, message)| {
                        let id = message.id.as_deref()?;
                        Some((id, (thread_id, idx, message)))
                    })
            })
            .collect();
        let threads = snapshot
            .threads
            .iter()
            .map(|thread| {
                let ids = thread
                    .messages
                    .iter()
                    .filter_map(|m| m.id.as_deref())
                    .collect();
                (thread.id.as_deref().unwrap_or_default(), ids)
            })
            .collect();
        Self { messages, threads }
    }
}

/// The local changes that mirror `remote`.
#[must_use]
pub fn reconcile(remote: &RemoteState, registry: &Registry, snapshot: &Snapshot) -> PullPlan {
    let local = Local::new(snapshot);
    let mut plan = PullPlan::default();
    for thread in &remote.threads {
        if thread.resolved {
            for comment in &thread.comments {
                let reserved = format!("gh:{}", comment.node_id);
                if let Some(id) = registry.message_for_node(&comment.node_id).or_else(|| {
                    registry
                        .pull_reservations
                        .contains_key(&reserved)
                        .then_some(reserved.as_str())
                }) {
                    remove(&local, registry, id, &mut plan);
                }
            }
        } else {
            reconcile_thread(thread, registry, &local, &mut plan);
        }
    }
    remove_deleted(remote, registry, &local, &mut plan);
    plan
}

fn reconcile_thread(
    thread: &RemoteThread,
    registry: &Registry,
    local: &Local,
    plan: &mut PullPlan,
) {
    let mut local_thread: Option<String> = None;
    for (index, comment) in thread.comments.iter().enumerate() {
        let reserved_id = format!("gh:{}", comment.node_id);
        if let Some((id, entry)) = projected_comment(comment, &reserved_id, local, registry) {
            if index == 0 {
                local_thread = local.messages.get(id).map(|(t, _, _)| (*t).to_owned());
            }
            reconcile_known(id, comment, entry, local, registry, plan);
            continue;
        }
        let id = reserved_id;
        let message = make_message_json_from_remote(&id, comment);
        if index == 0 {
            if !local.messages.contains_key(id.as_str()) {
                plan.edits
                    .push(DifitEdit::AddThread(make_thread_json_from_remote(
                        &id, thread, &message,
                    )));
            }
            local_thread = Some(id.clone());
        } else if let Some(thread_id) = &local_thread {
            plan.edits.push(DifitEdit::AddMessage {
                thread_id: thread_id.clone(),
                message,
            });
        } else {
            continue;
        }
        record_projected_body(plan, &id, comment);
        plan.upserts.push((
            id,
            make_synced_comment_from_remote(comment, thread, index == 0),
        ));
    }
}

fn projected_comment<'a>(
    comment: &RemoteComment,
    reserved_id: &'a str,
    local: &Local,
    registry: &'a Registry,
) -> Option<(&'a str, &'a SyncedComment)> {
    if let Some(id) = registry.message_for_node(&comment.node_id) {
        return Some((id, &registry.comments[id]));
    }
    local.messages.get(reserved_id)?;
    registry
        .pull_reservations
        .get(reserved_id)
        .map(|reservation| (reserved_id, &reservation.entry))
}

pub(super) fn record_projected_body(plan: &mut PullPlan, id: &str, comment: &RemoteComment) {
    plan.confirmed_bodies.insert(id.to_owned());
    plan.projected_bodies.insert(
        id.to_owned(),
        (comment.body.clone(), comment.updated_at.clone()),
    );
}

/// A comment both sides know: take GitHub's body unless the reviewer has an
/// unsent local edit, and note a draft that has since been submitted.
fn reconcile_known(
    id: &str,
    comment: &RemoteComment,
    entry: &SyncedComment,
    local: &Local,
    registry: &Registry,
    plan: &mut PullPlan,
) {
    let mut updated_entry = entry.clone();
    if entry.is_on_github() {
        updated_entry.status = make_sync_status_from_remote(comment);
    }
    let message = local.messages.get(id).map(|(_, _, message)| *message);
    let local_body = message.map(|message| message.body.as_str());
    let accepts_remote = message.is_some_and(|message| {
        registry.is_agreed_body(id, entry, message) || registry.is_pull_body(id, message)
    });
    if accepts_remote {
        if local_body != Some(comment.body.as_str()) {
            record_projected_body(plan, id, comment);
            plan.edits.push(DifitEdit::SetBody {
                message_id: id.to_owned(),
                body: comment.body.clone(),
                updated_at: comment.updated_at.clone(),
            });
        }
        updated_entry.body = Some(comment.body.clone());
    }
    let has_reservation = registry.pull_reservations.contains_key(id);
    if has_reservation && accepts_remote {
        plan.confirmed_bodies.insert(id.to_owned());
    }
    if updated_entry != *entry
        || (has_reservation && (accepts_remote || !registry.comments.contains_key(id)))
    {
        plan.upserts.push((id.to_owned(), updated_entry));
    }
}

/// Drop comments that are gone from GitHub. A thread whose comments did not
/// all fetch is left alone: a missing comment there proves nothing. A missing
/// draft only counts once the pending review itself is gone (discarded on
/// github.com): while it exists, a draft GitHub did not list is kept.
fn remove_deleted(remote: &RemoteState, registry: &Registry, local: &Local, plan: &mut PullPlan) {
    let present: HashSet<&str> = remote
        .threads
        .iter()
        .flat_map(|t| t.comments.iter().map(|c| c.node_id.as_str()))
        .collect();
    let partial: HashSet<&str> = remote
        .threads
        .iter()
        .filter(|t| !t.complete)
        .map(|t| t.node_id.as_str())
        .collect();
    for (id, entry) in registry.pull_entries() {
        let (Some(node), true) = (entry.node_id.as_deref(), entry.is_on_github()) else {
            continue;
        };
        let in_partial = entry
            .thread_id
            .as_deref()
            .is_some_and(|t| partial.contains(t));
        let draft_kept = entry.status == SyncStatus::Draft && remote.has_pending_review;
        if !present.contains(node) && !in_partial && !draft_kept {
            remove(local, registry, id, plan);
        }
    }
}

/// Remove `id` from difit and the registry. Removing a thread's first message
/// removes the whole difit thread, so every PR comment in it is forgotten too.
fn remove(local: &Local, registry: &Registry, id: &str, plan: &mut PullPlan) {
    let gone: Vec<String> = match local.messages.get(id) {
        Some((thread_id, 0, _)) => local.threads[thread_id]
            .iter()
            .map(|m| (*m).to_owned())
            .collect(),
        _ => vec![id.to_owned()],
    };
    if local.messages.contains_key(id) && !plan.removed.iter().any(|r| r == id) {
        plan.edits.push(DifitEdit::Remove {
            message_id: id.to_owned(),
        });
    }
    for gone_id in &gone {
        plan.note_removal(gone_id, registry);
    }
    plan.removal_groups.insert(id.to_owned(), gone);
}

impl PullPlan {
    pub(super) fn include_pending_removals(
        &mut self,
        pending: &BTreeMap<String, Vec<String>>,
        live: &HashSet<String>,
        registry: &Registry,
    ) {
        for (id, members) in pending {
            if let Some(group) = self.removal_groups.get_mut(id) {
                for member in members {
                    if !group.contains(member) {
                        group.push(member.clone());
                    }
                }
                for member in members {
                    if live.contains(member) && !self.removed.contains(member) {
                        self.edits.push(DifitEdit::Remove {
                            message_id: member.clone(),
                        });
                    }
                    self.note_removal(member, registry);
                }
            }
        }
    }

    fn note_removal(&mut self, id: &str, registry: &Registry) {
        if registry.holds_pr_id(id) && !self.forgets.iter().any(|gone| gone == id) {
            self.forgets.push(id.to_owned());
        }
        if !self.removed.iter().any(|gone| gone == id) {
            self.removed.push(id.to_owned());
        }
    }
}

/// A pending GitHub comment is a draft; any other is published.
const fn make_sync_status_from_remote(comment: &RemoteComment) -> SyncStatus {
    if comment.pending {
        SyncStatus::Draft
    } else {
        SyncStatus::Published
    }
}

fn make_synced_comment_from_remote(
    comment: &RemoteComment,
    thread: &RemoteThread,
    root: bool,
) -> SyncedComment {
    SyncedComment {
        status: make_sync_status_from_remote(comment),
        node_id: Some(comment.node_id.clone()),
        thread_id: Some(thread.node_id.clone()),
        root,
        url: Some(comment.url.clone()),
        body: Some(comment.body.clone()),
        error: None,
        removal: None,
    }
}

fn make_message_json_from_remote(id: &str, comment: &RemoteComment) -> Value {
    let author = if comment.viewer_did_author {
        EDITABLE_AUTHOR
    } else {
        comment.author.as_str()
    };
    json!({
        "id": id,
        "body": comment.body,
        "author": author,
        "createdAt": comment.created_at,
        "updatedAt": comment.updated_at,
    })
}

fn make_thread_json_from_remote(id: &str, thread: &RemoteThread, message: &Value) -> Value {
    let side = match thread.side {
        Side::Left => "old",
        Side::Right => "new",
    };
    let line = thread.start_line.map_or_else(
        || json!(thread.line),
        |start| json!({ "start": start, "end": thread.line }),
    );
    json!({
        "id": id,
        "filePath": thread.path,
        "createdAt": message["createdAt"],
        "updatedAt": message["updatedAt"],
        "position": { "side": side, "line": line },
        "messages": [message],
    })
}

#[cfg(test)]
#[path = "pull_tests.rs"]
mod tests;

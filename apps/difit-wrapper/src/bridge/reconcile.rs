//! The three-way reconcile plan.
//!
//! Each tick compares base (the projection last
//! confirmed in difit), difit (a snapshot minus PR comments), and canonical
//! (`threads.json`), and plans canonical changes, one difit push, and new
//! session tombstones. Stale saves are checked before adoption. Pure.

use std::collections::{BTreeMap, BTreeSet, HashSet};

use serde_json::Value;

use super::adopt::{AdoptContext, adopt_thread};
use super::difit_shape::{root_message_id, thread_id};
use super::reconcile_messages::plan_messages;
use super::view::{View, ViewMessage};
use crate::difit::editor::{DifitEdit, has_stale_thread_times};
use crate::protocol::threads::{Message, Thread, ThreadState, ThreadsDoc};

/// One planned change to `threads.json`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CanonicalChange {
    /// A browser-created thread.
    AdoptThread(Thread),
    /// A browser reply.
    AppendMessage {
        /// The canonical thread.
        thread_id: String,
        /// The adopted message.
        message: Message,
    },
    /// A browser edit of a human message.
    SetBody {
        /// The message.
        message_id: String,
        /// The stored body observed before the write.
        expected_body: String,
        /// The new body.
        body: String,
        /// The edit's `updatedAt`.
        updated_at: String,
    },
    /// A browser Resolve.
    Resolve {
        /// The thread.
        thread_id: String,
    },
    /// A browser Delete of a human reply.
    RemoveMessage {
        /// The message.
        message_id: String,
    },
}

/// One tick's plan.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Plan {
    /// Changes for `threads.json`, applied as one locked write.
    pub canonical: Vec<CanonicalChange>,
    /// Edits for one `POST /api/comments`.
    pub difit: Vec<DifitEdit>,
    /// Message ids this tick saw removed from canonical.
    pub tombstones: Vec<String>,
}

/// Everything a reconcile tick compares.
pub struct ReconcileInput<'a> {
    /// The projection last confirmed in difit.
    pub base: &'a View,
    /// The snapshot minus PR comments and unplaceable threads.
    pub difit: &'a View,
    /// Open, placeable canonical threads.
    pub canonical: &'a View,
    /// `threads.json` as last read (every state).
    pub doc: &'a ThreadsDoc,
    /// The snapshot's raw threads (for adoption).
    pub difit_threads: &'a [Value],
    /// The projection of every open, placeable canonical thread.
    pub projection: &'a BTreeMap<String, Value>,
    /// Message ids removed from canonical this session.
    pub tombstones: &'a HashSet<String>,
    /// Whether a message id is a PR comment.
    pub hidden: &'a dyn Fn(&str) -> bool,
}

/// Plan one tick.
#[must_use]
pub fn plan(input: &ReconcileInput<'_>, ctx: &AdoptContext) -> Plan {
    let mut plan = Plan::default();
    let ids: BTreeSet<&String> = input
        .base
        .keys()
        .chain(input.difit.keys())
        .chain(input.canonical.keys())
        .collect();
    for id in ids {
        match (input.difit.get(id), input.canonical.get(id)) {
            (Some(_), Some(_)) => {
                plan_anchor(input, id, &mut plan);
                plan_messages(input, ctx, id, &mut plan);
                plan_timestamps(input, id, &mut plan);
            }
            (Some(difit_thread), None) => plan_difit_only(input, ctx, id, difit_thread, &mut plan),
            (None, Some(_)) => plan_canonical_only(input, id, &mut plan),
            (None, None) => {}
        }
    }
    plan
}

fn plan_anchor(input: &ReconcileInput<'_>, thread_id: &str, plan: &mut Plan) {
    let (Some(held), Some(projected)) = (
        raw_thread(input, thread_id),
        input.projection.get(thread_id),
    ) else {
        return;
    };
    if ["filePath", "position", "codeSnapshot"]
        .iter()
        .any(|key| held.get(key) != projected.get(key))
    {
        plan.difit.push(DifitEdit::SetAnchor {
            thread_id: thread_id.to_owned(),
            file: projected["filePath"].clone(),
            position: projected["position"].clone(),
            snapshot: projected.get("codeSnapshot").cloned(),
        });
    }
}

fn plan_timestamps(input: &ReconcileInput<'_>, thread_id: &str, plan: &mut Plan) {
    if raw_thread(input, thread_id).is_some_and(has_stale_thread_times) {
        plan.difit.push(DifitEdit::RefreshThreadTimes {
            thread_id: thread_id.to_owned(),
        });
    }
}

/// difit holds a thread canonical does not show open.
fn plan_difit_only(
    input: &ReconcileInput<'_>,
    ctx: &AdoptContext,
    id: &str,
    difit_thread: &[ViewMessage],
    plan: &mut Plan,
) {
    let resolved = input
        .doc
        .thread(id)
        .is_some_and(|thread| thread.state == ThreadState::Resolved);
    let tombstoned = difit_thread
        .iter()
        .any(|message| input.tombstones.contains(&message.id));
    let remove = raw_thread(input, id)
        .and_then(root_message_id)
        .map(|root| DifitEdit::Remove {
            message_id: root.to_owned(),
        });
    if resolved || tombstoned {
        plan.difit.extend(remove);
        return;
    }
    if input.base.contains_key(id) {
        plan.difit.extend(remove);
        plan.tombstones
            .extend(difit_thread.iter().map(|message| message.id.clone()));
        return;
    }
    let clashes = input.doc.thread(id).is_some()
        || difit_thread
            .iter()
            .any(|message| input.doc.contains_message(&message.id));
    if clashes {
        return;
    }
    let keep = |message_id: &str| !(input.hidden)(message_id);
    if let Some(thread) = raw_thread(input, id).and_then(|raw| adopt_thread(raw, keep, ctx)) {
        plan.canonical.push(CanonicalChange::AdoptThread(thread));
    }
}

/// Canonical shows a thread open that difit does not hold.
fn plan_canonical_only(input: &ReconcileInput<'_>, id: &str, plan: &mut Plan) {
    if input.base.contains_key(id) {
        plan.canonical.push(CanonicalChange::Resolve {
            thread_id: id.to_owned(),
        });
    } else if let Some(projected) = input.projection.get(id) {
        plan.difit.push(DifitEdit::AddThread(projected.clone()));
    }
}

/// Look up the original difit payload when adopting or re-projecting a thread.
pub(super) fn raw_thread<'a>(input: &ReconcileInput<'a>, id: &str) -> Option<&'a Value> {
    input
        .difit_threads
        .iter()
        .find(|thread| thread_id(thread) == Some(id))
}

#[cfg(test)]
#[path = "reconcile_tests.rs"]
mod tests;

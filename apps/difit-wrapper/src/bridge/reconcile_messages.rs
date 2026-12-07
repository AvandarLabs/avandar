//! The message-level reconcile rows for a thread both difit and canonical
//! hold: replies, edits under the conflict rule, deletes, and stale saves.

use serde_json::Value;

use super::adopt::{AdoptContext, adopt_message};
use super::difit_shape::{message_id, messages};
use super::reconcile::{CanonicalChange, Plan, ReconcileInput, raw_thread};
use super::view::{ViewMessage, find};
use crate::difit::editor::DifitEdit;
use crate::protocol::threads::AuthorRole;
use crate::protocol::timestamp::chronological_key;

/// Plan every message of `thread_id` (held by both difit and canonical).
pub(super) fn plan_messages(
    input: &ReconcileInput<'_>,
    ctx: &AdoptContext,
    thread_id: &str,
    plan: &mut Plan,
) {
    let empty = Vec::new();
    let base = input.base.get(thread_id).unwrap_or(&empty);
    let difit = input.difit.get(thread_id).unwrap_or(&empty);
    let canonical = input.canonical.get(thread_id).unwrap_or(&empty);
    let mut ids: Vec<&str> = canonical
        .iter()
        .map(|message| message.id.as_str())
        .collect();
    for message in difit.iter().chain(base) {
        if !ids.contains(&message.id.as_str()) {
            ids.push(message.id.as_str());
        }
    }
    for id in ids {
        let in_base = find(base, id);
        match (find(difit, id), find(canonical, id)) {
            (Some(held), Some(stored)) => {
                let adopted_body = plan_body(input, id, in_base, held, stored, plan);
                plan_metadata(input, thread_id, id, adopted_body, plan);
            }
            (Some(_), None) => {
                plan_difit_message(input, ctx, thread_id, id, in_base.is_some(), plan);
            }
            (None, Some(_)) => {
                plan_canonical_message(input, thread_id, id, in_base.is_some(), plan);
            }
            (None, None) => {}
        }
    }
}

/// A message difit holds and canonical does not.
fn plan_difit_message(
    input: &ReconcileInput<'_>,
    ctx: &AdoptContext,
    thread_id: &str,
    id: &str,
    in_base: bool,
    plan: &mut Plan,
) {
    let remove = DifitEdit::RemoveMessage {
        message_id: id.to_owned(),
        canonical_root: input
            .projection
            .get(thread_id)
            .and_then(super::difit_shape::root_message_id)
            .map(str::to_owned),
    };
    if input.tombstones.contains(id) {
        plan.difit.push(remove);
    } else if in_base {
        plan.difit.push(remove);
        plan.tombstones.push(id.to_owned());
    } else if !input.doc.contains_message(id)
        && let Some(message) =
            raw_message(input, thread_id, id).and_then(|raw| adopt_message(raw, ctx))
    {
        plan.canonical.push(CanonicalChange::AppendMessage {
            thread_id: thread_id.to_owned(),
            message,
        });
    }
}

/// A message canonical holds and difit does not.
fn plan_canonical_message(
    input: &ReconcileInput<'_>,
    thread_id: &str,
    id: &str,
    in_base: bool,
    plan: &mut Plan,
) {
    let thread = input.doc.thread(thread_id);
    let index =
        thread.and_then(|thread| thread.messages.iter().position(|message| message.id == id));
    let is_human_reply = thread.zip(index).is_some_and(|(thread, index)| {
        index > 0 && thread.messages[index].author_role == AuthorRole::Human
    });
    if in_base && is_human_reply {
        plan.canonical.push(CanonicalChange::RemoveMessage {
            message_id: id.to_owned(),
        });
        plan.tombstones.push(id.to_owned());
    } else if let Some(message) = projected_message(input, thread_id, id) {
        plan.difit.push(DifitEdit::AddMessage {
            thread_id: thread_id.to_owned(),
            message,
        });
    }
}

/// Both hold the message: reconcile its body. A human edit from difit wins
/// unless canonical also changed it, then the newer `updatedAt` wins and a tie
/// goes to canonical. Agent messages always follow canonical.
fn plan_body(
    input: &ReconcileInput<'_>,
    id: &str,
    base: Option<&ViewMessage>,
    held: &ViewMessage,
    stored: &ViewMessage,
    plan: &mut Plan,
) -> bool {
    if held.body == stored.body {
        return false;
    }
    let base = base.filter(|before| before.agreed_body);
    let difit_changed = base.is_none_or(|before| before.body != held.body);
    let canonical_changed = base.is_none_or(|before| before.body != stored.body);
    let difit_wins = match (difit_changed, canonical_changed) {
        (true, false) => true,
        (false, true) => false,
        _ => chronological_key(&held.updated_at) > chronological_key(&stored.updated_at),
    };
    if difit_wins && is_human(input, id) {
        plan.canonical.push(CanonicalChange::SetBody {
            message_id: id.to_owned(),
            expected_body: stored.body.clone(),
            body: held.body.clone(),
            updated_at: held.updated_at.clone(),
        });
        true
    } else {
        plan.difit.push(DifitEdit::SetBody {
            message_id: id.to_owned(),
            body: stored.body.clone(),
            updated_at: stored.updated_at.clone(),
        });
        false
    }
}

fn plan_metadata(
    input: &ReconcileInput<'_>,
    thread_id: &str,
    id: &str,
    adopted_body: bool,
    plan: &mut Plan,
) {
    let (Some(held), Some(projected)) = (
        raw_message(input, thread_id, id),
        projected_message(input, thread_id, id),
    ) else {
        return;
    };
    let fields: serde_json::Map<_, _> = ["author", "createdAt", "updatedAt"]
        .into_iter()
        .filter(|field| *field != "updatedAt" || !adopted_body && held["body"] == projected["body"])
        .filter_map(|field| {
            let value = projected.get(field)?;
            (held.get(field) != Some(value)).then(|| (field.to_owned(), value.clone()))
        })
        .collect();
    if !fields.is_empty() {
        plan.difit.push(DifitEdit::SetMessageMetadata {
            message_id: id.to_owned(),
            fields,
        });
    }
}

fn is_human(input: &ReconcileInput<'_>, id: &str) -> bool {
    input
        .doc
        .threads
        .iter()
        .flat_map(|thread| thread.messages.iter())
        .any(|message| message.id == id && message.author_role == AuthorRole::Human)
}

fn raw_message<'a>(input: &ReconcileInput<'a>, thread_id: &str, id: &str) -> Option<&'a Value> {
    messages(raw_thread(input, thread_id)?)
        .iter()
        .find(|message| message_id(message) == Some(id))
}

fn projected_message(input: &ReconcileInput<'_>, thread_id: &str, id: &str) -> Option<Value> {
    messages(input.projection.get(thread_id)?)
        .iter()
        .find(|message| message_id(message) == Some(id))
        .cloned()
}

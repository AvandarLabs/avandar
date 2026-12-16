//! Editing difit's live comments in place: adding threads and messages,
//! changing a message's body, and removing messages.
//!
//! difit's `POST /api/comment-imports` only ever appends (it skips an id it
//! already holds and attaches a reply to whichever thread shares its
//! position), so it cannot apply an edit made on GitHub or place a reply in an
//! exact thread. Instead this reads `/api/comments-json`, edits the threads,
//! and saves them back through `POST /api/comments` with the version it read,
//! the same save difit's own browser makes. difit then broadcasts the change
//! to the open browser over SSE.

use std::time::Duration;

use anyhow::{Context, Result};
use serde_json::{Value, json};

use crate::bridge::difit_api::SaveAcknowledgment;
use crate::bridge::difit_shape::DifitSnapshot;
use crate::bridge::live::BridgeLive;
use crate::protocol::timestamp::chronological_key;

use super::imports::Snapshot;

/// A pull must be replanned from the next difit snapshot.
#[derive(Debug)]
pub(crate) struct CommentSnapshotChanged;

impl std::fmt::Display for CommentSnapshotChanged {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("difit's comments changed during GitHub synchronization")
    }
}

impl std::error::Error for CommentSnapshotChanged {}

/// One change to difit's comments.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DifitEdit {
    /// Add a whole thread (difit's server shape, with its messages).
    AddThread(Value),
    /// Append a message to thread `thread_id`.
    AddMessage { thread_id: String, message: Value },
    /// Move an existing thread to its canonical anchor.
    SetAnchor {
        thread_id: String,
        file: Value,
        position: Value,
        snapshot: Option<Value>,
    },
    /// Replace a message's body.
    SetBody {
        message_id: String,
        body: String,
        updated_at: String,
    },
    /// Refresh the fields difit derives from the canonical message.
    SetMessageMetadata {
        message_id: String,
        fields: serde_json::Map<String, Value>,
    },
    /// Derive timestamps from the messages remaining in a thread.
    RefreshThreadTimes { thread_id: String },
    /// Remove a message. Removing a thread's first message removes the thread.
    Remove { message_id: String },
    /// Remove a local message without removing its surviving thread.
    RemoveMessage {
        message_id: String,
        canonical_root: Option<String>,
    },
}

/// Prepare private pull state from the current difit threads before saving.
pub type PreparePull<'a> = Box<dyn FnOnce(&[Value]) -> Result<()> + 'a>;

/// Applies [`DifitEdit`]s to the live difit server. The seam the GitHub sync
/// pass is tested through.
pub trait DifitEditor: Send {
    /// Apply edits within the pinned selection. Register PR IDs before saving.
    fn apply(
        &self,
        edits: &[DifitEdit],
        observed: &Snapshot,
        register: PreparePull<'_>,
    ) -> Result<Option<DifitSnapshot>>;
}

/// [`DifitEditor`] over difit's HTTP API on `port`.
pub struct DifitHttp {
    pub port: u16,
    pub live: BridgeLive,
}

impl DifitEditor for DifitHttp {
    fn apply(
        &self,
        edits: &[DifitEdit],
        observed: &Snapshot,
        register: PreparePull<'_>,
    ) -> Result<Option<DifitSnapshot>> {
        let _comment_save = self.live.lock_comment_save();
        let Some(query) = self.live.comment_query().filter(|_| {
            self.live.read(|live| live.selection_revision) == observed.selection_revision
        }) else {
            return Err(CommentSnapshotChanged.into());
        };
        let base = format!("http://localhost:{}", self.port);
        let mut current: DifitSnapshot = ureq::get(&format!("{base}/api/comments-json"))
            .query_pairs(query.iter().map(|(key, value)| (*key, value)))
            .config()
            .timeout_global(Some(Duration::from_secs(2)))
            .build()
            .call()
            .context("reading difit's comments")?
            .body_mut()
            .read_json()?;
        if current.version != observed.version {
            return Err(CommentSnapshotChanged.into());
        }
        register(&current.threads)?;
        if edits.is_empty() {
            return Ok(None);
        }
        apply_edits(&mut current.threads, edits);
        save_pull_edits(&base, query, &current.threads, current.version).map(Some)
    }
}

fn save_pull_edits(
    base: &str,
    query: Vec<(&str, String)>,
    threads: &[Value],
    version: i64,
) -> Result<DifitSnapshot> {
    let mut response = ureq::post(&format!("{base}/api/comments"))
        .query_pairs(query)
        .config()
        .timeout_global(Some(Duration::from_secs(2)))
        .build()
        .send_json(json!({ "threads": threads, "baseVersion": version }))
        .context("saving difit's comments")?;
    let acknowledged: SaveAcknowledgment = response.body_mut().read_json()?;
    if acknowledged.merged {
        return Err(CommentSnapshotChanged.into());
    }
    Ok(acknowledged.snapshot)
}

/// Apply `edits` to difit's server-shape `threads`.
pub fn apply_edits(threads: &mut Vec<Value>, edits: &[DifitEdit]) {
    for edit in edits {
        apply_edit(threads, edit);
    }
}

fn apply_edit(threads: &mut Vec<Value>, edit: &DifitEdit) {
    match edit {
        DifitEdit::AddThread(thread) => {
            if find_thread(threads, thread["id"].as_str()).is_none() {
                threads.push(thread.clone());
            }
        }
        DifitEdit::AddMessage { thread_id, message } => {
            if let Some(thread) = find_thread(threads, Some(thread_id)) {
                append_message(thread, message);
            }
        }
        DifitEdit::SetAnchor {
            thread_id,
            file,
            position,
            snapshot,
        } => {
            set_anchor(threads, thread_id, file, position, snapshot.as_ref());
        }
        DifitEdit::SetBody {
            message_id,
            body,
            updated_at,
        } => {
            if let Some(message) = find_message(threads, message_id) {
                message["body"] = json!(body);
                message["updatedAt"] = json!(updated_at);
            }
        }
        DifitEdit::SetMessageMetadata { message_id, fields } => {
            set_message_metadata(threads, message_id, fields);
        }
        DifitEdit::RefreshThreadTimes { thread_id } => {
            if let Some(thread) = find_thread(threads, Some(thread_id)) {
                refresh_thread_times(thread);
            }
        }
        DifitEdit::Remove { message_id } => remove_message(threads, message_id),
        DifitEdit::RemoveMessage {
            message_id,
            canonical_root,
        } => remove_local_message(threads, message_id, canonical_root.as_deref()),
    }
}

fn set_message_metadata(
    threads: &mut [Value],
    message_id: &str,
    fields: &serde_json::Map<String, Value>,
) {
    for thread in threads {
        if let Some(message) = thread["messages"].as_array_mut().and_then(|messages| {
            messages
                .iter_mut()
                .find(|message| message["id"].as_str() == Some(message_id))
        }) && let Some(message) = message.as_object_mut()
        {
            message.extend(fields.clone());
            refresh_thread_times(thread);
            return;
        }
    }
}

fn set_anchor(
    threads: &mut [Value],
    thread_id: &str,
    file: &Value,
    position: &Value,
    snapshot: Option<&Value>,
) {
    let Some(thread) = find_thread(threads, Some(thread_id)).and_then(Value::as_object_mut) else {
        return;
    };
    thread.insert("filePath".to_owned(), file.clone());
    thread.insert("position".to_owned(), position.clone());
    if let Some(snapshot) = snapshot {
        thread.insert("codeSnapshot".to_owned(), snapshot.clone());
    } else {
        thread.remove("codeSnapshot");
    }
}

fn find_thread<'a>(threads: &'a mut [Value], id: Option<&str>) -> Option<&'a mut Value> {
    let id = id?;
    threads.iter_mut().find(|t| t["id"].as_str() == Some(id))
}

fn append_message(thread: &mut Value, message: &Value) {
    let Some(messages) = thread["messages"].as_array_mut() else {
        return;
    };
    if messages.iter().all(|m| m["id"] != message["id"]) {
        messages.push(message.clone());
    }
}

fn find_message<'a>(threads: &'a mut [Value], id: &str) -> Option<&'a mut Value> {
    threads
        .iter_mut()
        .filter_map(|t| t["messages"].as_array_mut())
        .flatten()
        .find(|m| m["id"].as_str() == Some(id))
}

fn remove_message(threads: &mut Vec<Value>, id: &str) {
    threads.retain(|thread| thread["messages"][0]["id"].as_str() != Some(id));
    for thread in threads {
        if let Some(messages) = thread["messages"].as_array_mut() {
            messages.retain(|message| message["id"].as_str() != Some(id));
        }
    }
}

fn remove_local_message(threads: &mut Vec<Value>, id: &str, canonical_root: Option<&str>) {
    threads.retain_mut(|thread| {
        let Some(messages) = thread["messages"].as_array_mut() else {
            return true;
        };
        let Some(index) = messages
            .iter()
            .position(|message| message["id"].as_str() == Some(id))
        else {
            return true;
        };
        messages.remove(index);
        if messages.is_empty() {
            return false;
        }
        if index == 0
            && let Some(root) = canonical_root
            && let Some(root_index) = messages
                .iter()
                .position(|message| message["id"].as_str() == Some(root))
        {
            messages[..=root_index].rotate_right(1);
        }
        refresh_thread_times(thread);
        true
    });
}

/// Derive a difit thread's timestamps from its current ordered messages.
pub(crate) fn refresh_thread_times(thread: &mut Value) {
    if let Some((created_at, updated_at)) = thread_times(thread) {
        thread["createdAt"] = created_at;
        thread["updatedAt"] = updated_at;
    }
}

/// Whether difit's stored timestamps differ from the surviving messages.
pub(crate) fn has_stale_thread_times(thread: &Value) -> bool {
    thread_times(thread).is_some_and(|(created_at, updated_at)| {
        thread["createdAt"] != created_at || thread["updatedAt"] != updated_at
    })
}

fn thread_times(thread: &Value) -> Option<(Value, Value)> {
    let messages = thread["messages"].as_array()?;
    let created_at = messages
        .first()
        .map_or(Value::Null, |first| first["createdAt"].clone());
    let updated_at = messages
        .iter()
        .filter_map(|message| message["updatedAt"].as_str())
        .max_by_key(|value| chronological_key(value))
        .map_or(Value::Null, |latest| json!(latest));
    Some((created_at, updated_at))
}

#[cfg(test)]
#[path = "editor_tests.rs"]
mod tests;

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

use anyhow::{Context, Result, bail};
use serde_json::{Value, json};

use crate::protocol::timestamp::chronological_key;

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

/// Applies [`DifitEdit`]s to the live difit server. The seam the GitHub sync
/// pass is tested through.
pub trait DifitEditor: Send {
    /// Apply `edits` in order.
    fn apply(&self, edits: &[DifitEdit]) -> Result<()>;
}

/// [`DifitEditor`] over difit's HTTP API on `port`.
pub struct DifitHttp {
    pub port: u16,
}

impl DifitEditor for DifitHttp {
    fn apply(&self, edits: &[DifitEdit]) -> Result<()> {
        if edits.is_empty() {
            return Ok(());
        }
        let base = format!("http://localhost:{}", self.port);
        let current: Value = ureq::get(&format!("{base}/api/comments-json"))
            .config()
            .timeout_global(Some(Duration::from_secs(2)))
            .build()
            .call()
            .context("reading difit's comments")?
            .body_mut()
            .read_json()?;
        let version = current["version"].clone();
        let mut threads = current["threads"].as_array().cloned().unwrap_or_default();
        apply_edits(&mut threads, edits);
        let response = ureq::post(&format!("{base}/api/comments"))
            .config()
            .timeout_global(Some(Duration::from_secs(2)))
            .build()
            .send_json(json!({ "threads": threads, "baseVersion": version }));
        if let Err(e) = response {
            bail!("saving difit's comments: {e}");
        }
        Ok(())
    }
}

/// Apply `edits` to difit's server-shape `threads`.
pub fn apply_edits(threads: &mut Vec<Value>, edits: &[DifitEdit]) {
    for edit in edits {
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
mod tests {
    use super::*;

    fn threads() -> Vec<Value> {
        vec![json!({
            "id": "t1", "filePath": "a.rs", "position": {"side": "new", "line": 3},
            "messages": [
                {"id": "m1", "body": "root", "author": "User"},
                {"id": "m2", "body": "reply", "author": "claude"}
            ]
        })]
    }

    #[test]
    fn adds_threads_and_messages_once() {
        let mut t = threads();
        let thread = json!({"id": "gh:C9", "filePath": "b.rs", "position": {"side": "new", "line": 1},
            "messages": [{"id": "gh:C9", "body": "hi", "author": "bot[bot]"}]});
        let message = json!({"id": "gh:C10", "body": "more", "author": "alice"});
        let edits = [
            DifitEdit::AddThread(thread.clone()),
            DifitEdit::AddThread(thread),
            DifitEdit::AddMessage {
                thread_id: "t1".to_owned(),
                message: message.clone(),
            },
            DifitEdit::AddMessage {
                thread_id: "t1".to_owned(),
                message,
            },
        ];
        apply_edits(&mut t, &edits);
        assert_eq!(t.len(), 2);
        assert_eq!(t[0]["messages"].as_array().unwrap().len(), 3);
    }

    #[test]
    fn sets_a_body() {
        let mut t = threads();
        apply_edits(
            &mut t,
            &[DifitEdit::SetBody {
                message_id: "m2".to_owned(),
                body: "edited".to_owned(),
                updated_at: "2026-10-30T00:00:00Z".to_owned(),
            }],
        );
        assert_eq!(t[0]["messages"][1]["body"], "edited");
        assert_eq!(t[0]["messages"][1]["updatedAt"], "2026-10-30T00:00:00Z");
    }

    #[test]
    fn removing_a_reply_keeps_the_thread_and_removing_a_root_drops_it() {
        let mut t = threads();
        apply_edits(
            &mut t,
            &[DifitEdit::Remove {
                message_id: "m2".to_owned(),
            }],
        );
        assert_eq!(t[0]["messages"].as_array().unwrap().len(), 1);
        apply_edits(
            &mut t,
            &[DifitEdit::Remove {
                message_id: "m1".to_owned(),
            }],
        );
        assert!(t.is_empty());
    }
}

//! Helpers over difit's raw server-shape comment JSON, which the bridge keeps
//! as `serde_json::Value` so every field difit holds round-trips unchanged.

use serde_json::Value;

/// A thread's id.
#[must_use]
pub fn thread_id(thread: &Value) -> Option<&str> {
    thread["id"].as_str().filter(|id| !id.is_empty())
}

/// A thread's messages (empty when absent).
#[must_use]
pub fn messages(thread: &Value) -> &[Value] {
    thread["messages"].as_array().map_or(&[][..], Vec::as_slice)
}

/// A message's id.
#[must_use]
pub fn message_id(message: &Value) -> Option<&str> {
    message["id"].as_str().filter(|id| !id.is_empty())
}

/// The id of a thread's first message.
#[must_use]
pub fn root_message_id(thread: &Value) -> Option<&str> {
    messages(thread).first().and_then(message_id)
}

use serde::Deserialize;

/// One `GET /api/comments-json` response with threads kept as raw JSON.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
pub struct DifitSnapshot {
    /// The wrapper's observed selection revision at fetch time.
    #[serde(skip)]
    pub selection_revision: u64,
    /// The comment session's version (0 for a new session).
    pub version: i64,
    /// Threads in difit's server shape.
    #[serde(default)]
    pub threads: Vec<Value>,
}

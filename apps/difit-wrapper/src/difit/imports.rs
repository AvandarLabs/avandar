//! difit comment snapshots and the reviewer handle.

use serde::Deserialize;
use serde_json::Value;

/// The full `/api/comments-json` payload.
#[derive(Debug, Clone, Deserialize)]
pub struct Snapshot {
    /// The wrapper's observed selection revision at fetch time.
    #[serde(skip)]
    pub selection_revision: u64,
    /// Monotonic version, bumped by difit on every comment change.
    pub version: i64,
    /// Comment threads, newest difit state.
    #[serde(default)]
    pub threads: Vec<ServerThread>,
}

/// One server-internal thread.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerThread {
    pub id: Option<String>,
    pub file_path: Option<String>,
    pub position: Option<Value>,
    pub code_snapshot: Option<Value>,
    #[serde(default)]
    pub messages: Vec<ServerMessage>,
}

/// One message within a thread.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerMessage {
    pub id: Option<String>,
    #[serde(default)]
    pub body: String,
    pub author: Option<String>,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}

/// The reviewer handle used to attribute the reviewer's own comments.
///
/// Resolved at runtime from the `DIFF_REVIEW_REVIEWER` env var (set by `run.sh`
/// from `gh` or `git config user.name`), defaulting to `"reviewer"` when
/// unset/empty. Never hardcoded to a person.
#[must_use]
pub fn reviewer_name() -> String {
    std::env::var("DIFF_REVIEW_REVIEWER")
        .ok()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "reviewer".to_owned())
}

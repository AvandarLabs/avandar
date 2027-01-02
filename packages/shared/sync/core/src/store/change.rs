//! The mutations that a caller saves.

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::Row;

/// Row mutation kind inside a sync operation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ChangeKind {
    /// Creates a new row with a client-assigned UUID key.
    Insert,
    /// Patches writable columns on an existing row.
    Update,
    /// Removes an existing row. The server removes its child rows with it.
    Delete,
}

impl ChangeKind {
    pub(super) const fn as_str(self) -> &'static str {
        match self {
            Self::Insert => "insert",
            Self::Update => "update",
            Self::Delete => "delete",
        }
    }
}

/// Single row change within an [`Operation`].
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Change {
    /// Catalog table name.
    pub table: String,
    /// Pre-assigned UUID primary key string.
    #[serde(default)]
    pub key: String,
    /// Mutation kind.
    pub kind: ChangeKind,
    /// Column values supplied by the caller. A delete has none.
    #[serde(default)]
    pub data: Row,
    /// Column values that the person saw before an update or a delete. The server
    /// keeps a value that it replaces if it is another one than named here.
    ///
    /// A delete names every column of the row, and so does an edit with
    /// `only_if_unchanged`. For both the core leaves out what this computer cannot
    /// know: values that the server computes while an own edit of the record is
    /// in the line, and the times that the server sets for a record that was
    /// created here and that no pull has brought yet. For a delete it also leaves
    /// out the time of the last change, which an earlier edit of the same person
    /// changes too.
    #[serde(default, skip_serializing_if = "Row::is_empty")]
    pub from: Row,
    /// Whether the server refuses the change if a value in `from` has changed.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub only_if_unchanged: bool,
}

impl Change {
    /// Builds an insert change with a pre-assigned UUID key.
    #[must_use]
    pub fn insert(table: impl Into<String>, key: Uuid, data: Row) -> Self {
        Self {
            table: table.into(),
            key: key.to_string(),
            kind: ChangeKind::Insert,
            data,
            from: Row::new(),
            only_if_unchanged: false,
        }
    }

    /// Builds an update change for an existing row UUID key.
    #[must_use]
    pub fn update(table: impl Into<String>, key: Uuid, data: Row) -> Self {
        Self {
            table: table.into(),
            key: key.to_string(),
            kind: ChangeKind::Update,
            data,
            from: Row::new(),
            only_if_unchanged: false,
        }
    }

    /// Builds a delete of the row that the person saw as `from`.
    #[must_use]
    pub fn delete(table: impl Into<String>, key: Uuid, from: Row) -> Self {
        Self {
            table: table.into(),
            key: key.to_string(),
            kind: ChangeKind::Delete,
            data: Row::new(),
            from,
            only_if_unchanged: false,
        }
    }

    /// Names the values that the person saw before this update.
    #[must_use]
    pub fn with_from(mut self, from: Row) -> Self {
        self.from = from;
        self
    }

    /// Makes the server refuse the change if a value in `from` has changed.
    #[must_use]
    pub const fn only_if_unchanged(mut self) -> Self {
        self.only_if_unchanged = true;
        self
    }
}

/// Atomic local mutation unit submitted by a host or client binding.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Operation {
    /// Pre-assigned UUID identifying this intention across retries.
    #[serde(default)]
    pub operation_id: String,
    /// Target workspace UUID string, or `None` for an edit of account data.
    #[serde(default)]
    pub workspace_id: Option<String>,
    /// Ordered row changes applied together.
    pub changes: Vec<Change>,
}

impl Operation {
    /// Builds an operation with pre-assigned UUIDs. An edit of account data has
    /// no workspace.
    #[must_use]
    pub fn new(operation_id: Uuid, workspace_id: Option<Uuid>, changes: Vec<Change>) -> Self {
        Self {
            operation_id: operation_id.to_string(),
            workspace_id: workspace_id.map(|id| id.to_string()),
            changes,
        }
    }
}

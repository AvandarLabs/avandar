//! The closed v1 `threads.json` model. Keys serialize in schema order and
//! tri-state fields keep absent, `null`, and values exactly as read.

use serde::{Deserialize, Serialize};

use super::tri::Tri;

/// `threads.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ThreadsDoc {
    /// Always 1.
    pub version: u32,
    /// Local review threads, in file order.
    pub threads: Vec<Thread>,
}

/// One local review thread.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Thread {
    /// Thread id (its own uniqueness namespace).
    pub id: String,
    /// Where the thread points.
    pub anchor: Anchor,
    /// Open or resolved.
    pub state: ThreadState,
    /// Set by a tool that re-anchors; preserved verbatim here.
    pub outdated: bool,
    /// Comment, finding, or explainer.
    pub category: Category,
    /// Optional severity.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub severity: Tri<Severity>,
    /// Non-empty, in order.
    pub messages: Vec<Message>,
}

/// A thread anchor.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Anchor {
    /// Line, range, file, or diff.
    pub kind: AnchorKind,
    /// The file (`null` or absent for a diff anchor).
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub file: Tri<String>,
    /// LEFT (old) or RIGHT (new).
    pub side: Side,
    /// First line.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub start: Tri<u64>,
    /// Last line.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub end: Tri<u64>,
    /// The commit the anchor was made against.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub commit: Tri<String>,
    /// The code the anchor covered.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub snapshot: Tri<String>,
}

/// One message.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Message {
    /// Message id, unique across the whole file.
    pub id: String,
    /// Display author.
    pub author: String,
    /// Human or agent.
    pub author_role: AuthorRole,
    /// Non-empty body.
    pub body: String,
    /// RFC 3339 with a zone.
    pub created_at: String,
    /// RFC 3339 with a zone.
    pub updated_at: String,
}

/// Thread state.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ThreadState {
    /// Open.
    Open,
    /// Resolved.
    Resolved,
}

/// Thread category.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Category {
    /// A plain comment.
    Comment,
    /// A review finding.
    Finding,
    /// An explainer.
    Explainer,
}

/// Finding severity.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    /// Critical.
    Critical,
    /// High.
    High,
    /// Medium.
    Medium,
    /// Low.
    Low,
    /// Nit.
    Nit,
}

/// Who wrote a message.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AuthorRole {
    /// A person.
    Human,
    /// An agent.
    Agent,
}

/// Anchor kind.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AnchorKind {
    /// One line.
    Line,
    /// A line range.
    Range,
    /// A whole file.
    File,
    /// The whole diff.
    Diff,
}

/// Diff side.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Side {
    /// The old side.
    Left,
    /// The new side.
    Right,
}

impl ThreadsDoc {
    /// The empty document a missing file reads as.
    #[must_use]
    pub const fn empty() -> Self {
        Self {
            version: 1,
            threads: Vec::new(),
        }
    }

    /// The thread with `id`.
    #[must_use]
    pub fn thread(&self, id: &str) -> Option<&Thread> {
        self.threads.iter().find(|thread| thread.id == id)
    }

    /// Whether any thread holds a message with `id`.
    #[must_use]
    pub fn contains_message(&self, id: &str) -> bool {
        self.threads
            .iter()
            .any(|thread| thread.messages.iter().any(|message| message.id == id))
    }
}

impl Thread {
    /// Whether the thread is open.
    #[must_use]
    pub fn is_open(&self) -> bool {
        self.state == ThreadState::Open
    }
}

impl Category {
    /// The JSON name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Comment => "comment",
            Self::Finding => "finding",
            Self::Explainer => "explainer",
        }
    }
}

impl Severity {
    /// The JSON name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Critical => "critical",
            Self::High => "high",
            Self::Medium => "medium",
            Self::Low => "low",
            Self::Nit => "nit",
        }
    }
}

//! The closed v1 `guide.json` model. The app reads it and never writes it.

use serde::{Deserialize, Serialize};

use super::tri::Tri;

/// `guide.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GuideDoc {
    /// Always 1.
    pub version: u32,
    /// The comparison the guide was written for.
    pub comparison: String,
    /// When it was generated.
    pub generated_at: String,
    /// Ordered groups.
    pub groups: Vec<GuideGroup>,
}

/// One guide group.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GuideGroup {
    /// Unique 1-based number.
    pub n: u32,
    /// Free-form kind (`generated` marks review-not-required files).
    pub kind: String,
    /// Optional ticket key.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub ticket: Tri<String>,
    /// Group name.
    pub name: String,
    /// One-line orientation.
    pub orient: String,
    /// Files, unique across every group.
    pub files: Vec<GuideFile>,
}

/// One guide file.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GuideFile {
    /// Safe repo-relative path.
    pub path: String,
    /// Short reviewer-facing note.
    pub tag: String,
}

impl GuideDoc {
    /// Every guide path, in group then file order.
    #[must_use]
    pub fn paths(&self) -> Vec<String> {
        self.groups
            .iter()
            .flat_map(|group| group.files.iter().map(|file| file.path.clone()))
            .collect()
    }
}

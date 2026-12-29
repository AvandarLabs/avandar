//! The closed v1 `viewed.json` model. `files` keeps its key order, so a
//! rewrite never reorders entries another tool wrote.

use std::fmt;

use serde::de::{MapAccess, Visitor};
use serde::ser::SerializeMap;
use serde::{Deserialize, Deserializer, Serialize, Serializer};

/// `viewed.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ViewedDoc {
    /// Always 1.
    pub version: u32,
    /// Entries by safe repo-relative path, in file order.
    pub files: ViewedFiles,
}

/// One file's viewed entry.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewedEntry {
    /// VIEWED, UNVIEWED, or DISMISSED.
    pub state: ViewedStatus,
    /// `null`, `"deleted"`, or `"sha256:<hex>"`.
    pub content_hash: Option<String>,
    /// RFC 3339 with a zone.
    pub updated_at: String,
    /// Local or GitHub.
    pub source: ViewedSource,
}

/// Viewed state.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum ViewedStatus {
    /// Viewed at `contentHash`.
    Viewed,
    /// Not viewed.
    Unviewed,
    /// Viewed once, changed since.
    Dismissed,
}

/// Who last set an entry.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ViewedSource {
    /// A local tool or viewer.
    Local,
    /// A GitHub pull.
    Github,
}

/// An insertion-ordered map of viewed entries.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ViewedFiles(Vec<(String, ViewedEntry)>);

impl ViewedFiles {
    /// The entry for `path`.
    #[must_use]
    pub fn get(&self, path: &str) -> Option<&ViewedEntry> {
        self.0
            .iter()
            .find(|(key, _)| key == path)
            .map(|(_, entry)| entry)
    }

    /// Replace `path`'s entry in place, or append it.
    pub fn insert(&mut self, path: String, entry: ViewedEntry) {
        match self.0.iter_mut().find(|(key, _)| *key == path) {
            Some((_, existing)) => *existing = entry,
            None => self.0.push((path, entry)),
        }
    }

    /// Entries in order.
    pub fn iter(&self) -> impl Iterator<Item = (&str, &ViewedEntry)> {
        self.0.iter().map(|(path, entry)| (path.as_str(), entry))
    }

    /// Mutable entries in order.
    pub fn iter_mut(&mut self) -> impl Iterator<Item = (&str, &mut ViewedEntry)> {
        self.0
            .iter_mut()
            .map(|(path, entry)| (path.as_str(), entry))
    }

    /// How many entries.
    #[must_use]
    pub const fn len(&self) -> usize {
        self.0.len()
    }

    /// Whether there are none.
    #[must_use]
    pub const fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

impl Serialize for ViewedFiles {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut map = serializer.serialize_map(Some(self.0.len()))?;
        for (path, entry) in &self.0 {
            map.serialize_entry(path, entry)?;
        }
        map.end()
    }
}

impl<'de> Deserialize<'de> for ViewedFiles {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_map(FilesVisitor)
    }
}

struct FilesVisitor;

impl<'de> Visitor<'de> for FilesVisitor {
    type Value = ViewedFiles;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a map of viewed entries")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut access: A) -> Result<ViewedFiles, A::Error> {
        let mut files = ViewedFiles::default();
        while let Some((path, entry)) = access.next_entry::<String, ViewedEntry>()? {
            files.insert(path, entry);
        }
        Ok(files)
    }
}

impl ViewedDoc {
    /// The empty document a missing file reads as.
    #[must_use]
    pub fn empty() -> Self {
        Self {
            version: 1,
            files: ViewedFiles::default(),
        }
    }
}

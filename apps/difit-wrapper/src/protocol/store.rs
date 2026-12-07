//! Version-gated reads and locked read-modify-write updates of protocol
//! documents.
//!
//! A missing file reads as the empty document and is not created
//! by a read. A corrupt or newer file is never overwritten. An update re-reads
//! the file under its lock, so a concurrent writer's change is kept.

use std::fs;
use std::io;
use std::path::Path;
use std::time::SystemTime;

use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;

use super::guide::GuideDoc;
use super::lock::{self, LockError, LockOptions};
use super::threads::ThreadsDoc;
use super::validate::{self, Verdict};
use super::viewed::ViewedDoc;
use super::{fs_secure, json_format};

/// A protocol document the store can read and write.
pub trait ProtocolDoc: Serialize + DeserializeOwned + Clone + PartialEq {
    /// The document a missing file reads as.
    fn empty() -> Self;
    /// Validate the decoded JSON.
    fn validate(value: &Value) -> Verdict;
}

impl ProtocolDoc for ThreadsDoc {
    fn empty() -> Self {
        Self::empty()
    }
    fn validate(value: &Value) -> Verdict {
        validate::validate_threads(value)
    }
}

impl ProtocolDoc for ViewedDoc {
    fn empty() -> Self {
        Self::empty()
    }
    fn validate(value: &Value) -> Verdict {
        validate::validate_viewed(value)
    }
}

impl ProtocolDoc for GuideDoc {
    fn empty() -> Self {
        Self {
            version: 1,
            comparison: String::new(),
            generated_at: String::new(),
            groups: Vec::new(),
        }
    }
    fn validate(value: &Value) -> Verdict {
        validate::validate_guide(value)
    }
}

/// A file's modification time and size, compared each tick to decide whether
/// to read it again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FileStamp {
    modified: Option<SystemTime>,
    len: u64,
}

/// The current stamp of `path`, or `None` when it is missing.
#[must_use]
pub fn stamp(path: &Path) -> Option<FileStamp> {
    let meta = fs::metadata(path).ok()?;
    Some(FileStamp {
        modified: meta.modified().ok(),
        len: meta.len(),
    })
}

/// What reading a document found.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReadOutcome<D> {
    /// No file.
    Missing,
    /// A valid v1 document and the exact bytes read.
    Valid {
        /// The document.
        doc: D,
        /// The file's bytes.
        bytes: Vec<u8>,
    },
    /// Unparsable, a missing or lower version, or a broken invariant.
    Corrupt(String),
    /// A version above 1.
    Newer(String),
}

/// Read and validate `path`.
#[must_use]
pub fn read_doc<D: ProtocolDoc>(path: &Path) -> ReadOutcome<D> {
    match fs::read(path) {
        Ok(bytes) => parse_doc(bytes),
        Err(error) if error.kind() == io::ErrorKind::NotFound => ReadOutcome::Missing,
        Err(error) => ReadOutcome::Corrupt(format!("could not read {}: {error}", path.display())),
    }
}

/// Validate and decode `bytes` (never [`ReadOutcome::Missing`]).
#[must_use]
pub fn parse_doc<D: ProtocolDoc>(bytes: Vec<u8>) -> ReadOutcome<D> {
    let value: Value = match serde_json::from_slice(&bytes) {
        Ok(value) => value,
        Err(error) => {
            return ReadOutcome::Corrupt(format!(
                "invalid JSON at line {} col {}: {error}",
                error.line(),
                error.column()
            ));
        }
    };
    match D::validate(&value) {
        Verdict::Newer(message) => return ReadOutcome::Newer(message),
        Verdict::Invalid(errors) => return ReadOutcome::Corrupt(errors.join("; ")),
        Verdict::Valid => {}
    }
    match serde_json::from_slice::<D>(&bytes) {
        Ok(doc) => ReadOutcome::Valid { doc, bytes },
        Err(error) => ReadOutcome::Corrupt(error.to_string()),
    }
}

/// Why an update wrote nothing.
#[derive(Debug)]
pub enum StoreError {
    /// The lock could not be taken.
    Lock(LockError),
    /// The file on disk is corrupt.
    Corrupt(String),
    /// The file on disk is a newer version.
    Newer(String),
    /// The change would produce an invalid document.
    Invalid(Vec<String>),
    /// Writing failed.
    Io(io::Error),
}

impl std::fmt::Display for StoreError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Lock(error) => write!(formatter, "{error}"),
            Self::Corrupt(message) | Self::Newer(message) => write!(formatter, "{message}"),
            Self::Invalid(errors) => write!(formatter, "invalid change: {}", errors.join("; ")),
            Self::Io(error) => write!(formatter, "{error}"),
        }
    }
}

/// The outcome of a successful update.
#[derive(Debug)]
pub struct Written<R> {
    /// What the change closure returned.
    pub result: R,
    /// The file's bytes after the update.
    pub bytes: Vec<u8>,
    /// Whether the document changed (and so was written).
    pub changed: bool,
}

/// Lock `path`, re-read it, apply `change` to that fresh copy, validate the
/// whole document, and write it atomically when it changed.
pub fn update_doc<D: ProtocolDoc, R>(
    path: &Path,
    options: &LockOptions,
    change: impl FnOnce(&mut D) -> R,
) -> Result<Written<R>, StoreError> {
    update_doc_after(path, options, change, || {})
}

/// Update a document and record a companion action before releasing its lock.
pub(crate) fn update_doc_after<D: ProtocolDoc, R>(
    path: &Path,
    options: &LockOptions,
    change: impl FnOnce(&mut D) -> R,
    committed: impl FnOnce(),
) -> Result<Written<R>, StoreError> {
    let _guard = lock::acquire(&lock::lock_path_for(path), options).map_err(StoreError::Lock)?;
    let (before, before_bytes) = match read_doc::<D>(path) {
        ReadOutcome::Missing => (D::empty(), None),
        ReadOutcome::Valid { doc, bytes } => (doc, Some(bytes)),
        ReadOutcome::Corrupt(message) => return Err(StoreError::Corrupt(message)),
        ReadOutcome::Newer(message) => return Err(StoreError::Newer(message)),
    };
    let mut doc = before.clone();
    let result = change(&mut doc);
    if before_bytes.is_some() && doc == before {
        let bytes = before_bytes.unwrap_or_default();
        committed();
        return Ok(Written {
            result,
            bytes,
            changed: false,
        });
    }
    let bytes = checked_bytes(&doc)?;
    fs_secure::write_atomic(path, &bytes).map_err(StoreError::Io)?;
    committed();
    Ok(Written {
        result,
        bytes,
        changed: true,
    })
}

fn checked_bytes<D: ProtocolDoc>(doc: &D) -> Result<Vec<u8>, StoreError> {
    let bytes = json_format::to_pretty_bytes(doc)
        .map_err(|error| StoreError::Invalid(vec![error.to_string()]))?;
    let value: Value = serde_json::from_slice(&bytes)
        .map_err(|error| StoreError::Invalid(vec![error.to_string()]))?;
    match D::validate(&value) {
        Verdict::Valid => Ok(bytes),
        Verdict::Newer(message) => Err(StoreError::Invalid(vec![message])),
        Verdict::Invalid(errors) => Err(StoreError::Invalid(errors)),
    }
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;

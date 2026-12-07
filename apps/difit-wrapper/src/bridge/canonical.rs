//! Stat-gated reads for canonical threads.
//!
//! Stat the file each tick and re-read on a change. Corrupt or newer files
//! disable reads from the bridge cache and all canonical writes.

use std::path::PathBuf;

use crate::protocol::store::{self, FileStamp, ReadOutcome};
use crate::protocol::threads::ThreadsDoc;

/// What the bridge may do with `threads.json`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CanonicalState {
    /// Storage is disabled for the session.
    Disabled,
    /// A valid document (empty when the file is missing).
    Writable(ThreadsDoc),
    /// Corrupt or newer: the reason.
    ReadOnly(String),
}

/// The stat-gated cache.
#[derive(Debug)]
pub struct CanonicalCache {
    path: Option<PathBuf>,
    stamp: Option<FileStamp>,
    read_once: bool,
    own_bytes: Option<Vec<u8>>,
    state: CanonicalState,
}

impl CanonicalCache {
    /// A cache for `path` (`None` when storage is disabled).
    #[must_use]
    pub const fn new(path: Option<PathBuf>) -> Self {
        let state = if path.is_some() {
            CanonicalState::Writable(ThreadsDoc::empty())
        } else {
            CanonicalState::Disabled
        };
        Self {
            path,
            stamp: None,
            read_once: false,
            own_bytes: None,
            state,
        }
    }

    /// Re-read when the stamp moved since the last read.
    pub fn refresh(&mut self) {
        let Some(path) = self.path.clone() else {
            return;
        };
        let stamp = store::stamp(&path);
        if self.read_once && stamp == self.stamp {
            return;
        }
        self.read_once = true;
        self.stamp = stamp;
        let outcome = store::read_doc::<ThreadsDoc>(&path);
        if let ReadOutcome::Valid { bytes, .. } = &outcome
            && self.own_bytes.as_deref() == Some(bytes.as_slice())
        {
            return;
        }
        self.own_bytes = None;
        self.state = match outcome {
            ReadOutcome::Missing => CanonicalState::Writable(ThreadsDoc::empty()),
            ReadOutcome::Valid { doc, .. } => CanonicalState::Writable(doc),
            ReadOutcome::Corrupt(reason) => {
                CanonicalState::ReadOnly(format!("{} is corrupt: {reason}", path.display()))
            }
            ReadOutcome::Newer(reason) => {
                CanonicalState::ReadOnly(format!("{} needs a newer dif: {reason}", path.display()))
            }
        };
    }

    /// Record the app's own write.
    pub fn note_written(&mut self, doc: ThreadsDoc, bytes: Vec<u8>) {
        self.own_bytes = Some(bytes);
        self.state = CanonicalState::Writable(doc);
    }

    /// Enter read-only mode (a write found the file corrupt or newer).
    pub fn note_read_only(&mut self, reason: String) {
        self.read_once = false;
        self.own_bytes = None;
        self.state = CanonicalState::ReadOnly(reason);
    }

    /// The current state.
    #[must_use]
    pub const fn state(&self) -> &CanonicalState {
        &self.state
    }

    /// The document when writable.
    #[must_use]
    pub const fn writable(&self) -> Option<&ThreadsDoc> {
        match &self.state {
            CanonicalState::Writable(doc) => Some(doc),
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::lock::LockOptions;
    use crate::protocol::store::update_doc;

    #[test]
    fn missing_reads_as_empty_and_disabled_has_no_document() {
        let tmp = tempfile::tempdir().unwrap();
        let mut cache = CanonicalCache::new(Some(tmp.path().join("threads.json")));
        cache.refresh();
        assert_eq!(cache.writable(), Some(&ThreadsDoc::empty()));
        assert!(!tmp.path().join("threads.json").exists());
        let mut disabled = CanonicalCache::new(None);
        disabled.refresh();
        assert_eq!(disabled.state(), &CanonicalState::Disabled);
    }

    #[test]
    fn corrupt_is_read_only_until_fixed() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.json");
        std::fs::write(&path, "{").unwrap();
        let mut cache = CanonicalCache::new(Some(path.clone()));
        cache.refresh();
        assert!(
            matches!(cache.state(), CanonicalState::ReadOnly(reason) if reason.contains("threads.json"))
        );
        std::fs::write(&path, "{\"version\": 1, \"threads\": []}\n").unwrap();
        cache.refresh();
        assert_eq!(cache.writable(), Some(&ThreadsDoc::empty()));
    }

    #[test]
    fn its_own_write_is_recognized_and_a_later_external_write_is_seen() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.json");
        let mut cache = CanonicalCache::new(Some(path.clone()));
        cache.refresh();
        let written = update_doc::<ThreadsDoc, ()>(&path, &LockOptions::default(), |_| {}).unwrap();
        cache.note_written(ThreadsDoc::empty(), written.bytes);
        cache.refresh();
        assert_eq!(cache.writable(), Some(&ThreadsDoc::empty()));
        std::fs::write(&path, "{\"version\": 2, \"threads\": []}\n").unwrap();
        cache.refresh();
        assert!(matches!(cache.state(), CanonicalState::ReadOnly(_)));
    }

    #[test]
    fn externally_restoring_our_previous_bytes_refreshes_the_document() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("threads.json");
        let own = ThreadsDoc::empty();
        let own_bytes = br#"{"version":1,"threads":[]}"#;
        std::fs::write(&path, own_bytes).unwrap();
        let mut cache = CanonicalCache::new(Some(path.clone()));
        cache.note_written(own.clone(), own_bytes.to_vec());
        cache.refresh();
        std::fs::write(&path, br#"{"version":2,"threads":[]}"#).unwrap();
        cache.refresh();
        assert!(matches!(cache.state(), CanonicalState::ReadOnly(_)));
        std::fs::write(&path, own_bytes).unwrap();
        cache.refresh();
        assert_eq!(cache.writable(), Some(&own));
    }
    #[test]
    fn restoring_prior_bytes_after_a_locked_read_error_recovers() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.json");
        let written = update_doc::<ThreadsDoc, ()>(&path, &LockOptions::default(), |_| {}).unwrap();
        let mut cache = CanonicalCache::new(Some(path));
        cache.note_written(ThreadsDoc::empty(), written.bytes);
        cache.refresh();
        cache.note_read_only("concurrent invalid document".into());
        cache.refresh();
        assert_eq!(cache.writable(), Some(&ThreadsDoc::empty()));
    }
}

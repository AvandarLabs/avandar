//! The comments held for "Send all", kept on disk so quitting `dif` does not
//! lose them.
//!
//! A relaunch seeds every comment difit already holds as the dispatch
//! baseline, which would otherwise fold a held comment in with the ones the
//! LLM has already seen: it would stay visible in the browser but never reach
//! the LLM. The held message ids are saved to the viewer-private `held.json` whenever the queue
//! changes, and the next launch restores them as still held.

use std::fs;
use std::path::PathBuf;

/// The held message ids for one review and the file they persist to.
pub struct HeldComments {
    path: Option<PathBuf>,
    saved: Vec<String>,
}

impl HeldComments {
    /// Read the held ids saved at `path`. A missing, unreadable, or absent
    /// (`None`, storage disabled) file means nothing is held.
    #[must_use]
    pub fn load(path: Option<PathBuf>) -> Self {
        let saved = path
            .as_ref()
            .and_then(|path| fs::read_to_string(path).ok())
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default();
        Self { path, saved }
    }

    /// The held message ids as last saved.
    #[must_use]
    pub fn ids(&self) -> &[String] {
        &self.saved
    }

    /// Save `held` when it differs from what was last saved. An empty queue
    /// removes the file. Without a path the queue lives in memory only.
    pub fn save(&mut self, held: &[String]) {
        if self.saved == held {
            return;
        }
        let written = self
            .path
            .as_ref()
            .map_or(Ok(()), |path| write_held(path, held));
        if written.is_ok() {
            self.saved = held.to_vec();
        }
    }
}

fn write_held(path: &std::path::Path, held: &[String]) -> std::io::Result<()> {
    if held.is_empty() {
        return crate::protocol::fs_secure::remove_if_exists(path);
    }
    let text = serde_json::to_string_pretty(held).map_err(std::io::Error::other)?;
    crate::protocol::fs_secure::write_atomic(path, text.as_bytes())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ids(values: &[&str]) -> Vec<String> {
        values.iter().map(|&value| value.to_owned()).collect()
    }

    #[test]
    fn saved_ids_are_restored_by_the_next_load() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("r-difit-dot-held.json");
        HeldComments::load(Some(path.clone())).save(&ids(&["m1", "m2"]));
        assert_eq!(HeldComments::load(Some(path)).ids(), ids(&["m1", "m2"]));
    }

    #[test]
    fn an_empty_queue_removes_the_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("r-difit-dot-held.json");
        let mut held = HeldComments::load(Some(path.clone()));
        held.save(&ids(&["m1"]));
        held.save(&[]);
        assert!(!path.exists());
        assert!(HeldComments::load(Some(path)).ids().is_empty());
    }

    #[test]
    fn an_unreadable_file_holds_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("r-difit-dot-held.json");
        fs::write(&path, "not json").unwrap();
        assert!(HeldComments::load(Some(path)).ids().is_empty());
    }

    #[test]
    fn saved_ids_are_owner_only_and_an_in_memory_queue_writes_nothing() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("held.json");
        HeldComments::load(Some(path.clone())).save(&ids(&["m1"]));
        assert_eq!(
            std::fs::metadata(&path).unwrap().permissions().mode() & 0o777,
            0o600
        );
        let mut in_memory = HeldComments::load(None);
        in_memory.save(&ids(&["m2"]));
        assert_eq!(in_memory.ids(), ids(&["m2"]));
    }
}

//! Preparing the review directory and its private directory at launch.
//!
//! When they cannot be created, storage is disabled for the session: difit and the
//! shell still run, but nothing is written under the review state root.

use std::path::{Path, PathBuf};

use super::paths::ViewerPaths;
use crate::protocol::addressing::ReviewPaths;
use crate::protocol::fs_secure;

/// Whether this launch may write review state.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StorageStatus {
    /// Both directories exist with mode `0700`.
    Ready,
    /// Creation failed: the review directory and the error.
    Disabled(String),
}

/// The canonical and private locations of one review, and whether they are usable.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReviewStorage {
    /// Canonical paths.
    pub paths: ReviewPaths,
    /// Private paths.
    pub viewer: ViewerPaths,
    /// Ready or disabled.
    pub status: StorageStatus,
}

impl ReviewStorage {
    /// Create the review and private directories (`0700`) for `paths`.
    #[must_use]
    pub fn prepare(paths: ReviewPaths) -> Self {
        let viewer = ViewerPaths::new(&paths.review_dir);
        let created = fs_secure::ensure_secure_dir(&paths.xdg_state_root, &paths.review_dir)
            .and_then(|()| fs_secure::ensure_secure_dir(&paths.review_dir, &viewer.dir));
        let status = match created {
            Ok(()) => StorageStatus::Ready,
            Err(error) => {
                StorageStatus::Disabled(format!("{}: {error}", paths.review_dir.display()))
            }
        };
        Self {
            paths,
            viewer,
            status,
        }
    }

    /// Whether review state may be written.
    #[must_use]
    pub const fn is_ready(&self) -> bool {
        matches!(self.status, StorageStatus::Ready)
    }

    /// `path` when storage is ready, else `None` (keep that state in memory).
    #[must_use]
    pub fn when_ready(&self, path: &Path) -> Option<PathBuf> {
        self.is_ready().then(|| path.to_path_buf())
    }
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;
    use crate::protocol::addressing::{AddressInputs, create_review_paths_from_inputs};

    fn paths_under(state: &Path) -> ReviewPaths {
        let state_text = state.display().to_string();
        create_review_paths_from_inputs(&AddressInputs {
            xdg_state_home: Some(&state_text),
            home: Path::new("/nonexistent-home"),
            origin_url: Some("git@github.com:o/r.git"),
            common_git_dir: Path::new("/w/r/.git"),
            branch: "feat/x",
            comparison: "develop",
        })
        .unwrap()
    }

    #[test]
    fn prepares_owner_only_review_and_private_directories() {
        let tmp = tempfile::tempdir().unwrap();
        let storage = ReviewStorage::prepare(paths_under(&tmp.path().join("state")));
        assert!(storage.is_ready());
        for dir in [&storage.paths.review_dir, &storage.viewer.dir] {
            let mode = std::fs::metadata(dir).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o700, "{}", dir.display());
        }
        assert!(storage.when_ready(&storage.viewer.held).is_some());
    }

    #[test]
    fn an_uncreatable_directory_disables_storage_with_the_path_and_error() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::write(tmp.path().join("state"), "a file, not a directory").unwrap();
        let storage = ReviewStorage::prepare(paths_under(&tmp.path().join("state")));
        let StorageStatus::Disabled(reason) = &storage.status else {
            panic!("expected disabled storage");
        };
        assert!(
            reason.contains(&storage.paths.review_dir.display().to_string()),
            "{reason}"
        );
        assert!(storage.when_ready(&storage.viewer.held).is_none());
    }
}

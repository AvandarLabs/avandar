//! Owner-only directories (`0700`) and files (`0600`), exclusive creation, and
//! atomic replacement through a unique sibling temporary file.

use std::fs::{self, DirBuilder, File, OpenOptions, Permissions};
use std::io::{self, Write};
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

/// Mode for every directory created under the review state root.
pub const DIR_MODE: u32 = 0o700;
/// Mode for every file written under the review state root.
pub const FILE_MODE: u32 = 0o600;

/// Create `dir` and any missing ancestors up to and including `root` with
/// [`DIR_MODE`], then set `dir` itself to [`DIR_MODE`]. Ancestors above
/// `root` are created with the default mode.
pub fn ensure_secure_dir(root: &Path, dir: &Path) -> io::Result<()> {
    if let Some(parent) = root.parent() {
        fs::create_dir_all(parent)?;
    }
    DirBuilder::new()
        .recursive(true)
        .mode(DIR_MODE)
        .create(dir)?;
    fs::set_permissions(dir, Permissions::from_mode(DIR_MODE))
}

/// Create `path` exclusively with [`FILE_MODE`], write `bytes`, and sync it.
pub fn write_new_file(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(FILE_MODE)
        .open(path)?;
    file.write_all(bytes)?;
    file.sync_all()
}

/// Replace `target` with `bytes` atomically: a unique `0600` sibling
/// `.<name>.<pid>.<uuid>.tmp`, synced, renamed over `target`, then a
/// best-effort sync of the parent directory.
pub fn write_atomic(target: &Path, bytes: &[u8]) -> io::Result<()> {
    let tmp = temp_sibling(target);
    let written = write_new_file(&tmp, bytes).and_then(|()| fs::rename(&tmp, target));
    if written.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    written?;
    if let Some(parent) = target.parent() {
        sync_dir_best_effort(parent);
    }
    Ok(())
}

/// Remove `path`, treating "already gone" as success.
pub fn remove_if_exists(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        other => other,
    }
}

fn temp_sibling(target: &Path) -> PathBuf {
    let name = target.file_name().map_or_else(
        || "file".to_owned(),
        |name| name.to_string_lossy().into_owned(),
    );
    target.with_file_name(format!(
        ".{name}.{}.{}.tmp",
        std::process::id(),
        uuid::Uuid::new_v4().simple()
    ))
}

/// Sync a directory's entries, ignoring any failure.
pub fn sync_dir_best_effort(dir: &Path) {
    if let Ok(handle) = File::open(dir) {
        let _ = handle.sync_all();
    }
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    fn mode(path: &Path) -> u32 {
        std::fs::metadata(path).unwrap().permissions().mode() & 0o777
    }

    #[test]
    fn creates_every_new_directory_owner_only() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("state/ava-review");
        let dir = root.join("o/r/branch/scope");
        ensure_secure_dir(&root, &dir).unwrap();
        for created in [&root, &root.join("o"), &root.join("o/r"), &dir] {
            assert_eq!(mode(created), 0o700, "{}", created.display());
        }
    }

    #[test]
    fn tightens_an_existing_final_directory() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("review");
        std::fs::create_dir(&dir).unwrap();
        std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o755)).unwrap();
        ensure_secure_dir(tmp.path(), &dir).unwrap();
        assert_eq!(mode(&dir), 0o700);
    }

    #[test]
    fn atomic_write_is_owner_only_and_leaves_no_temp_file() {
        let tmp = tempfile::tempdir().unwrap();
        let target = tmp.path().join("threads.json");
        write_atomic(&target, b"one\n").unwrap();
        write_atomic(&target, b"two\n").unwrap();
        assert_eq!(std::fs::read(&target).unwrap(), b"two\n");
        assert_eq!(mode(&target), 0o600);
        let leftovers: Vec<_> = std::fs::read_dir(tmp.path())
            .unwrap()
            .flatten()
            .filter(|entry| entry.file_name().to_string_lossy().ends_with(".tmp"))
            .collect();
        assert!(leftovers.is_empty(), "{leftovers:?}");
    }

    #[test]
    fn create_new_refuses_an_existing_file() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("x.lock");
        write_new_file(&path, b"a").unwrap();
        let error = write_new_file(&path, b"b").unwrap_err();
        assert_eq!(error.kind(), std::io::ErrorKind::AlreadyExists);
    }
}

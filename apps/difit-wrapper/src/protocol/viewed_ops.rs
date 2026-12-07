//! Hash files and invalidate viewed state after content changes.
//!
//! Hashes are computed before `viewed.lock` is taken; under the lock only
//! entries the fresh read still shows VIEWED at the same hash are dismissed.

use std::io;
use std::path::Path;

use rustix::fs::{Mode, OFlags, open};
use sha2::{Digest, Sha256};

use super::addressing::is_safe_repo_path;
use super::lock::LockOptions;
use super::store::{ReadOutcome, StoreError, read_doc, update_doc};
use super::timestamp;
use super::viewed::{ViewedDoc, ViewedEntry, ViewedSource, ViewedStatus};

/// `sha256:<64 lowercase hex>` of `bytes`.
#[must_use]
pub fn sha256_hash(bytes: &[u8]) -> String {
    format!("sha256:{:x}", Sha256::digest(bytes))
}

/// The protocol content hash of `repo_root/path`: `"deleted"` when it does
/// not resolve, the link target's text for a symlink, else the raw bytes.
pub fn content_hash(repo_root: &Path, path: &str) -> io::Result<String> {
    if !is_safe_repo_path(path) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            format!("unsafe path {path:?}"),
        ));
    }
    let full = repo_root.join(path);
    if !full.try_exists()? {
        return Ok("deleted".to_owned());
    }
    if full.symlink_metadata()?.file_type().is_symlink() {
        return Ok(sha256_hash(
            full.read_link()?.as_os_str().as_encoded_bytes(),
        ));
    }
    let fd = open(
        &full,
        OFlags::RDONLY | OFlags::NOFOLLOW | OFlags::NONBLOCK | OFlags::CLOEXEC,
        Mode::empty(),
    )?;
    let mut file = std::fs::File::from(fd);
    if !file.metadata()?.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "expected a regular file",
        ));
    }
    let mut hasher = Sha256::new();
    io::copy(&mut file, &mut hasher)?;
    Ok(format!("sha256:{:x}", hasher.finalize()))
}

/// The entry a local toggle writes: VIEWED at the disk hash, or UNVIEWED.
pub fn toggle_entry(
    repo_root: &Path,
    path: &str,
    viewed: bool,
    now: &str,
) -> io::Result<ViewedEntry> {
    let (state, content_hash) = if viewed {
        (ViewedStatus::Viewed, Some(content_hash(repo_root, path)?))
    } else {
        (ViewedStatus::Unviewed, None)
    };
    Ok(ViewedEntry {
        state,
        content_hash,
        updated_at: now.to_owned(),
        source: ViewedSource::Local,
    })
}

/// A path and the hash it was viewed at.
pub type ViewedAt = (String, String);

/// VIEWED entries with a non-null hash that differs from `current_hash`.
#[must_use]
pub fn changed_since_viewed(
    doc: &ViewedDoc,
    current_hash: impl Fn(&str) -> Option<String>,
) -> Vec<ViewedAt> {
    doc.files
        .iter()
        .filter_map(|(path, entry)| {
            let stored = entry
                .content_hash
                .as_ref()
                .filter(|_| entry.state == ViewedStatus::Viewed)?;
            let current = current_hash(path)?;
            (current != *stored).then(|| (path.to_owned(), stored.clone()))
        })
        .collect()
}

/// Dismiss each `changed` entry `doc` still shows VIEWED at the same hash.
/// Returns the dismissed paths in file order.
pub fn apply_dismissals(doc: &mut ViewedDoc, changed: &[ViewedAt], now: &str) -> Vec<String> {
    let mut dismissed = Vec::new();
    for (path, entry) in doc.files.iter_mut() {
        let unchanged = changed.iter().any(|(changed_path, stored)| {
            changed_path == path
                && entry.state == ViewedStatus::Viewed
                && entry.content_hash.as_ref() == Some(stored)
        });
        if unchanged {
            entry.state = ViewedStatus::Dismissed;
            now.clone_into(&mut entry.updated_at);
            entry.source = ViewedSource::Local;
            dismissed.push(path.to_owned());
        }
    }
    dismissed
}

/// The review protocol refresh: hash outside the lock, then dismiss under
/// `viewed.lock`. A missing file dismisses nothing.
pub fn refresh_dismissals(
    viewed_path: &Path,
    repo_root: &Path,
    lock: &LockOptions,
) -> Result<Vec<String>, StoreError> {
    let doc = match read_doc::<ViewedDoc>(viewed_path) {
        ReadOutcome::Missing => return Ok(Vec::new()),
        ReadOutcome::Valid { doc, .. } => doc,
        ReadOutcome::Corrupt(message) => return Err(StoreError::Corrupt(message)),
        ReadOutcome::Newer(message) => return Err(StoreError::Newer(message)),
    };
    let changed = changed_since_viewed(&doc, |path| content_hash(repo_root, path).ok());
    if changed.is_empty() {
        return Ok(Vec::new());
    }
    let now = timestamp::utc_now();
    update_doc::<ViewedDoc, Vec<String>>(viewed_path, lock, |fresh| {
        apply_dismissals(fresh, &changed, &now)
    })
    .map(|written| written.result)
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;
    use crate::protocol::viewed::ViewedFiles;

    fn entry(state: ViewedStatus, hash: Option<&str>) -> ViewedEntry {
        ViewedEntry {
            state,
            content_hash: hash.map(ToOwned::to_owned),
            updated_at: "2026-12-07T00:00:00Z".into(),
            source: ViewedSource::Github,
        }
    }

    fn quick() -> LockOptions {
        LockOptions {
            timeout: Duration::from_millis(150),
            stale_after: Duration::from_secs(30),
        }
    }

    #[test]
    fn sha256_vectors() {
        assert_eq!(
            sha256_hash(b""),
            "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha256_hash(b"test"),
            "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"
        );
    }

    #[test]
    fn content_hashes_follow_the_protocol() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::write(tmp.path().join("a.txt"), "test").unwrap();
        std::os::unix::fs::symlink("a.txt", tmp.path().join("link")).unwrap();
        assert_eq!(
            content_hash(tmp.path(), "a.txt").unwrap(),
            sha256_hash(b"test")
        );
        assert_eq!(
            content_hash(tmp.path(), "link").unwrap(),
            sha256_hash(b"a.txt"),
            "a symlink hashes its target text"
        );
        assert_eq!(content_hash(tmp.path(), "gone.txt").unwrap(), "deleted");
        assert!(content_hash(tmp.path(), "../escape").is_err());
    }

    #[test]
    fn a_toggle_entry_records_the_disk_hash_or_null() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::write(tmp.path().join("a.txt"), "test").unwrap();
        let viewed = toggle_entry(tmp.path(), "a.txt", true, "2026-12-07T01:00:00Z").unwrap();
        assert_eq!(
            (viewed.state, viewed.source),
            (ViewedStatus::Viewed, ViewedSource::Local)
        );
        assert_eq!(
            viewed.content_hash.as_deref(),
            Some(sha256_hash(b"test").as_str())
        );
        let unviewed = toggle_entry(tmp.path(), "a.txt", false, "2026-12-07T01:00:00Z").unwrap();
        assert_eq!(
            (unviewed.state, unviewed.content_hash),
            (ViewedStatus::Unviewed, None)
        );
    }

    fn prior_review_marks() -> ViewedFiles {
        let mut files = ViewedFiles::default();
        files.insert(
            "same.txt".into(),
            entry(ViewedStatus::Viewed, Some(&sha256_hash(b"same"))),
        );
        files.insert(
            "changed.txt".into(),
            entry(ViewedStatus::Viewed, Some(&sha256_hash(b"before"))),
        );
        files.insert(
            "removed.txt".into(),
            entry(ViewedStatus::Viewed, Some(&sha256_hash(b"x"))),
        );
        files.insert("unhashed.txt".into(), entry(ViewedStatus::Viewed, None));
        files.insert("unviewed.txt".into(), entry(ViewedStatus::Unviewed, None));
        files
    }
    #[test]
    fn refresh_dismisses_only_viewed_entries_whose_disk_hash_changed() {
        let tmp = tempfile::tempdir().unwrap();
        let repo = tmp.path().join("repo");
        std::fs::create_dir(&repo).unwrap();
        for (name, text) in [("same.txt", "same"), ("changed.txt", "after")] {
            std::fs::write(repo.join(name), text).unwrap();
        }
        let files = prior_review_marks();
        let path = tmp.path().join("viewed.json");
        update_doc::<ViewedDoc, ()>(&path, &quick(), |doc| doc.files = files).unwrap();
        let dismissed = refresh_dismissals(&path, &repo, &quick()).unwrap();
        assert_eq!(dismissed, ["changed.txt", "removed.txt"]);
        let ReadOutcome::Valid { doc, .. } = read_doc::<ViewedDoc>(&path) else {
            panic!()
        };
        let changed = doc.files.get("changed.txt").unwrap();
        assert_eq!(
            (changed.state, changed.source),
            (ViewedStatus::Dismissed, ViewedSource::Local)
        );
        assert_eq!(
            changed.content_hash.as_deref(),
            Some(sha256_hash(b"before").as_str()),
            "the prior hash is kept"
        );
        assert_eq!(
            doc.files.get("same.txt").unwrap().state,
            ViewedStatus::Viewed
        );
        assert_eq!(
            doc.files.get("unhashed.txt").unwrap().state,
            ViewedStatus::Viewed
        );
    }

    #[test]
    fn an_entry_another_writer_changed_after_hashing_is_not_dismissed() {
        let mut doc = ViewedDoc::empty();
        doc.files.insert(
            "a.txt".into(),
            entry(ViewedStatus::Viewed, Some("sha256:old")),
        );
        let changed = changed_since_viewed(&doc, |_| Some("sha256:new".to_owned()));
        doc.files
            .insert("a.txt".into(), entry(ViewedStatus::Unviewed, None));
        assert!(apply_dismissals(&mut doc, &changed, "2026-12-07T02:00:00Z").is_empty());
        assert_eq!(
            doc.files.get("a.txt").unwrap().state,
            ViewedStatus::Unviewed
        );
    }

    #[test]
    fn a_corrupt_viewed_json_is_reported_and_kept() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("viewed.json");
        std::fs::write(&path, "{").unwrap();
        assert!(matches!(
            refresh_dismissals(&path, tmp.path(), &quick()),
            Err(StoreError::Corrupt(_))
        ));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "{");
    }
}

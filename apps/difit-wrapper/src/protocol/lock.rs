//! The review protocol `<stem>.lock`: exclusive creation with a holder record,
//! bounded retry with growing backoff, one stale eviction after 30 seconds,
//! and release in a drop guard.
//!
//! Hold it only for one read-modify-write. HTTP and git calls run outside the lock.

use std::fmt;
use std::fs::{self, File, Metadata};
use std::io;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

use super::{fs_secure, timestamp};

const RETRY_MIN: Duration = Duration::from_millis(25);
const RETRY_MAX: Duration = Duration::from_millis(50);

/// How long to wait for a lock and when a lock counts as stale.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LockOptions {
    /// Give up after this long (5 s in production).
    pub timeout: Duration,
    /// Evict a lock whose mtime is older than this, once (30 s in production).
    pub stale_after: Duration,
}

impl Default for LockOptions {
    fn default() -> Self {
        Self {
            timeout: Duration::from_secs(5),
            stale_after: Duration::from_secs(30),
        }
    }
}

/// Why a lock could not be taken.
#[derive(Debug)]
pub enum LockError {
    /// Another live holder kept it for the whole timeout.
    Timeout {
        /// The lockfile.
        path: PathBuf,
        /// `pid=…, createdAt=…` from the lockfile, or `unknown holder`.
        holder: String,
        /// How long this attempt waited.
        waited: Duration,
    },
    /// Creating the lockfile failed for another reason.
    Io {
        /// The lockfile.
        path: PathBuf,
        /// The underlying error.
        source: io::Error,
    },
}

impl fmt::Display for LockError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Timeout {
                path,
                holder,
                waited,
            } => write!(
                formatter,
                "timed out after {:.1}s waiting for {} ({holder})",
                waited.as_secs_f64(),
                path.display()
            ),
            Self::Io { path, source } => {
                write!(
                    formatter,
                    "could not create lock {}: {source}",
                    path.display()
                )
            }
        }
    }
}

impl std::error::Error for LockError {}

/// A held lock. Dropping it removes the lockfile, ignoring "already gone".
#[derive(Debug)]
#[must_use = "dropping the guard releases the lock"]
pub struct LockGuard {
    path: PathBuf,
    file: File,
}

impl Drop for LockGuard {
    fn drop(&mut self) {
        if let Ok(opened) = self.file.metadata() {
            remove_matching_lock(&self.path, &opened);
        }
    }
}

/// `<stem>.lock` beside `target` (`threads.json` -> `threads.lock`).
#[must_use]
pub fn lock_path_for(target: &Path) -> PathBuf {
    target.with_extension("lock")
}

/// Take `lock_path`, retrying every 25 ms (growing by 1.25x to 50 ms) until
/// `options.timeout`, and evicting a stale lockfile at most once.
pub fn acquire(lock_path: &Path, options: &LockOptions) -> Result<LockGuard, LockError> {
    let deadline = Instant::now() + options.timeout;
    let mut delay = RETRY_MIN;
    let mut evicted_once = false;
    loop {
        if let Some(file) = try_create(lock_path)? {
            return Ok(LockGuard {
                path: lock_path.to_path_buf(),
                file,
            });
        }
        if !evicted_once && evict_if_stale(lock_path, options.stale_after) {
            evicted_once = true;
            continue;
        }
        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            return Err(LockError::Timeout {
                path: lock_path.to_path_buf(),
                holder: read_holder(lock_path),
                waited: options.timeout,
            });
        }
        thread::sleep(delay.min(remaining));
        delay = delay.mul_f64(1.25).min(RETRY_MAX);
    }
}

fn try_create(lock_path: &Path) -> Result<Option<File>, LockError> {
    let record = format!(
        "{{\"pid\": {}, \"createdAt\": \"{}\"}}\n",
        std::process::id(),
        timestamp::utc_now()
    );
    match fs_secure::write_new_file(lock_path, record.as_bytes()) {
        Ok(file) => Ok(Some(file)),
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists => Ok(None),
        Err(source) => Err(LockError::Io {
            path: lock_path.to_path_buf(),
            source,
        }),
    }
}

/// Remove the lockfile when its mtime is older than `stale_after`. Returns
/// whether the lock is gone (removed, or already missing).
fn evict_if_stale(lock_path: &Path, stale_after: Duration) -> bool {
    let entry = match fs::symlink_metadata(lock_path) {
        Ok(entry) => entry,
        Err(error) => return error.kind() == io::ErrorKind::NotFound,
    };
    let Ok(modified) = entry.modified() else {
        return false;
    };
    if !entry.is_file()
        || SystemTime::now()
            .duration_since(modified)
            .unwrap_or_default()
            <= stale_after
    {
        return false;
    }
    remove_matching_lock(lock_path, &entry)
}

fn remove_matching_lock(path: &Path, expected: &Metadata) -> bool {
    match fs::symlink_metadata(path) {
        Ok(entry) => {
            if entry.dev() != expected.dev()
                || entry.ino() != expected.ino()
                || entry.modified().ok() != expected.modified().ok()
            {
                return false;
            }
        }
        Err(error) => return error.kind() == io::ErrorKind::NotFound,
    }
    // The review protocol uses pathname unlink. Recheck immediately before it
    // to avoid removing an observed replacement or a refreshed lock.
    fs_secure::remove_if_exists(path).is_ok()
}

fn read_holder(lock_path: &Path) -> String {
    let record = fs::read_to_string(lock_path)
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok());
    record.map_or_else(
        || "unknown holder".to_owned(),
        |value| format!("pid={}, createdAt={}", value["pid"], value["createdAt"]),
    )
}

#[cfg(test)]
mod tests {
    use std::fs::File;
    use std::os::unix::fs::PermissionsExt;
    use std::time::{Duration, SystemTime};

    use super::*;

    fn quick() -> LockOptions {
        LockOptions {
            timeout: Duration::from_millis(150),
            stale_after: Duration::from_secs(30),
        }
    }

    #[test]
    fn the_lock_path_swaps_the_extension() {
        assert_eq!(
            lock_path_for(Path::new("/r/threads.json")),
            PathBuf::from("/r/threads.lock")
        );
    }

    #[test]
    fn acquiring_writes_an_owner_only_holder_record_and_dropping_removes_it() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.lock");
        let guard = acquire(&path, &quick()).unwrap();
        let record: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(record["pid"], std::process::id());
        assert!(crate::protocol::timestamp::is_rfc3339_with_tz(
            record["createdAt"].as_str().unwrap()
        ));
        let mode = std::fs::metadata(&path).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o600);
        drop(guard);
        assert!(!path.exists());
    }

    #[test]
    fn a_live_lock_times_out_naming_the_path_and_holder_and_is_never_removed() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("viewed.lock");
        std::fs::write(
            &path,
            "{\"pid\": 4242, \"createdAt\": \"2026-12-07T00:00:00Z\"}\n",
        )
        .unwrap();
        let error = acquire(&path, &quick()).unwrap_err();
        let message = error.to_string();
        assert!(message.contains(&path.display().to_string()), "{message}");
        assert!(message.contains("pid=4242"), "{message}");
        assert!(matches!(error, LockError::Timeout { .. }));
        assert!(std::fs::read_to_string(&path).unwrap().contains("4242"));
    }

    #[test]
    fn a_stale_lock_is_evicted_once() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.lock");
        std::fs::write(&path, "{\"pid\": 4242}\n").unwrap();
        File::options()
            .write(true)
            .open(&path)
            .unwrap()
            .set_modified(SystemTime::now() - Duration::from_secs(60))
            .unwrap();
        let guard = acquire(&path, &quick()).unwrap();
        assert!(
            std::fs::read_to_string(&path)
                .unwrap()
                .contains(&std::process::id().to_string())
        );
        drop(guard);
    }

    #[test]
    fn a_held_lock_blocks_a_second_acquire_until_released() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.lock");
        let first = acquire(&path, &quick()).unwrap();
        assert!(acquire(&path, &quick()).is_err());
        drop(first);
        drop(acquire(&path, &quick()).unwrap());
    }

    #[test]
    fn dropping_an_evicted_guard_preserves_the_successor() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.lock");
        let original = acquire(&path, &quick()).unwrap();
        std::fs::remove_file(&path).unwrap();
        let successor = acquire(&path, &quick()).unwrap();
        drop(original);
        assert!(path.exists());
        drop(successor);
        assert!(!path.exists());
    }

    #[test]
    fn releasing_a_lock_someone_removed_is_harmless() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.lock");
        let guard = acquire(&path, &quick()).unwrap();
        std::fs::remove_file(&path).unwrap();
        drop(guard);
    }
}

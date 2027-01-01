//! One-shot crash checkpoints for sync replay tests.

use std::fs;
use std::io::Write as _;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::Duration;

/// Synchronization barrier point where tests may hard-kill the host process.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BarrierPoint {
    /// Immediately after `Core::submit` commits to `SQLite`, before any upstream send.
    AfterLocalCommit,
    /// After the operation is marked `sending`, before the request leaves.
    BeforeDispatch,
    /// After `PostgreSQL` applied the request, before it commits.
    AfterDispatch,
    /// After `PostgreSQL` commits `public.sync_apply`, before the reply
    /// returns to `sync-core`.
    AfterServerCommit,
    /// After `PostgreSQL` answers a pull request, before `sync-core` gets the
    /// reply.
    AfterPullReply,
}

impl BarrierPoint {
    /// Parses a barrier point identifier from an environment variable.
    #[must_use]
    pub fn from_env_value(raw: &str) -> Option<Self> {
        match raw.trim() {
            "after_local_commit" => Some(Self::AfterLocalCommit),
            "before_dispatch" => Some(Self::BeforeDispatch),
            "after_dispatch" => Some(Self::AfterDispatch),
            "after_server_commit" => Some(Self::AfterServerCommit),
            "after_pull_reply" => Some(Self::AfterPullReply),
            _ => None,
        }
    }

    /// Returns the wire/environment identifier for this barrier point.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::AfterLocalCommit => "after_local_commit",
            Self::BeforeDispatch => "before_dispatch",
            Self::AfterDispatch => "after_dispatch",
            Self::AfterServerCommit => "after_server_commit",
            Self::AfterPullReply => "after_pull_reply",
        }
    }
}

/// File-backed synchronization barrier that signals readiness and parks until killed or released.
#[derive(Debug)]
pub struct BarrierHook {
    point: BarrierPoint,
    dir: PathBuf,
    fired: AtomicBool,
}

impl BarrierHook {
    /// Creates a new one-shot barrier hook writing its marker under `dir`.
    #[must_use]
    pub const fn new(point: BarrierPoint, dir: PathBuf) -> Self {
        Self {
            point,
            dir,
            fired: AtomicBool::new(false),
        }
    }

    /// Signals `reached` and blocks until `release` appears (or the process is killed)
    /// when `point` matches the configured barrier.
    pub fn trigger_if(&self, point: BarrierPoint) {
        if self.point != point {
            return;
        }
        if self.fired.swap(true, Ordering::SeqCst) {
            return;
        }

        let tmp_path = self.dir.join("reached.tmp");
        let final_path = self.dir.join("reached");
        if let Ok(mut file) = fs::File::create(&tmp_path) {
            let _ = file.write_all(point.as_str().as_bytes());
            let _ = file.sync_all();
            let _ = fs::rename(&tmp_path, &final_path);
        }

        let release_path = self.dir.join("release");
        while !release_path.exists() {
            thread::sleep(Duration::from_millis(10));
        }
    }
}

//! Synchronize difit, the protocol store, and the linked PR.
//!
//! Background poller. Each tick fetches difit's comments once, then either
//! seeds a new comment session (skipping the GitHub pass and the reconcile,
//! so neither reads an empty session as mass deletion) or runs the GitHub
//! pass, refreshes the private PR content, and runs the threads bridge. The
//! latest snapshot is published for the TUI.

use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use serde_json::Value;

use super::imports::Snapshot;
use crate::bridge::difit_shape::DifitSnapshot;
use crate::bridge::sync::BridgeSync;
use crate::github::content::content_from_snapshot;
use crate::github::registry::SharedRegistry;
use crate::github::sync::GithubSync;

/// The GitHub sync pass, behind a trait so the seed-tick rule is testable.
pub trait GithubPass: Send {
    /// Run one pass against `snapshot`.
    fn tick(&mut self, snapshot: &Snapshot);
}

impl GithubPass for GithubSync {
    fn tick(&mut self, snapshot: &Snapshot) {
        Self::tick(self, snapshot);
    }
}

/// Everything a tick drives.
pub struct PollerParts {
    /// The GitHub pass (`None` in tests that do not need it).
    pub github: Option<Box<dyn GithubPass>>,
    /// The private registry and PR content.
    pub registry: SharedRegistry,
    /// The threads bridge.
    pub bridge: BridgeSync,
}

/// Handle to the running poller thread and the latest snapshot it has seen.
pub struct Poller {
    latest: Arc<Mutex<Option<Snapshot>>>,
    stop: Arc<AtomicBool>,
    handle: Option<JoinHandle<()>>,
}

impl Poller {
    /// Poll difit on `port` every `interval` until [`Poller::stop`] or drop.
    #[must_use]
    pub fn start(port: u16, interval: Duration, mut parts: PollerParts) -> Self {
        let latest = Arc::new(Mutex::new(None));
        let stop = Arc::new(AtomicBool::new(false));
        let handle = {
            let latest = Arc::clone(&latest);
            let stop = Arc::clone(&stop);
            thread::spawn(move || run(port, interval, &latest, &stop, &mut parts))
        };
        Self {
            latest,
            stop,
            handle: Some(handle),
        }
    }

    /// A clone of the most recent snapshot, if any has been fetched.
    #[must_use]
    pub fn latest(&self) -> Option<Snapshot> {
        self.latest.lock().ok().and_then(|guard| guard.clone())
    }

    /// Signal the thread to stop and join it.
    pub fn stop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Some(handle) = self.handle.take() {
            let _ = handle.join();
        }
    }
}

impl Drop for Poller {
    fn drop(&mut self) {
        self.stop();
    }
}

fn run(
    port: u16,
    interval: Duration,
    latest: &Arc<Mutex<Option<Snapshot>>>,
    stop: &Arc<AtomicBool>,
    parts: &mut PollerParts,
) {
    let url = format!("http://localhost:{port}/api/comments-json");
    while !stop.load(Ordering::Relaxed) {
        if let Some(snapshot) = fetch(&url).and_then(|raw| tick(parts, &raw))
            && let Ok(mut slot) = latest.lock()
        {
            *slot = Some(snapshot);
        }
        sleep_interruptible(interval, stop);
    }
}

/// One tick against difit's raw `/api/comments-json` answer.
fn tick(parts: &mut PollerParts, raw: &Value) -> Option<Snapshot> {
    let difit: DifitSnapshot = serde_json::from_value(raw.clone()).ok()?;
    let snapshot: Snapshot = serde_json::from_value(raw.clone()).ok()?;
    if parts.bridge.needs_seed(&difit) {
        let content = parts.registry.snapshot().content;
        parts.bridge.seed(&difit, &content);
        return Some(snapshot);
    }
    if let Some(github) = parts.github.as_mut() {
        github.tick(&snapshot);
    }
    let pr_ids: HashSet<String> = parts
        .registry
        .read(|state| state.registry.comments.keys().cloned().collect());
    parts
        .registry
        .set_content(content_from_snapshot(&difit.threads, |id| {
            pr_ids.contains(id)
        }));
    let hidden = parts.registry.github_ids();
    let content = parts.registry.snapshot().content;
    parts
        .bridge
        .tick(&difit, &|id: &str| hidden.contains(id), &content);
    Some(snapshot)
}

fn fetch(url: &str) -> Option<Value> {
    ureq::get(url)
        .config()
        .timeout_global(Some(Duration::from_millis(800)))
        .build()
        .call()
        .ok()?
        .body_mut()
        .read_json::<Value>()
        .ok()
}

/// Sleep `interval`, waking every 100 ms to notice the stop flag.
fn sleep_interruptible(interval: Duration, stop: &Arc<AtomicBool>) {
    let tick = Duration::from_millis(100);
    let mut elapsed = Duration::ZERO;
    while elapsed < interval && !stop.load(Ordering::Relaxed) {
        thread::sleep(tick);
        elapsed += tick;
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicUsize, Ordering};

    use serde_json::json;

    use super::*;
    use crate::bridge::difit_api::DifitComments;
    use crate::bridge::difit_shape::DifitSnapshot;
    use crate::bridge::live::BridgeLive;
    use crate::bridge::sync::{BridgeConfig, BridgeSync};
    use crate::git_watcher::SignatureSource;
    use crate::github::registry::SharedRegistry;
    use crate::protocol::lock::LockOptions;

    struct CountingPass(Arc<AtomicUsize>);

    impl GithubPass for CountingPass {
        fn tick(&mut self, _snapshot: &Snapshot) {
            self.0.fetch_add(1, Ordering::SeqCst);
        }
    }

    struct NullDifit;

    impl DifitComments for NullDifit {
        fn fetch(&self) -> Option<DifitSnapshot> {
            None
        }
        fn save(&self, _threads: &[serde_json::Value], _base_version: i64) -> anyhow::Result<()> {
            Ok(())
        }
        fn diff(&self, _query: &str) -> Option<Vec<u8>> {
            None
        }
    }

    fn parts(passes: &Arc<AtomicUsize>, registry: SharedRegistry) -> PollerParts {
        let config = BridgeConfig {
            threads_path: None,
            guide_path: "/no/guide.json".into(),
            reviewer: "jp".into(),
            lock: LockOptions::default(),
            commit: Box::new(|| None),
            signature: SignatureSource::default(),
            live: BridgeLive::default(),
        };
        PollerParts {
            github: Some(Box::new(CountingPass(Arc::clone(passes)))),
            registry,
            bridge: BridgeSync::new(config, Box::new(NullDifit)),
        }
    }

    #[test]
    fn a_seed_tick_skips_the_github_pass() {
        let passes = Arc::new(AtomicUsize::new(0));
        let mut parts = parts(&passes, SharedRegistry::in_memory());
        let empty = json!({"version": 0, "threads": []});
        tick(&mut parts, &empty);
        assert_eq!(passes.load(Ordering::SeqCst), 0, "the first fetch seeds");
        tick(&mut parts, &empty);
        assert_eq!(passes.load(Ordering::SeqCst), 1);
        tick(&mut parts, &json!({"version": 4, "threads": []}));
        assert_eq!(passes.load(Ordering::SeqCst), 2);
        tick(&mut parts, &empty);
        assert_eq!(
            passes.load(Ordering::SeqCst),
            2,
            "a restarted session seeds again"
        );
    }

    #[test]
    fn a_normal_tick_keeps_pr_content_privately() {
        let passes = Arc::new(AtomicUsize::new(0));
        let registry = SharedRegistry::in_memory();
        registry.mark_pending(&["gh-1".to_owned()]);
        let mut parts = parts(&passes, registry.clone());
        let snapshot = json!({"version": 2, "threads": [
            {"id": "gh-1", "filePath": "a.rs", "position": {"side": "new", "line": 1},
             "messages": [{"id": "gh-1", "body": "pr", "author": "User"}]}]});
        tick(&mut parts, &snapshot);
        tick(&mut parts, &snapshot);
        assert_eq!(registry.snapshot().content.threads.len(), 1);
    }
}

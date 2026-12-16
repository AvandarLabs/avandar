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
use crate::bridge::difit_shape::{DifitSnapshot, message_id, messages, root_message_id, thread_id};
use crate::bridge::sync::BridgeSync;
use crate::github::content::{
    PrContent, content_from_snapshot, merge_private_reply, prefers_stored_message,
};
use crate::github::registry::{Registry, SharedRegistry, SyncStatus};
use crate::github::sync::GithubSync;

/// The GitHub sync pass, behind a trait so the seed-tick rule is testable.
pub trait GithubPass: Send {
    /// A new difit session has no previous browser snapshot.
    fn reset_snapshot(&mut self) {}

    /// Record projections acknowledged since the previous fetch.
    fn note_restorations(&mut self, _snapshot: &Snapshot) {}

    /// Run one pass against `snapshot`.
    fn tick(&mut self, snapshot: &Snapshot, unplaced: &HashSet<String>) -> Option<DifitSnapshot>;
}

impl GithubPass for GithubSync {
    fn reset_snapshot(&mut self) {
        self.reset_previous_snapshot();
    }

    fn note_restorations(&mut self, snapshot: &Snapshot) {
        self.note_restored_snapshot(snapshot);
    }

    fn tick(&mut self, snapshot: &Snapshot, unplaced: &HashSet<String>) -> Option<DifitSnapshot> {
        self.exclude_unplaced(unplaced);
        Self::tick(self, snapshot)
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
        if let Some(snapshot) =
            fetch_for_selection(&url, parts).and_then(|(raw, revision, draft_revision)| {
                tick_at_draft_revision(parts, &raw, revision, draft_revision)
            })
            && let Ok(mut slot) = latest.lock()
        {
            *slot = Some(snapshot);
        }
        sleep_interruptible(interval, stop);
    }
}

fn fetch_for_selection(url: &str, parts: &PollerParts) -> Option<(Value, u64, u64)> {
    let live = parts.bridge.live();
    let _comment_save = live.lock_comment_save();
    let revision = live.read(|live| live.selection_revision);
    let raw = fetch(url, live.comment_query()?)?;
    Some((raw, revision, parts.registry.draft_save_revision()))
}

/// One tick against difit's raw `/api/comments-json` answer.
fn tick_at_draft_revision(
    parts: &mut PollerParts,
    raw: &Value,
    revision: u64,
    draft_revision: u64,
) -> Option<Snapshot> {
    if !parts.bridge.selection_matches(revision) {
        return None;
    }
    let mut difit: DifitSnapshot = serde_json::from_value(raw.clone()).ok()?;
    difit.selection_revision = revision;
    let mut snapshot: Snapshot = serde_json::from_value(raw.clone()).ok()?;
    snapshot.selection_revision = revision;
    parts.bridge.live().pause_dispatch();
    if parts.bridge.needs_seed(&difit) {
        seed_review(parts, &difit);
        return Some(snapshot);
    }
    let withdrawn = parts.bridge.protected_projections(&difit);
    let pull_write_revision = parts.registry.pull_write_revision();
    if let Some(mut acknowledged) = synchronize_pr(parts, &difit, &snapshot, &withdrawn) {
        acknowledged.selection_revision = revision;
        snapshot.threads =
            serde_json::from_value(Value::Array(acknowledged.threads.clone())).ok()?;
        snapshot.version = acknowledged.version;
        difit = acknowledged;
    } else if parts.registry.pull_write_revision() != pull_write_revision {
        return None;
    }
    refresh_pr_content(parts, &difit, &withdrawn, draft_revision);
    let hidden = parts.registry.github_ids();
    let stored = parts.registry.snapshot();
    let content = pr_seed_content(&stored, &parts.registry.pending_pull_removals());
    parts
        .bridge
        .tick(&difit, &|id: &str| hidden.contains(id), &content);
    Some(snapshot)
}

fn seed_review(parts: &mut PollerParts, difit: &DifitSnapshot) {
    if let Some(github) = parts.github.as_mut() {
        github.reset_snapshot();
    }
    let stored = parts.registry.snapshot();
    let pending_removals = parts.registry.pending_pull_removals();
    parts
        .bridge
        .seed(difit, &pr_seed_content(&stored, &pending_removals));
}

fn synchronize_pr(
    parts: &mut PollerParts,
    difit: &DifitSnapshot,
    snapshot: &Snapshot,
    withdrawn: &HashSet<String>,
) -> Option<DifitSnapshot> {
    let restored = parts.bridge.take_restored_projections();
    if let Some(github) = parts.github.as_mut() {
        if !restored.is_empty()
            && let Ok(threads) = serde_json::from_value(Value::Array(restored))
        {
            github.note_restorations(&Snapshot {
                threads,
                ..snapshot.clone()
            });
        }
        if withdrawn.is_empty() {
            github.tick(snapshot, withdrawn)
        } else {
            let observed =
                protected_pr_snapshot(difit, &parts.registry.snapshot(), withdrawn, false);
            let threads = serde_json::from_value(Value::Array(observed.threads))
                .unwrap_or_else(|_| snapshot.threads.clone());
            github.tick(
                &Snapshot {
                    threads,
                    ..snapshot.clone()
                },
                withdrawn,
            )
        }
    } else {
        None
    }
}

fn protected_pr_snapshot(
    difit: &DifitSnapshot,
    stored: &Registry,
    withdrawn: &HashSet<String>,
    include_missing: bool,
) -> DifitSnapshot {
    let mut reconciled = difit.clone();
    for reply in &stored.content.local_replies {
        if !withdrawn.contains(&reply.local_thread_id) {
            continue;
        }
        if let Some(thread) = reconciled
            .threads
            .iter_mut()
            .find(|thread| thread_id(thread) == Some(reply.local_thread_id.as_str()))
            && let Some(messages) = thread["messages"].as_array_mut()
        {
            merge_private_reply(messages, &reply.message, include_missing);
        }
    }
    reconciled
}

fn pr_seed_content(stored: &Registry, excluded: &HashSet<String>) -> PrContent {
    let mut content = stored.content.clone();
    retain_active_pr_comments(&mut content, stored, excluded);
    content
}

fn refresh_pr_content(
    parts: &PollerParts,
    difit: &DifitSnapshot,
    withdrawn: &HashSet<String>,
    draft_revision: u64,
) {
    let stored = parts.registry.snapshot();
    let restored;
    let threads = if withdrawn.is_empty() {
        &difit.threads
    } else {
        restored = protected_pr_snapshot(difit, &stored, withdrawn, true);
        &restored.threads
    };
    let mut content = content_from_snapshot(threads, |id| stored.holds_pr_id(id));
    let held = thread_ids(difit);
    let mut protected = parts.registry.pending_pull_removals();
    // A newly journaled draft can be absent from a different comparison.
    protected.extend(
        stored
            .comments
            .iter()
            .filter(|(_, comment)| {
                comment.status == SyncStatus::Pending && comment.removal.is_none()
            })
            .map(|(id, _)| id.clone()),
    );
    preserve_protected_pr_threads(&mut content, &stored.content, &protected);
    preserve_cached_local_replies(&mut content, &stored.content, &held, &protected);
    retain_active_pr_comments(&mut content, &stored, &HashSet::new());
    parts
        .registry
        .set_content_if_current(content, draft_revision);
}

fn preserve_protected_pr_threads(
    content: &mut PrContent,
    stored: &PrContent,
    protected: &HashSet<String>,
) {
    for cached in &stored.threads {
        if let Some(current) = content
            .threads
            .iter_mut()
            .find(|thread| thread_id(thread) == thread_id(cached))
        {
            if let Some(current_messages) = current["messages"].as_array_mut() {
                for message in messages(cached)
                    .iter()
                    .filter(|message| message_id(message).is_some_and(|id| protected.contains(id)))
                {
                    merge_private_reply(current_messages, message, true);
                }
            }
        } else if messages(cached)
            .iter()
            .any(|message| message_id(message).is_some_and(|id| protected.contains(id)))
        {
            content.threads.push(cached.clone());
        }
    }
}

fn preserve_cached_local_replies(
    content: &mut PrContent,
    stored: &PrContent,
    held_threads: &HashSet<&str>,
    protected: &HashSet<String>,
) {
    for cached in &stored.local_replies {
        let id = message_id(&cached.message);
        let uncertain = id.is_some_and(|id| protected.contains(id));
        let live = content
            .local_replies
            .iter_mut()
            .find(|current| message_id(&current.message) == id);
        if let Some(live) = live {
            if uncertain && prefers_stored_message(&live.message, &cached.message) {
                live.message = cached.message.clone();
            }
        } else if uncertain || !held_threads.contains(cached.local_thread_id.as_str()) {
            content.local_replies.push(cached.clone());
        }
    }
}

fn retain_active_pr_comments(
    content: &mut PrContent,
    stored: &Registry,
    excluded: &HashSet<String>,
) {
    let retained = |id: &str| {
        !excluded.contains(id)
            && stored
                .projected_entry(id)
                .is_some_and(|entry| entry.removal.is_none())
    };
    content
        .threads
        .retain(|thread| root_message_id(thread).is_some_and(retained));
    for thread in &mut content.threads {
        if let Some(messages) = thread["messages"].as_array_mut() {
            messages.retain(|message| message_id(message).is_some_and(retained));
        }
    }
    content
        .local_replies
        .retain(|reply| message_id(&reply.message).is_some_and(retained));
}

fn thread_ids(difit: &DifitSnapshot) -> HashSet<&str> {
    difit.threads.iter().filter_map(thread_id).collect()
}

fn fetch(url: &str, query: Vec<(&str, String)>) -> Option<Value> {
    ureq::get(url)
        .query_pairs(query)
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
#[path = "poller_tests.rs"]
mod tests;

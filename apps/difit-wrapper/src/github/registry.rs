//! GitHub review sync state and PR comment content, persisted in the private
//! `github.json` record.
//!
//! The shell and poller share the registry and live GitHub state. The shell
//! marks PR destinations before saving comments. Every saved mutation is atomic.

use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use serde::{Deserialize, Serialize};

use super::content::PrContent;
use super::pull_state::PullReservation;
use super::session::{Session, SubmitRequest};
use crate::protocol::fs_secure;
use crate::protocol::viewed::ViewedDoc;

/// Where one PR comment is in its lifecycle.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SyncStatus {
    /// Marked for the PR in dif; not on GitHub yet.
    Pending,
    /// In the reviewer's pending GitHub review: visible only to them until the
    /// review is submitted.
    Draft,
    /// Visible on the PR.
    Published,
    /// The last GitHub call failed. Editing the comment retries it.
    Failed,
}

/// A removal made in difit that GitHub has not been told about yet, because it
/// could not be reached.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Removal {
    /// Delete the comment.
    Delete,
    /// Resolve the conversation it opened.
    Resolve,
}

/// One PR comment, keyed by its difit message id.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncedComment {
    pub status: SyncStatus,
    /// The GitHub GraphQL node id of the comment.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub node_id: Option<String>,
    /// The GitHub GraphQL node id of the review thread it belongs to.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thread_id: Option<String>,
    /// Whether it opened its GitHub thread (as opposed to replying in one).
    #[serde(default)]
    pub root: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    /// The body last agreed with GitHub (or last attempted, when failed). A
    /// different body in difit means the reviewer edited the comment; a
    /// different body on GitHub means someone edited it there.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    /// Removed in difit, waiting for GitHub to be reachable.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub removal: Option<Removal>,
}

impl SyncedComment {
    /// A freshly marked comment, not yet posted.
    #[must_use]
    pub const fn pending() -> Self {
        Self {
            status: SyncStatus::Pending,
            node_id: None,
            thread_id: None,
            root: false,
            url: None,
            body: None,
            error: None,
            removal: None,
        }
    }

    /// Whether the comment exists on GitHub (as a draft or published).
    #[must_use]
    pub const fn is_on_github(&self) -> bool {
        matches!(self.status, SyncStatus::Draft | SyncStatus::Published)
    }
}

const fn registry_version() -> u32 {
    1
}

/// The persisted private record: version 1.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Registry {
    /// Always 1.
    #[serde(default = "registry_version")]
    pub version: u32,
    /// PR comment lifecycle records keyed by difit message ID.
    #[serde(default)]
    pub comments: BTreeMap<String, SyncedComment>,
    /// Private IDs and bodies reserved before a GitHub pull is acknowledged.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub(super) pull_reservations: BTreeMap<String, PullReservation>,
    /// GitHub-origin removals awaiting acknowledgment, with affected message IDs.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub(super) pending_pull_removals: BTreeMap<String, Vec<String>>,
    /// Viewed-file changes GitHub does not have yet: the latest per path.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub queued_viewed: BTreeMap<String, bool>,
    /// Last observed canonical viewed state, retained across offline relaunches.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub viewed_baseline: Option<ViewedDoc>,
    /// The last PR lookup found no open PR, including before a relaunch.
    #[serde(default)]
    pub viewed_unlinked: bool,
    /// A review submit the browser asked for that GitHub has not taken yet.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub queued_submit: Option<SubmitRequest>,
    /// PR comment content, so PR comments survive a relaunch.
    #[serde(default)]
    pub content: PrContent,
}

impl Default for Registry {
    fn default() -> Self {
        Self {
            version: 1,
            comments: BTreeMap::new(),
            pull_reservations: BTreeMap::new(),
            pending_pull_removals: BTreeMap::new(),
            queued_viewed: BTreeMap::new(),
            viewed_baseline: None,
            viewed_unlinked: false,
            queued_submit: None,
            content: PrContent::default(),
        }
    }
}

impl Registry {
    pub(crate) fn holds_pr_id(&self, id: &str) -> bool {
        self.comments.contains_key(id) || self.pull_reservations.contains_key(id)
    }

    /// The difit message id mapped to GitHub comment `node_id`, if any.
    #[must_use]
    pub fn message_for_node(&self, node_id: &str) -> Option<&str> {
        self.comments
            .iter()
            .find(|(_, entry)| entry.node_id.as_deref() == Some(node_id))
            .map(|(id, _)| id.as_str())
    }

    /// How many comments still wait for a review submit (marked or drafted).
    /// A draft already removed in difit does not count.
    #[must_use]
    pub fn draft_count(&self) -> usize {
        self.count_matching(|c| {
            c.removal.is_none() && matches!(c.status, SyncStatus::Pending | SyncStatus::Draft)
        })
    }

    /// How many comments GitHub rejected.
    #[must_use]
    pub fn failed_count(&self) -> usize {
        self.count_matching(|c| c.status == SyncStatus::Failed)
    }

    /// How many comments are not on GitHub yet.
    #[must_use]
    pub fn unposted_count(&self) -> usize {
        self.count_matching(|c| c.status == SyncStatus::Pending)
    }

    fn count_matching(&self, matches: impl Fn(&SyncedComment) -> bool) -> usize {
        self.comments.values().filter(|c| matches(c)).count()
    }
}

/// Everything the lock guards: the persisted registry and the session.
#[derive(Debug, Default)]
pub struct State {
    pub registry: Registry,
    pub session: Session,
}

/// The state shared between the web shell and the poller, saved to `path`
/// (`0600`, atomic) on every change unless it lives in memory only.
#[derive(Debug, Clone)]
pub struct SharedRegistry {
    inner: Arc<Mutex<State>>,
    path: PathBuf,
    persist: bool,
    load_notice: Arc<Mutex<Option<String>>>,
}

impl SharedRegistry {
    /// Load the record at `path`. A missing file starts empty; an unreadable,
    /// corrupt, or newer one is moved aside to `<name>.corrupt`, starts empty,
    /// and leaves a notice for the log.
    #[must_use]
    pub fn load(path: PathBuf) -> Self {
        let (registry, persist, notice) = read_registry(&path);
        Self::with(registry, path, persist, notice)
    }

    /// A record kept in memory only (storage disabled).
    #[must_use]
    pub fn in_memory() -> Self {
        Self::with(Registry::default(), PathBuf::new(), false, None)
    }

    fn with(registry: Registry, path: PathBuf, persist: bool, notice: Option<String>) -> Self {
        Self {
            inner: Arc::new(Mutex::new(State {
                registry,
                session: Session::new(),
            })),
            path,
            persist,
            load_notice: Arc::new(Mutex::new(notice)),
        }
    }

    /// Take the load notice, once.
    pub fn take_load_notice(&self) -> Option<String> {
        self.load_notice
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .take()
    }

    /// Replace the PR content, saving only when it changed.
    pub fn set_content(&self, content: PrContent) {
        let mut state = self.lock();
        if state.registry.content != content {
            state.registry.content = content;
            self.save(&state.registry);
        }
    }

    /// Where the registry is persisted.
    #[must_use]
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// A copy of the persisted registry.
    #[must_use]
    pub fn snapshot(&self) -> Registry {
        self.lock().registry.clone()
    }

    /// Read the state under the lock.
    pub fn read<T>(&self, read: impl FnOnce(&State) -> T) -> T {
        read(&self.lock())
    }

    /// Every message id that must never reach the LLM pane: PR comments in any
    /// state, plus comments removed because GitHub deleted or resolved them.
    #[must_use]
    pub fn github_ids(&self) -> HashSet<String> {
        let state = self.lock();
        state
            .registry
            .comments
            .keys()
            .chain(state.registry.pull_reservations.keys())
            .chain(state.session.tombstones.iter())
            .cloned()
            .collect()
    }

    /// Apply `change` to the registry and save it while still holding the lock.
    pub fn update(&self, change: impl FnOnce(&mut Registry)) {
        self.update_state(|state| change(&mut state.registry));
    }

    /// Apply `change` to the whole state, saving the registry afterwards.
    ///
    /// The lock is held through the save on purpose, so two writers can never
    /// interleave their saves out of order.
    #[allow(clippy::significant_drop_tightening)]
    pub fn update_state<T>(&self, change: impl FnOnce(&mut State) -> T) -> T {
        let mut state = self.lock();
        let change_result = change(&mut state);
        self.save(&state.registry);
        change_result
    }

    fn save(&self, registry: &Registry) {
        if self.persist {
            let _ = self.write_registry(registry);
        }
    }

    fn write_registry(&self, registry: &Registry) -> anyhow::Result<()> {
        let bytes = crate::protocol::json_format::to_pretty_bytes(registry)?;
        Ok(fs_secure::write_atomic(&self.path, &bytes)?)
    }

    pub(super) fn journal_pull_removal(
        &self,
        change: impl FnOnce(&mut Registry),
    ) -> anyhow::Result<()> {
        anyhow::ensure!(
            self.persist,
            "private GitHub storage is unavailable for removal recovery"
        );
        let mut state = self.lock();
        let mut journal = state.registry.clone();
        change(&mut journal);
        self.write_registry(&journal)?;
        state.registry = journal;
        drop(state);
        Ok(())
    }

    /// Apply `change` to the session only (nothing to save).
    pub fn session<T>(&self, change: impl FnOnce(&mut Session) -> T) -> T {
        change(&mut self.lock().session)
    }

    fn lock(&self) -> MutexGuard<'_, State> {
        self.inner
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}

fn read_registry(path: &Path) -> (Registry, bool, Option<String>) {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return (Registry::default(), true, None);
        }
        Err(error) => {
            return (
                Registry::default(),
                false,
                Some(format!(
                    "[dif] Could not read the private GitHub record {}: {error}. Keeping this session in memory.",
                    path.display()
                )),
            );
        }
    };
    let decoded = std::str::from_utf8(&bytes)
        .ok()
        .and_then(|text| serde_json::from_str::<Registry>(text).ok());
    match decoded {
        Some(registry) if registry.version == 1 => (registry, true, None),
        _ => {
            let (backed_up, notice) = move_aside(path);
            (Registry::default(), backed_up, Some(notice))
        }
    }
}

fn move_aside(path: &Path) -> (bool, String) {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(".corrupt");
    let aside = path.with_file_name(name);
    match fs::rename(path, &aside) {
        Ok(()) => (
            true,
            format!(
                "[dif] The private GitHub record was unreadable. Moved it to {} and started empty.",
                aside.display()
            ),
        ),
        Err(error) => (
            false,
            format!(
                "[dif] The private GitHub record {} was unreadable and could not be moved aside ({error}). Keeping this session in memory.",
                path.display()
            ),
        ),
    }
}

#[cfg(test)]
#[path = "registry_tests.rs"]
mod tests;

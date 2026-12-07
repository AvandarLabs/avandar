//! Reconcile canonical viewed state with the linked GitHub PR.

use std::collections::BTreeMap;
use std::path::PathBuf;

use super::session::ViewedState;
use super::sync::GithubSync;
use crate::protocol::lock::LockOptions;
use crate::protocol::store::{ReadOutcome, read_doc, update_doc};
use crate::protocol::timestamp;
use crate::protocol::viewed::{ViewedDoc, ViewedEntry, ViewedSource, ViewedStatus};
use crate::protocol::viewed_ops::content_hash;

/// Where canonical `viewed.json` lives and the files it hashes.
#[derive(Debug, Clone)]
pub struct ViewedTarget {
    /// `viewed.json`.
    pub path: PathBuf,
    /// The repository root.
    pub repo_root: PathBuf,
    /// Lock timing.
    pub lock: LockOptions,
}

/// One write a pull makes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PullWrite {
    /// GitHub VIEWED: viewed at the current disk hash.
    Viewed { path: String, hash: String },
    /// GitHub UNVIEWED.
    Unviewed { path: String },
    /// GitHub DISMISSED: the prior hash kept.
    Dismissed { path: String },
}

/// The writes a pull makes for GitHub's `remote` state, skipping queued paths
/// and entries that already match.
#[must_use]
pub fn plan_pull(
    remote: &[(String, ViewedState)],
    doc: &ViewedDoc,
    queued: &BTreeMap<String, bool>,
    hash: &dyn Fn(&str) -> Option<String>,
) -> Vec<PullWrite> {
    remote
        .iter()
        .filter(|(path, _)| !queued.contains_key(path))
        .filter_map(|(path, state)| {
            let current = doc.files.get(path);
            match state {
                ViewedState::Viewed => {
                    let disk = hash(path)?;
                    let same = current.is_some_and(|entry| {
                        entry.state == ViewedStatus::Viewed
                            && entry.content_hash.as_ref() == Some(&disk)
                    });
                    (!same).then(|| PullWrite::Viewed {
                        path: path.clone(),
                        hash: disk,
                    })
                }
                ViewedState::Unviewed => current
                    .filter(|entry| entry.state != ViewedStatus::Unviewed)
                    .map(|_| PullWrite::Unviewed { path: path.clone() }),
                ViewedState::Dismissed => (current
                    .is_none_or(|entry| entry.state != ViewedStatus::Dismissed))
                .then(|| PullWrite::Dismissed { path: path.clone() }),
            }
        })
        .collect()
}

/// Apply `writes` (`source: "github"`) to a fresh read. Returns how many applied.
pub fn apply_pull(doc: &mut ViewedDoc, writes: &[PullWrite], now: &str) -> usize {
    for write in writes {
        let (path, state, content_hash) = match write {
            PullWrite::Viewed { path, hash } => (path, ViewedStatus::Viewed, Some(hash.clone())),
            PullWrite::Unviewed { path } => (path, ViewedStatus::Unviewed, None),
            PullWrite::Dismissed { path } => {
                let prior = doc
                    .files
                    .get(path)
                    .and_then(|entry| entry.content_hash.clone());
                (path, ViewedStatus::Dismissed, prior)
            }
        };
        doc.files.insert(
            path.clone(),
            ViewedEntry {
                state,
                content_hash,
                updated_at: now.to_owned(),
                source: ViewedSource::Github,
            },
        );
    }
    writes.len()
}

/// Local views GitHub lacks: VIEWED, `source: "local"`, still at the disk
/// hash, for paths GitHub reports as not VIEWED.
#[must_use]
pub fn promote(
    doc: &ViewedDoc,
    remote: &[(String, ViewedState)],
    hash: &dyn Fn(&str) -> Option<String>,
) -> Vec<(String, bool)> {
    remote
        .iter()
        .filter(|(_, state)| *state != ViewedState::Viewed)
        .filter(|(path, _)| {
            doc.files.get(path).is_some_and(|entry| {
                entry.state == ViewedStatus::Viewed
                    && entry.source == ViewedSource::Local
                    && entry
                        .content_hash
                        .as_ref()
                        .is_some_and(|stored| hash(path).as_ref() == Some(stored))
            })
        })
        .map(|(path, _)| (path.clone(), true))
        .collect()
}

/// `source: "local"` VIEWED or UNVIEWED entries that changed since `before`.
#[must_use]
pub fn external_changes(before: &ViewedDoc, after: &ViewedDoc) -> Vec<(String, bool)> {
    after
        .files
        .iter()
        .filter(|(path, entry)| {
            entry.source == ViewedSource::Local && before.files.get(path) != Some(*entry)
        })
        .filter_map(|(path, entry)| match entry.state {
            ViewedStatus::Viewed => Some((path.to_owned(), true)),
            ViewedStatus::Unviewed => Some((path.to_owned(), false)),
            ViewedStatus::Dismissed => None,
        })
        .collect()
}

impl GithubSync {
    /// Sync viewed files with `viewed.json` at `target`.
    #[must_use]
    pub fn with_viewed(mut self, target: ViewedTarget) -> Self {
        self.viewed = Some(target);
        self
    }

    /// Queue local intent, then write GitHub's state for everything not queued.
    /// Paused while `viewed.json` is corrupt or newer.
    pub(super) fn reconcile_viewed(&self, remote: &[(String, ViewedState)]) {
        let Some(target) = self.viewed.as_ref() else {
            return;
        };
        let state = read_doc::<ViewedDoc>(&target.path);
        let doc = match &state {
            ReadOutcome::Missing => ViewedDoc::empty(),
            ReadOutcome::Valid { doc, .. } => doc.clone(),
            ReadOutcome::Corrupt(_) | ReadOutcome::Newer(_) => return,
        };
        let hashes: BTreeMap<_, _> = remote
            .iter()
            .filter_map(|(path, _)| {
                Some((path.as_str(), content_hash(&target.repo_root, path).ok()?))
            })
            .collect();
        let hash = |path: &str| hashes.get(path).cloned();
        let queued = self
            .registry
            .read(|state| state.registry.queued_viewed.clone());
        if matches!(state, ReadOutcome::Missing)
            && plan_pull(remote, &doc, &queued, &hash).is_empty()
        {
            self.finish_viewed_pull(doc);
            return;
        }
        let now = timestamp::utc_now();
        let written = update_doc::<ViewedDoc, ViewedDoc>(&target.path, &target.lock, |fresh| {
            let queued = self.queue_local_intent(fresh, remote, &hash);
            let writes = plan_pull(remote, fresh, &queued, &hash);
            apply_pull(fresh, &writes, &now);
            fresh.clone()
        });
        if let Ok(written) = written {
            self.finish_viewed_pull(written.result);
        }
    }

    /// Will send only for a readable store and without dismissed local marks.
    pub(super) fn viewed_queue_ready(
        &self,
        mut queue: BTreeMap<String, bool>,
    ) -> Option<BTreeMap<String, bool>> {
        if let Some(target) = self.viewed.as_ref() {
            match read_doc::<ViewedDoc>(&target.path) {
                ReadOutcome::Valid { doc, .. } => queue.retain(|path, _| {
                    doc.files.get(path).is_none_or(|entry| {
                        entry.state != ViewedStatus::Dismissed
                            || entry.source != ViewedSource::Local
                    })
                }),
                ReadOutcome::Missing => {}
                ReadOutcome::Corrupt(_) | ReadOutcome::Newer(_) => return None,
            }
        }
        Some(queue)
    }

    fn finish_viewed_pull(&self, doc: ViewedDoc) {
        self.registry.session(|session| {
            session.viewed.last_seen = Some(doc);
            session.viewed.initialized = true;
        });
    }

    fn queue_local_intent(
        &self,
        doc: &ViewedDoc,
        remote: &[(String, ViewedState)],
        hash: &dyn Fn(&str) -> Option<String>,
    ) -> BTreeMap<String, bool> {
        let (initialized, last_seen) = self.registry.read(|state| {
            (
                state.session.viewed.initialized,
                state.session.viewed.last_seen.clone(),
            )
        });
        let external = last_seen
            .as_ref()
            .map_or_else(Vec::new, |before| external_changes(before, doc));
        let promoted = if initialized {
            Vec::new()
        } else {
            promote(doc, remote, hash)
        };
        self.registry.update_state(|state| {
            let queued = &mut state.registry.queued_viewed;
            queued.extend(external);
            for (path, viewed) in promoted {
                queued.entry(path).or_insert(viewed);
            }
            for (path, entry) in doc.files.iter() {
                if entry.state == ViewedStatus::Dismissed
                    && entry.source == ViewedSource::Local
                    && last_seen
                        .as_ref()
                        .is_none_or(|before| before.files.get(path) != Some(entry))
                {
                    queued.remove(path);
                }
            }
            queued.clone()
        })
    }
}

#[cfg(test)]
#[path = "sync_viewed_tests.rs"]
mod tests;

//! Reconcile canonical viewed state with the linked GitHub PR.

use std::collections::BTreeMap;
use std::path::PathBuf;

use super::registry::Registry;
use super::session::{PrState, ViewedState};
use super::sync::GithubSync;
use crate::protocol::lock::{LockOptions, acquire, lock_path_for};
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

    /// Persist external local intent even while GitHub is unreachable.
    /// The first active pull establishes the baseline for a linked review.
    pub(super) fn observe_viewed_changes(&self) {
        let Some(target) = self.viewed.as_ref() else {
            return;
        };
        let changed = |doc: &ViewedDoc| {
            self.registry.read(|state| {
                state
                    .registry
                    .viewed_baseline
                    .as_ref()
                    .map_or(state.registry.viewed_unlinked, |before| before != doc)
            })
        };
        if !matches!(read_doc::<ViewedDoc>(&target.path), ReadOutcome::Valid { doc, .. } if changed(&doc))
        {
            return;
        }
        let Ok(_guard) = acquire(&lock_path_for(&target.path), &target.lock) else {
            return;
        };
        if let ReadOutcome::Valid { doc, .. } = read_doc::<ViewedDoc>(&target.path)
            && changed(&doc)
        {
            self.registry.update_state(|state| {
                let can_queue = !state.registry.viewed_unlinked
                    && !matches!(state.session.pr, PrState::Unavailable(_));
                record_external(&mut state.registry, &doc, can_queue);
                state.registry.viewed_baseline = Some(doc);
            });
        }
    }

    /// Capture the unlinked baseline and publish the link under viewed.lock.
    /// Edits made during PR discovery are still part of the unlinked review.
    pub(super) fn link_viewed_state(&self, link: impl FnOnce()) -> bool {
        if let Some(target) = self.viewed.as_ref() {
            let Ok(_guard) = acquire(&lock_path_for(&target.path), &target.lock) else {
                return false;
            };
            let baseline = match read_doc::<ViewedDoc>(&target.path) {
                ReadOutcome::Valid { doc, .. } => Some(doc),
                ReadOutcome::Missing => Some(ViewedDoc::empty()),
                ReadOutcome::Corrupt(_) | ReadOutcome::Newer(_) => None,
            };
            self.registry.update(|registry| {
                if let Some(doc) = &baseline {
                    record_external(registry, doc, false);
                }
                registry.viewed_baseline = baseline;
            });
            link();
        } else {
            link();
        }
        true
    }

    fn finish_viewed_pull(&self, doc: ViewedDoc) {
        self.registry.update_state(|state| {
            state.registry.viewed_baseline = Some(doc);
            state.session.viewed.initialized = true;
        });
    }

    fn queue_local_intent(
        &self,
        doc: &ViewedDoc,
        remote: &[(String, ViewedState)],
        hash: &dyn Fn(&str) -> Option<String>,
    ) -> BTreeMap<String, bool> {
        self.registry.update_state(|state| {
            record_external(&mut state.registry, doc, true);
            let queued = &mut state.registry.queued_viewed;
            if !state.session.viewed.initialized {
                for (path, viewed) in promote(doc, remote, hash) {
                    queued.entry(path).or_insert(viewed);
                }
            }
            queued.clone()
        })
    }
}

fn record_external(registry: &mut Registry, doc: &ViewedDoc, can_queue: bool) {
    let before = registry.viewed_baseline.as_ref();
    let queued = &mut registry.queued_viewed;
    if let Some(before) = before {
        let external = external_changes(before, doc);
        if can_queue {
            queued.extend(external);
        } else {
            for (path, _) in external {
                queued.remove(&path);
            }
        }
    }
    if !can_queue && before.is_none() {
        queued.retain(|path, viewed| {
            doc.files.get(path).is_none_or(|entry| {
                entry.source != ViewedSource::Local
                    || (entry.state != ViewedStatus::Dismissed
                        && (entry.state == ViewedStatus::Viewed) == *viewed)
            })
        });
    }
    for (path, entry) in doc.files.iter() {
        if entry.state == ViewedStatus::Dismissed
            && entry.source == ViewedSource::Local
            && before.is_none_or(|before| before.files.get(path) != Some(entry))
        {
            queued.remove(path);
        }
    }
}

#[cfg(test)]
#[path = "sync_viewed_tests.rs"]
mod tests;

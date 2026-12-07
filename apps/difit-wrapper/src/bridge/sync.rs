//! Seed and reconcile difit comment sessions.
//!
//! Seed from canonical threads and private PR comments when a session starts.
//! Each subsequent tick reads the store, reconciles the three views, and
//! advances its baseline on agreement. HTTP and Git run outside the lock.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use super::adopt::{AdoptContext, agent_names};
use super::apply::find_invalid_changes;
use super::base::{advance_base, record_base_deletions};
use super::canonical::{CanonicalCache, CanonicalState};
use super::difit_api::DifitComments;
use super::difit_shape::DifitSnapshot;
use super::live::BridgeLive;
use super::placement::{PlacementCache, Placements};
use super::projection::{project_all, projection_map};
use super::reconcile::{CanonicalChange, Plan, ReconcileInput, plan};
use super::seed::{is_new_session, seed_threads};
use super::view::{View, canonical_view, difit_view};
use super::write::apply_under_lock;
use crate::difit::editor::{DifitEdit, apply_edits};
use crate::git_watcher::SignatureSource;
use crate::github::content::PrContent;
use crate::protocol::guide::GuideDoc;
use crate::protocol::lock::{LockError, LockOptions, lock_path_for};
use crate::protocol::store::{FileStamp, ReadOutcome, StoreError, read_doc, stamp};
use crate::protocol::threads::ThreadsDoc;
use crate::protocol::timestamp;

/// Consecutive lock timeouts before one log line names the lock and holder.
const LOCK_TIMEOUT_REPORT_AFTER: u32 = 5;

/// What the driver needs besides difit.
pub struct BridgeConfig {
    /// `threads.json`, or `None` when storage is disabled.
    pub threads_path: Option<PathBuf>,
    /// `guide.json`, for diff anchor placement.
    pub guide_path: PathBuf,
    /// The reviewer handle difit's `User` maps to.
    pub reviewer: String,
    /// Lock timing.
    pub lock: LockOptions,
    /// The commit an adopted thread records (`None` for worktree scopes).
    pub commit: Box<dyn Fn() -> Option<String> + Send>,
    /// The repository diff signature (placement cache key).
    pub signature: SignatureSource,
    /// State shared with the shell and the TUI.
    pub live: BridgeLive,
}

/// The driver.
pub struct BridgeSync {
    config: BridgeConfig,
    difit: Box<dyn DifitComments>,
    canonical: CanonicalCache,
    placements: PlacementCache,
    guide_stamp: Option<FileStamp>,
    guide_paths: Vec<String>,
    base: View,
    tombstones: HashSet<String>,
    seeded: bool,
    last_version: Option<i64>,
    lock_timeouts: u32,
    rejected: HashMap<String, String>,
}

impl BridgeSync {
    /// A driver that has not seeded difit yet.
    #[must_use]
    pub fn new(config: BridgeConfig, difit: Box<dyn DifitComments>) -> Self {
        let canonical = CanonicalCache::new(config.threads_path.clone());
        Self {
            config,
            difit,
            canonical,
            placements: PlacementCache::default(),
            guide_stamp: None,
            guide_paths: Vec::new(),
            base: View::new(),
            tombstones: HashSet::new(),
            seeded: false,
            last_version: None,
            lock_timeouts: 0,
            rejected: HashMap::new(),
        }
    }

    /// Whether `snapshot` must be seeded instead of reconciled: the first
    /// fetch, or a new comment session.
    #[must_use]
    pub const fn needs_seed(&self, snapshot: &DifitSnapshot) -> bool {
        !self.seeded
            || is_new_session(
                snapshot.version,
                snapshot.threads.is_empty(),
                self.last_version,
            )
    }

    /// Seed difit with the full projection merged with what it holds. A
    /// read-only or disabled `threads.json` seeds PR content only. The base
    /// resets and re-forms as difit confirms the seed.
    pub fn seed(&mut self, snapshot: &DifitSnapshot, content: &PrContent) {
        self.last_version = Some(snapshot.version);
        self.refresh();
        let doc = self
            .canonical
            .writable()
            .cloned()
            .unwrap_or_else(ThreadsDoc::empty);
        let placements = self.placements_for(&doc);
        let projection = project_all(&doc, &placements.by_thread, &self.config.reviewer, content);
        let threads = seed_threads(&snapshot.threads, &projection);
        let saved =
            threads == snapshot.threads || self.difit.save(&threads, snapshot.version).is_ok();
        self.seeded = saved;
        if saved {
            self.base.clear();
        }
        self.publish(&placements);
    }

    /// One reconcile pass. Does nothing while `threads.json` is read-only or
    /// storage is disabled.
    pub fn tick(
        &mut self,
        snapshot: &DifitSnapshot,
        hidden: &dyn Fn(&str) -> bool,
        content: &PrContent,
    ) {
        self.last_version = Some(snapshot.version);
        self.refresh();
        let Some(doc) = self.canonical.writable().cloned() else {
            return;
        };
        let placements = self.placements_for(&doc);
        let difit = difit_view(&snapshot.threads, hidden, &placements.unplaced);
        let canonical = canonical_view(&doc, &placements.unplaced);
        let projection =
            projection_map(&doc, &placements.by_thread, &self.config.reviewer, content);
        let ctx = self.adopt_context(&doc, &difit);
        let input = ReconcileInput {
            base: &self.base,
            difit: &difit,
            canonical: &canonical,
            doc: &doc,
            difit_threads: &snapshot.threads,
            projection: &projection,
            tombstones: &self.tombstones,
            hidden,
        };
        let planned = self.without_rejected(plan(&input, &ctx));
        let written = self.write(&doc, &planned.canonical);
        if self.canonical.writable().is_none() {
            return;
        }
        self.tombstones.extend(planned.tombstones);
        record_base_deletions(&self.base, &written, &mut self.tombstones);
        self.push(snapshot, &planned.difit);
        self.base = advance_base(
            &self.base,
            &difit,
            &canonical_view(&written, &placements.unplaced),
        );
        self.publish(&placements);
    }

    fn refresh(&mut self) {
        self.refresh_guide();
        let was_read_only = matches!(self.canonical.state(), CanonicalState::ReadOnly(_));
        self.canonical.refresh();
        match self.canonical.state().clone() {
            CanonicalState::ReadOnly(reason) if !was_read_only => self.enter_read_only(&reason),
            CanonicalState::Writable(_) if was_read_only => {
                self.config.live.update(|live| live.threads_notice = None);
                self.config
                    .live
                    .log("[dif] threads.json is readable again. Review comments sync again.");
            }
            _ => {}
        }
    }

    fn enter_read_only(&self, reason: &str) {
        let notice = format!(
            "threads.json is read-only for this session ({reason}). Fix the file or upgrade dif: until then browser comments stay in the browser and nothing is sent to the LLM."
        );
        self.config.live.log(format!("[dif] {notice}"));
        self.config.live.update(|live| {
            live.threads_notice = Some(notice);
            live.canonical = None;
        });
    }

    fn refresh_guide(&mut self) {
        let stamp = stamp(&self.config.guide_path);
        if stamp == self.guide_stamp {
            return;
        }
        self.guide_stamp = stamp;
        self.guide_paths = match read_doc::<GuideDoc>(&self.config.guide_path) {
            ReadOutcome::Valid { doc, .. } => doc.paths(),
            ReadOutcome::Missing => Vec::new(),
            ReadOutcome::Corrupt(reason) | ReadOutcome::Newer(reason) => {
                self.config
                    .live
                    .log(format!("[dif] Could not read guide.json: {reason}"));
                Vec::new()
            }
        };
    }

    fn placements_for(&mut self, doc: &ThreadsDoc) -> Placements {
        let query = self.config.live.read(|live| live.diff_query.clone());
        let key = format!(
            "{}?{query}",
            self.config.signature.current().unwrap_or_default()
        );
        let difit = &self.difit;
        self.placements.placements(
            doc,
            &key,
            || self.guide_paths.clone(),
            || difit.diff(&query),
        )
    }

    fn adopt_context(&self, doc: &ThreadsDoc, difit: &View) -> AdoptContext {
        let adopting = difit.keys().any(|id| doc.thread(id).is_none());
        AdoptContext {
            reviewer: self.config.reviewer.clone(),
            commit: if adopting {
                (self.config.commit)()
            } else {
                None
            },
            agent_names: agent_names(doc),
            now: timestamp::utc_now(),
        }
    }

    fn without_rejected(&self, mut planned: Plan) -> Plan {
        planned.canonical.retain(|change| {
            let (key, fingerprint) = rejection_key(change);
            self.rejected.get(&key) != Some(&fingerprint)
        });
        planned
    }

    fn write(&mut self, doc: &ThreadsDoc, changes: &[CanonicalChange]) -> ThreadsDoc {
        let Some(path) = self
            .config
            .threads_path
            .clone()
            .filter(|_| !changes.is_empty())
        else {
            return doc.clone();
        };
        match apply_under_lock(&path, &self.config.lock, changes) {
            Ok((after, bytes)) => {
                self.lock_timeouts = 0;
                self.canonical.note_written(after.clone(), bytes);
                after
            }
            Err(error) => {
                self.note_write_error(&path, doc, changes, error);
                doc.clone()
            }
        }
    }

    fn note_write_error(
        &mut self,
        path: &Path,
        doc: &ThreadsDoc,
        changes: &[CanonicalChange],
        error: StoreError,
    ) {
        match error {
            StoreError::Lock(LockError::Timeout { holder, .. }) => {
                self.lock_timeouts += 1;
                if self.lock_timeouts == LOCK_TIMEOUT_REPORT_AFTER {
                    self.config.live.log(format!(
                        "[dif] {} stayed locked for {LOCK_TIMEOUT_REPORT_AFTER} ticks in a row (held by {holder}). Browser changes are saved once it is free.",
                        lock_path_for(path).display()
                    ));
                }
            }
            StoreError::Invalid(errors) => self.reject(doc, changes, &errors),
            StoreError::Corrupt(reason) | StoreError::Newer(reason) => {
                self.canonical.note_read_only(reason.clone());
                self.enter_read_only(&reason);
            }
            other => self
                .config
                .live
                .log(format!("[dif] Could not save threads.json: {other}")),
        }
    }

    fn reject(&mut self, doc: &ThreadsDoc, changes: &[CanonicalChange], errors: &[String]) {
        for index in find_invalid_changes(doc, changes) {
            self.config.live.log(format!(
                "[dif] A browser comment change was not saved to threads.json and stays in the browser only: {}",
                errors.join("; ")
            ));
            let (key, fingerprint) = rejection_key(&changes[index]);
            self.rejected.insert(key, fingerprint);
        }
    }

    fn push(&self, snapshot: &DifitSnapshot, edits: &[DifitEdit]) {
        if edits.is_empty() {
            return;
        }
        let mut threads = snapshot.threads.clone();
        apply_edits(&mut threads, edits);
        // A failed or merged push leaves the base where it was; the next tick plans again.
        let _ = self.difit.save(&threads, snapshot.version);
    }

    fn publish(&self, placements: &Placements) {
        let canonical = self.canonical.writable().cloned();
        let read_only = matches!(self.canonical.state(), CanonicalState::ReadOnly(_));
        self.config.live.update(|live| {
            live.canonical = canonical;
            live.unplaced.clone_from(&placements.unplaced);
            if !read_only {
                live.threads_notice = None;
            }
        });
    }
}

/// The id and content a rejected change is remembered by, so it is retried
/// only once difit holds something different.
fn rejection_key(change: &CanonicalChange) -> (String, String) {
    match change {
        CanonicalChange::AdoptThread(thread) => (
            thread.id.clone(),
            serde_json::to_string(thread).unwrap_or_default(),
        ),
        CanonicalChange::AppendMessage { message, .. } => {
            (message.id.clone(), message.body.clone())
        }
        CanonicalChange::SetBody {
            message_id, body, ..
        } => (message_id.clone(), body.clone()),
        CanonicalChange::Resolve { thread_id } => (thread_id.clone(), "resolve".to_owned()),
        CanonicalChange::RemoveMessage { message_id } => (message_id.clone(), "remove".to_owned()),
    }
}

#[cfg(test)]
#[path = "sync_tests.rs"]
mod tests;

//! Plan changes against the browser projection and confirm withdrawals.

use std::collections::HashSet;

use super::super::base::record_base_deletions;
use super::super::difit_shape::{DifitSnapshot, message_id, messages, root_message_id, thread_id};
use super::super::live::BridgeLive;
use super::super::placement::Placements;
use super::super::projection::projection_map;
use super::super::reconcile::{Plan, ReconcileInput, plan};
use super::super::seed::seed_threads;
use super::super::view::{View, canonical_view, difit_view, find};
use super::BridgeSync;
use crate::difit::editor::{DifitEdit, apply_edits};
use crate::github::content::{PrContent, private_message_ids};
use crate::protocol::threads::ThreadsDoc;

pub(super) struct SeedAcknowledgment {
    pub(super) snapshot: DifitSnapshot,
    prior_threads: Vec<serde_json::Value>,
}

impl BridgeSync {
    pub(super) fn seed_acknowledgment(
        &self,
        observed: &DifitSnapshot,
        projection: &[serde_json::Value],
        content: &PrContent,
    ) -> Option<SeedAcknowledgment> {
        let private = private_message_ids(content);
        let is_private = |id: &str| private.contains(id);
        if seed_threads(&observed.threads, projection, &is_private) == observed.threads {
            return Some(SeedAcknowledgment {
                snapshot: observed.clone(),
                prior_threads: Vec::new(),
            });
        }
        let current = self.difit.fetch()?;
        let projected = retain_seed_candidates(projection, observed, &current);
        let threads = seed_threads(&current.threads, &projected, &is_private);
        let snapshot = if threads == current.threads {
            current
        } else {
            self.difit
                .save(&threads, current.version)
                .ok()
                .filter(|ack| !ack.merged)?
                .snapshot
        };
        Some(SeedAcknowledgment {
            snapshot,
            prior_threads: observed.threads.clone(),
        })
    }

    pub(super) fn note_seed_restored(
        &mut self,
        confirmed: SeedAcknowledgment,
        projection: &[serde_json::Value],
        content: &PrContent,
    ) {
        let mut baseline = confirmed.snapshot;
        let still_held: HashSet<String> = baseline
            .threads
            .iter()
            .filter_map(thread_id)
            .map(str::to_owned)
            .collect();
        // Include the first read here, not in the save: its missing entities
        // represent browser removals that need to reach canonical and GitHub.
        baseline.threads = seed_threads(&baseline.threads, &confirmed.prior_threads, &|_| false);
        let restored = seed_baseline_ids(projection, &baseline.threads, &still_held);
        let private_ids = private_message_ids(content);
        let hidden = |id: &str| private_ids.contains(id);
        self.note_restored(baseline, &restored, &hidden);
        let expected = difit_view(projection, &hidden, &HashSet::<String>::new());
        for id in restored {
            if let (Some(baseline), Some(projected)) = (self.base.get_mut(&id), expected.get(&id)) {
                baseline.retain_mut(|message| {
                    let Some(projected) = find(projected, &message.id) else {
                        return false;
                    };
                    // A confirmed presence does not imply agreement with a
                    // cached browser body. Let the next tick compare timestamps.
                    message.agreed_body = message.body == projected.body;
                    true
                });
            }
        }
    }

    pub(crate) const fn live(&self) -> &BridgeLive {
        &self.config.live
    }

    pub(crate) fn selection_matches(&self, revision: u64) -> bool {
        self.live().read(|live| live.selection_revision == revision)
    }

    /// Local threads protected from omissions in a stale browser snapshot.
    #[must_use]
    pub const fn withdrawn_projections(&self) -> &HashSet<String> {
        &self.withdrawn_projections
    }

    pub(super) fn accept_withdrawals(&mut self, snapshot: &DifitSnapshot) {
        let confirmed = take_absent(&mut self.uncertain_withdrawals, snapshot);
        self.record_withdrawals(confirmed);
        self.base
            .retain(|id, _| !self.withdrawn_projections.contains(id));
    }

    fn record_withdrawals(&mut self, withdrawn: HashSet<String>) {
        for id in &withdrawn {
            if let Some(messages) = self.base.get(id) {
                let saved = self.withdrawn_baselines.entry(id.clone()).or_default();
                for message in messages {
                    if find(saved, &message.id).is_none() {
                        saved.push(message.clone());
                    }
                }
            }
        }
        self.withdrawn_projections.extend(withdrawn);
    }

    pub(super) fn record_withdrawn_deletions(&mut self, doc: &ThreadsDoc) {
        record_base_deletions(&self.withdrawn_baselines, doc, &mut self.tombstones);
    }

    /// Withdrawals the GitHub pass must ignore in this observed snapshot.
    #[must_use]
    pub fn protected_projections(&self, snapshot: &DifitSnapshot) -> HashSet<String> {
        let mut protected = self.withdrawn_projections.clone();
        let mut uncertain = self.uncertain_withdrawals.clone();
        protected.extend(take_absent(&mut uncertain, snapshot));
        protected
    }

    /// Projection acknowledgments needed as the GitHub pass's baseline.
    pub fn take_restored_projections(&mut self) -> Vec<serde_json::Value> {
        std::mem::take(&mut self.restored_projections)
    }

    pub(super) fn plan_tick(
        &self,
        snapshot: &DifitSnapshot,
        doc: &ThreadsDoc,
        difit: &View,
        placements: &Placements,
        hidden: &dyn Fn(&str) -> bool,
        content: &PrContent,
    ) -> (Plan, HashSet<String>) {
        // Reconcile any thread still held by the browser before withdrawing it.
        // If difit removed a thread independently, its old base identifies Resolve.
        let excluded = placements
            .unplaced
            .iter()
            .filter(|id| !difit.contains_key(*id) && !self.base.contains_key(*id))
            .cloned()
            .collect();
        let canonical = canonical_view(doc, &excluded);
        let projection = projection_map(doc, &placements.by_thread, &self.config.reviewer, content);
        let input = ReconcileInput {
            base: &self.base,
            difit,
            canonical: &canonical,
            doc,
            difit_threads: &snapshot.threads,
            projection: &projection,
            tombstones: &self.tombstones,
            hidden,
        };
        (plan(&input, &self.adopt_context(doc, difit)), excluded)
    }

    pub(super) fn push(
        &mut self,
        snapshot: &DifitSnapshot,
        edits: &[DifitEdit],
        placements: &Placements,
        hidden: &dyn Fn(&str) -> bool,
        allow_withdrawals: bool,
    ) {
        let mut threads = snapshot.threads.clone();
        let withdrawals = if allow_withdrawals {
            self.withdraw_unplaceable(&mut threads, placements, hidden)
        } else {
            HashSet::new()
        };
        if edits.is_empty() && withdrawals.is_empty() {
            return;
        }
        apply_edits(&mut threads, edits);
        let restored = edits
            .iter()
            .filter_map(|edit| match edit {
                DifitEdit::AddThread(thread) => thread_id(thread),
                _ => None,
            })
            .filter(|id| self.withdrawn_projections.contains(*id))
            .map(str::to_owned)
            .collect::<HashSet<_>>();
        let needs_fresh_snapshot = !withdrawals.is_empty()
            || !restored.is_empty()
            || edits
                .iter()
                .any(|edit| matches!(edit, DifitEdit::SetMessageMetadata { .. }));
        let live = self.config.live.clone();
        let _comment_save = live.lock_comment_save();
        if !self.selection_matches(snapshot.selection_revision) {
            return;
        }
        if needs_fresh_snapshot {
            self.save_fresh_projection(snapshot, &threads, withdrawals, &restored, hidden);
        } else {
            let _ = self.difit.save(&threads, snapshot.version);
        }
    }

    fn withdraw_unplaceable(
        &self,
        threads: &mut Vec<serde_json::Value>,
        placements: &Placements,
        hidden: &dyn Fn(&str) -> bool,
    ) -> HashSet<String> {
        let mut withdrawals = HashSet::new();
        threads.retain(|thread| {
            let withdrawal = root_message_id(thread)
                .filter(|id| !hidden(id))
                .and_then(|_| thread_id(thread))
                .filter(|id| {
                    self.withdrawn_projections.contains(*id)
                        || placements.diff_available && placements.unplaced.contains(*id)
                });
            if let Some(id) = withdrawal {
                withdrawals.insert(id.to_owned());
            }
            withdrawal.is_none()
        });
        withdrawals
    }

    fn save_fresh_projection(
        &mut self,
        observed: &DifitSnapshot,
        threads: &[serde_json::Value],
        mut withdrawals: HashSet<String>,
        restored: &HashSet<String>,
        hidden: &dyn Fn(&str) -> bool,
    ) {
        if !self.difit.fetch().is_some_and(|current| {
            current.version == observed.version && current.threads == observed.threads
        }) {
            return;
        }
        let acknowledged = match self.difit.save(threads, observed.version) {
            Ok(saved) if saved.merged => return,
            Ok(saved) => Some(saved.snapshot),
            // If the response was lost, fetch under the same gate before a
            // browser save can change the snapshot again.
            Err(_) => self.difit.fetch(),
        };
        if let Some(current) = acknowledged {
            for held in current.threads.iter().filter_map(thread_id) {
                withdrawals.remove(held);
            }
            self.record_withdrawals(withdrawals);
            self.note_restored(current, restored, hidden);
        } else {
            // Preserve canonical and PR state if a missing reply to the POST
            // and recovery GET is followed by an absent projection.
            self.uncertain_withdrawals.extend(withdrawals);
        }
    }

    fn note_restored(
        &mut self,
        current: DifitSnapshot,
        restored: &HashSet<String>,
        hidden: &dyn Fn(&str) -> bool,
    ) {
        let confirmed: Vec<_> = current
            .threads
            .into_iter()
            .filter(|thread| thread_id(thread).is_some_and(|id| restored.contains(id)))
            .collect();
        self.base
            .extend(difit_view(&confirmed, hidden, &HashSet::<String>::new()));
        for id in confirmed.iter().filter_map(thread_id) {
            self.withdrawn_projections.remove(id);
            self.withdrawn_baselines.remove(id);
        }
        self.restored_projections.extend(confirmed);
    }
}

fn retain_seed_candidates(
    projection: &[serde_json::Value],
    observed: &DifitSnapshot,
    current: &DifitSnapshot,
) -> Vec<serde_json::Value> {
    let prior_threads: HashSet<_> = observed.threads.iter().filter_map(thread_id).collect();
    let live_threads: HashSet<_> = current.threads.iter().filter_map(thread_id).collect();
    let prior_messages: HashSet<_> = observed
        .threads
        .iter()
        .flat_map(messages)
        .filter_map(message_id)
        .collect();
    let live_messages: HashSet<_> = current
        .threads
        .iter()
        .flat_map(messages)
        .filter_map(message_id)
        .collect();
    projection
        .iter()
        .filter(|thread| {
            thread_id(thread)
                .is_some_and(|id| !prior_threads.contains(id) || live_threads.contains(id))
        })
        .filter(|thread| {
            root_message_id(thread)
                .is_some_and(|id| !prior_messages.contains(id) || live_messages.contains(id))
        })
        .cloned()
        .map(|mut thread| {
            if let Some(messages) = thread["messages"].as_array_mut() {
                messages.retain(|message| {
                    message_id(message).is_some_and(|id| {
                        !prior_messages.contains(id) || live_messages.contains(id)
                    })
                });
            }
            thread
        })
        .collect()
}

fn complete_seed(projected: &serde_json::Value, held: &serde_json::Value) -> bool {
    same_seed_root(projected, held)
        && messages(projected).iter().all(|message| {
            let id = message_id(message);
            messages(held).iter().any(|held| message_id(held) == id)
        })
}

fn seed_baseline_ids(
    projection: &[serde_json::Value],
    baseline: &[serde_json::Value],
    still_held: &HashSet<String>,
) -> HashSet<String> {
    projection
        .iter()
        .filter_map(|thread| {
            let id = thread_id(thread)?;
            baseline
                .iter()
                .any(|held| {
                    complete_seed(thread, held)
                        || !still_held.contains(id) && same_seed_root(thread, held)
                })
                .then(|| id.to_owned())
        })
        .collect()
}

fn same_seed_root(projected: &serde_json::Value, held: &serde_json::Value) -> bool {
    thread_id(projected) == thread_id(held) && root_message_id(projected) == root_message_id(held)
}

fn take_absent(ids: &mut HashSet<String>, snapshot: &DifitSnapshot) -> HashSet<String> {
    let mut absent = std::mem::take(ids);
    for held in snapshot.threads.iter().filter_map(thread_id) {
        absent.remove(held);
    }
    absent
}

//! Persistent provenance for GitHub comments whose difit save was uncertain.

use std::collections::{BTreeSet, HashMap, HashSet};

use serde::{Deserialize, Serialize};

use super::pull::PullPlan;
use super::registry::{Registry, SharedRegistry, SyncedComment};
use crate::difit::imports::{ServerMessage, Snapshot};

/// GitHub content that a pull may already have written to difit.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub(super) struct PullReservation {
    pub(super) entry: SyncedComment,
    bodies: BTreeSet<(String, String)>,
    baseline: Option<(String, Option<String>)>,
}

impl Registry {
    /// How many removals wait for GitHub to be reachable.
    #[must_use]
    pub fn queued_removal_count(&self) -> usize {
        self.pull_entries()
            .filter(|(_, entry)| entry.removal.is_some())
            .count()
    }

    pub(super) fn mark_pr_ids_pending(&mut self, ids: &[String]) {
        for id in ids
            .iter()
            .filter(|id| !self.pull_reservations.contains_key(*id))
        {
            self.comments
                .entry(id.clone())
                .or_insert_with(SyncedComment::pending);
        }
    }

    pub(super) fn reserve_pull(&mut self, plan: &PullPlan, observed: &Snapshot) {
        let messages: HashMap<&str, &ServerMessage> = observed
            .threads
            .iter()
            .flat_map(|thread| &thread.messages)
            .filter_map(|message| Some((message.id.as_deref()?, message)))
            .collect();
        for (id, entry) in &plan.upserts {
            if self.comments.contains_key(id) && !plan.projected_bodies.contains_key(id) {
                continue;
            }
            let reservation =
                self.pull_reservations
                    .entry(id.clone())
                    .or_insert_with(|| PullReservation {
                        entry: entry.clone(),
                        bodies: BTreeSet::new(),
                        baseline: plan.recovered_baselines.get(id).cloned().or_else(|| {
                            messages
                                .get(id.as_str())
                                .map(|message| (message.body.clone(), message.updated_at.clone()))
                        }),
                    });
            if reservation.baseline.is_none() {
                reservation.baseline = plan.recovered_baselines.get(id).cloned();
            }
            reservation.entry = entry.clone();
            reservation
                .bodies
                .extend(plan.projected_bodies.get(id).cloned());
        }
    }

    pub(super) fn is_pull_body(&self, id: &str, message: &ServerMessage) -> bool {
        let Some(updated_at) = message.updated_at.as_deref() else {
            return false;
        };
        self.pull_reservations.get(id).is_some_and(|reservation| {
            reservation
                .bodies
                .iter()
                .any(|(body, timestamp)| body == &message.body && timestamp == updated_at)
        })
    }

    pub(super) fn is_agreed_body(
        &self,
        id: &str,
        entry: &SyncedComment,
        message: &ServerMessage,
    ) -> bool {
        entry.body.as_deref() == Some(message.body.as_str())
            && self.pull_reservations.get(id).is_none_or(|reservation| {
                reservation.bodies.is_empty()
                    || reservation
                        .baseline
                        .as_ref()
                        .is_some_and(|(body, timestamp)| {
                            body == &message.body && timestamp == &message.updated_at
                        })
            })
    }

    pub(super) fn note_pushed_body(&mut self, id: &str, body: &str, updated_at: Option<String>) {
        if let Some(reservation) = self.pull_reservations.get_mut(id) {
            reservation.baseline = Some((body.to_owned(), updated_at));
        }
    }

    pub(super) fn pull_entries(&self) -> impl Iterator<Item = (&String, &SyncedComment)> {
        let unconfirmed = self
            .pull_reservations
            .iter()
            .filter(|(id, _)| !self.comments.contains_key(*id))
            .map(|(id, reservation)| (id, &reservation.entry));
        self.comments.iter().chain(unconfirmed)
    }

    /// The last registry entry or an entry awaiting acknowledgment.
    pub(crate) fn projected_entry(&self, id: &str) -> Option<&SyncedComment> {
        self.comments.get(id).or_else(|| {
            self.pull_reservations
                .get(id)
                .map(|reservation| &reservation.entry)
        })
    }

    pub(super) fn projected_entry_mut(&mut self, id: &str) -> Option<&mut SyncedComment> {
        self.comments.get_mut(id).or_else(|| {
            self.pull_reservations
                .get_mut(id)
                .map(|reservation| &mut reservation.entry)
        })
    }
}

impl SharedRegistry {
    /// Whether `id` is a PR comment the registry tracks.
    #[must_use]
    pub fn is_pr_comment(&self, id: &str) -> bool {
        self.read(|state| state.registry.holds_pr_id(id))
    }

    /// Mark `ids` as bound for the PR. Already-tracked ids are left alone.
    pub fn mark_pending(&self, ids: &[String]) {
        self.update(|registry| registry.mark_pr_ids_pending(ids));
    }

    /// Every message id that must never reach the LLM pane: PR comments in any
    /// state, plus comments removed because GitHub deleted or resolved them.
    #[must_use]
    pub fn github_ids(&self) -> HashSet<String> {
        self.read(|state| {
            state
                .registry
                .comments
                .keys()
                .chain(state.registry.pull_reservations.keys())
                .chain(state.session.tombstones.iter())
                .cloned()
                .collect()
        })
    }

    /// Counts private draft saves committed by the browser.
    pub(crate) fn draft_save_revision(&self) -> u64 {
        self.read(|state| state.session.draft_save_revision)
    }

    /// The PR thread groups still awaiting difit's removal acknowledgment.
    pub(crate) fn pending_pull_removals(&self) -> HashSet<String> {
        self.read(|state| {
            state
                .registry
                .pending_pull_removals
                .values()
                .flatten()
                .cloned()
                .collect()
        })
    }

    /// The GitHub editor write counter for detecting an uncertain save this poll.
    pub(crate) fn pull_write_revision(&self) -> u64 {
        self.read(|state| state.session.pull_write_revision)
    }
}

#[cfg(test)]
impl SharedRegistry {
    pub(crate) fn note_pending_pull_removals_for_test(&self, id: &str) {
        self.update_state(|state| {
            state.session.pull_write_revision += 1;
            state
                .registry
                .pending_pull_removals
                .insert(id.to_owned(), vec![id.to_owned()])
        });
    }
}

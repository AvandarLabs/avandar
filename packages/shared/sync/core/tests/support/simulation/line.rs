//! The line of saved edits as the design describes it, without a store.

use std::collections::BTreeSet;

use sync_core::OperationState::{self, Accepted, Blocked, Refused, Sending, Waiting};
use sync_core::{Change, ChangeKind};
use uuid::Uuid;

use super::records::{
    RecordKey, Rows, apply_change, changed_records, created_records, record_of, referenced_records,
};

/// A saved edit as the person and the server see it, not as the store does.
#[derive(Clone)]
pub struct Edit {
    pub id: Uuid,
    pub changes: Vec<Change>,
    pub waits_for_file: bool,
    /// [`Sending`] for as long as the server may have it and did not say so.
    pub state: OperationState,
    /// The refused edit that holds it back.
    pub blocked_by: Option<Uuid>,
    /// Place and bytes that the store gave it.
    pub seq: i64,
    pub request_bytes: Vec<u8>,
}

impl Edit {
    /// Records that the edit creates, changes or refers to.
    fn used(&self) -> BTreeSet<RecordKey> {
        used_records(&self.changes)
    }

    const fn is_shown(&self) -> bool {
        matches!(self.state, Waiting | Sending | Accepted)
    }

    /// Whether the server cannot have it, and nobody has given it up.
    const fn is_unsent(&self) -> bool {
        matches!(self.state, Waiting | Blocked)
    }
}

fn used_records(changes: &[Change]) -> BTreeSet<RecordKey> {
    &changed_records(changes) | &referenced_records(changes)
}

#[derive(Default)]
pub struct Line {
    /// Edits in the order in which the person decided them.
    pub edits: Vec<Edit>,
    /// The server's rows as of the last complete pull.
    pub pulled: Rows,
}

impl Line {
    pub fn get(&self, id: Uuid) -> &Edit {
        let edit = self.edits.iter().find(|edit| edit.id == id);
        edit.expect("an edit in the line")
    }

    pub fn get_mut(&mut self, id: Uuid) -> &mut Edit {
        let edit = self.edits.iter_mut().find(|edit| edit.id == id);
        edit.expect("an edit in the line")
    }

    pub fn ids_in(&self, states: &[OperationState]) -> Vec<Uuid> {
        let edits = self.edits.iter();
        let found = edits.filter(|edit| states.contains(&edit.state));
        found.map(|edit| edit.id).collect()
    }

    pub fn has_unknown_delivery(&self) -> bool {
        self.edits.iter().any(|edit| edit.state == Sending)
    }

    /// What the screen must show: the last complete pull with the edits on top
    /// that are not refused or blocked, in the order of the line.
    pub fn rows(&self) -> Rows {
        let mut rows = self.pulled.clone();
        for edit in self.edits.iter().filter(|edit| edit.is_shown()) {
            for change in &edit.changes {
                apply_change(&mut rows, change);
            }
        }
        rows
    }

    /// Records that only refused and blocked edits create, so that nothing shows
    /// them.
    pub fn hidden_records(&self) -> BTreeSet<RecordKey> {
        let rows = self.rows();
        let hidden = self.edits.iter().filter(|edit| !edit.is_shown());
        let created = hidden.flat_map(|edit| created_records(&edit.changes));
        created
            .filter(|record| !rows.contains_key(record))
            .collect()
    }

    /// The only edit that may be sent now. An unknown delivery comes first. An
    /// edit that waits for a file is passed, except by edits that use a record
    /// that it, or an edit waiting with it, changes.
    pub fn next_to_send(&self) -> Option<&Edit> {
        let unknown = self.edits.iter().find(|edit| edit.state == Sending);
        if unknown.is_some() {
            return unknown;
        }
        let mut held = BTreeSet::new();
        for edit in self.edits.iter().filter(|edit| edit.state == Waiting) {
            if !edit.waits_for_file && edit.used().is_disjoint(&held) {
                return Some(edit);
            }
            held.extend(changed_records(&edit.changes));
        }
        None
    }

    /// The first waiting edit that needs a record which will not exist when it is
    /// sent, with that record. Only one that the server has had may be missing,
    /// because somebody else can delete it at any time.
    pub fn find_edit_without_its_record(
        &self,
        has_server_had: impl Fn(&RecordKey) -> bool,
    ) -> Option<(Uuid, RecordKey)> {
        let accepted = self.edits.iter().filter(|edit| edit.state == Accepted);
        let mut existing: BTreeSet<_> = self.pulled.keys().cloned().collect();
        existing.extend(accepted.flat_map(|edit| created_records(&edit.changes)));
        for edit in &self.edits {
            if matches!(edit.state, Waiting | Sending) {
                existing.extend(created_records(&edit.changes));
                let used = edit.used();
                let mut missing = used.difference(&existing);
                if let Some(record) = missing.find(|record| !has_server_had(record)) {
                    return Some((edit.id, record.clone()));
                }
            }
        }
        None
    }

    /// Edits that cannot be sent without these, in the order of the line.
    pub fn dependents(&self, roots: &BTreeSet<Uuid>) -> Vec<Uuid> {
        let mut missing = BTreeSet::new();
        for (place, edit) in self.edits.iter().enumerate() {
            if roots.contains(&edit.id) {
                missing.extend(self.only_created_at(place));
            }
        }
        let first_root = self.edits.iter().position(|edit| roots.contains(&edit.id));
        let later = first_root.map_or(self.edits.len(), |place| place + 1);
        let mut dependents = Vec::new();
        for (place, edit) in self.edits.iter().enumerate().skip(later) {
            let needs_one = !edit.used().is_disjoint(&missing);
            if edit.is_unsent() && !roots.contains(&edit.id) && needs_one {
                dependents.push(edit.id);
                missing.extend(self.only_created_at(place));
            }
        }
        dependents
    }

    /// Records that do not exist without the edit at this place. The server has
    /// none, and no other create was accepted or is sent before it.
    fn only_created_at(&self, place: usize) -> BTreeSet<RecordKey> {
        let others = self.edits.iter().enumerate().filter(|(other, edit)| {
            edit.state == Accepted && *other != place
                || *other < place && matches!(edit.state, Waiting | Sending)
        });
        let created_by_others: BTreeSet<_> = others
            .flat_map(|(_, edit)| created_records(&edit.changes))
            .collect();
        let created = created_records(&self.edits[place].changes);
        created
            .into_iter()
            .filter(|record| !self.pulled.contains_key(record))
            .filter(|record| !created_by_others.contains(record))
            .collect()
    }

    /// The oldest refused edit without which a record of these changes does not
    /// exist.
    pub fn find_blocker(&self, changes: &[Change]) -> Option<Uuid> {
        let hidden = self.hidden_records();
        let missing = &used_records(changes) & &hidden;
        let creators = self.edits.iter().filter(|edit| {
            !edit.is_shown() && !created_records(&edit.changes).is_disjoint(&missing)
        });
        let refused: BTreeSet<_> = creators
            .map(|edit| edit.blocked_by.unwrap_or(edit.id))
            .collect();
        let mut edits = self.edits.iter();
        edits
            .find(|edit| refused.contains(&edit.id))
            .map(|edit| edit.id)
    }

    /// Whether a new save of these changes is possible: it creates only records
    /// that nothing shows, and edits only those that exist at least for the person.
    pub fn can_save(&self, changes: &[Change]) -> bool {
        let rows = self.rows();
        let hidden = self.hidden_records();
        changes.iter().all(|change| {
            let record = record_of(change);
            let is_shown = rows.contains_key(&record);
            match change.kind {
                ChangeKind::Insert => !is_shown,
                ChangeKind::Update => is_shown || hidden.contains(&record),
            }
        })
    }

    /// Adds an edit at the end of the line.
    pub fn add(&mut self, mut edit: Edit) {
        edit.blocked_by = self.find_blocker(&edit.changes);
        edit.state = if edit.blocked_by.is_some() {
            Blocked
        } else {
            Waiting
        };
        self.edits.push(edit);
    }

    /// Records the server's refusal, which blocks everything that depends on it.
    pub fn refuse(&mut self, id: Uuid) {
        self.get_mut(id).state = Refused;
        for dependent in self.dependents(&BTreeSet::from([id])) {
            let edit = self.get_mut(dependent);
            if edit.state == Waiting {
                edit.state = Blocked;
                edit.blocked_by = Some(id);
            }
        }
    }

    /// Edits that move to the end of the line, in the same order, when these leave
    /// it. No other edit may ever change its place.
    ///
    /// Behind a correction they follow the record that it creates. A discard takes
    /// everything along that depends on the refused edit, so it moves only edits
    /// that were blocked for a record which a pull has brought since. Such an edit
    /// can move behind a newer one of the same column, and its older value then
    /// wins.
    fn held_back(&self, removed: &BTreeSet<Uuid>) -> BTreeSet<Uuid> {
        let is_blocked_by_one =
            |edit: &&Edit| edit.blocked_by.is_some_and(|id| removed.contains(&id));
        let blocked = self.edits.iter().filter(is_blocked_by_one);
        let mut held_back: BTreeSet<_> = blocked.map(|edit| edit.id).collect();
        held_back.extend(self.dependents(&(removed | &held_back)));
        &held_back - removed
    }

    /// Records that a correction of this edit can refer to. Those of the edits that
    /// go behind it are missing, because they cannot exist before it. Nothing shows
    /// them, so nobody can choose them either.
    pub fn records_before_correction(&self, refused: Uuid) -> BTreeSet<RecordKey> {
        let removed = BTreeSet::from([refused]);
        let behind = self.held_back(&removed);
        let edits = self.edits.iter();
        let created_behind: BTreeSet<_> = edits
            .filter(|edit| behind.contains(&edit.id))
            .flat_map(|edit| created_records(&edit.changes))
            .collect();
        let hidden = &self.hidden_records() - &created_behind;
        self.rows().into_keys().chain(hidden).collect()
    }

    /// Takes edits out of the line for good, and returns those that move to its
    /// end.
    pub fn take_out(&mut self, removed: &BTreeSet<Uuid>) -> Vec<Edit> {
        let held_back = self.held_back(removed);
        self.edits.retain(|edit| !removed.contains(&edit.id));
        let edits = std::mem::take(&mut self.edits).into_iter();
        let (moved, stayed) = edits.partition(|edit| held_back.contains(&edit.id));
        self.edits = stayed;
        moved
    }
}

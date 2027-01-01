//! Saves edits and corrects, discards or undoes them.

use serde_json::json;
use sync_core::Change;
use sync_core::OperationState::{Accepted, Blocked, Refused, Sending, Waiting};
use uuid::Uuid;

use super::World;
use crate::simulation::records::{
    COMMENTS, INDIVIDUALS, REACTIONS, columns_of, created_records, describe_changes, number,
    record_of,
};
use crate::simulation::{Event, Rule, Step, Violation};

impl World {
    /// Lets the server refuse the first edit of a computer. What can happen to the
    /// edits behind a refused one takes many steps.
    pub(super) fn start_with_refusal(&mut self, index: usize) -> Step {
        let changes = [INDIVIDUALS, COMMENTS].map(|table| self.choose_create(table));
        self.save_changes(index, changes.to_vec(), false)?;
        self.claim(index)?;
        let in_flight = self.computers[index].in_flight.take();
        let in_flight = self.arrive(index, in_flight.expect("a request"), Some(1));
        self.receive_reply(index, in_flight)
    }

    pub(super) fn save(&mut self, index: usize) -> Result<bool, Violation> {
        let line = &self.computers[index].line;
        let hidden: Vec<_> = line.hidden_records().into_iter().collect();
        let mut known: Vec<_> = line.known_records().into_iter().collect();

        let mut changes = vec![self.choose_change(&known, &hidden)];
        if self.random.one_in(4) {
            known.push(record_of(&changes[0]));
            let second = self.choose_change(&known, &hidden);
            if record_of(&second) != record_of(&changes[0]) {
                changes.push(second);
            }
        }
        let waits_for_file = self.random.one_in(6);
        self.save_changes(index, changes, waits_for_file)?;
        Ok(true)
    }

    fn save_changes(&mut self, index: usize, changes: Vec<Change>, waits_for_file: bool) -> Step {
        let edit = self.next_id();
        let file = if waits_for_file { " with a file" } else { "" };
        let (name, changes_text) = (number(edit), describe_changes(&changes));
        self.note(index, &format!("saves {name}{file}: {changes_text}"));
        if waits_for_file {
            self.trace.count(Event::SaveWaitsForFile);
        }
        let computer = &mut self.computers[index];
        computer.save(edit, changes, waits_for_file)?;
        if computer.line.get(edit).state == Blocked {
            self.trace.count(Event::BlockedSave);
        }
        Ok(())
    }

    /// Lets somebody else create the record of a blocked edit, between edits of that
    /// record. Later ones do not need the refused edit any more. Single random steps
    /// hardly ever come in this order. Returns `false` if nothing can be blocked.
    pub(super) fn release_blocked_edits(&mut self, index: usize) -> Result<bool, Violation> {
        let line = &self.computers[index].line;
        let refused = line.edits.iter().filter(|edit| edit.state == Refused);
        let created = refused.flat_map(|edit| created_records(&edit.changes));
        let hidden = line.hidden_records();
        let parents: Vec<_> = created
            .filter(|record| record.0 != REACTIONS && hidden.contains(record))
            .collect();
        let Some(parent) = self.random.pick(&parents) else {
            return Ok(false);
        };
        let (table, column) = if parent.0 == INDIVIDUALS {
            (COMMENTS, "individual_id")
        } else {
            (REACTIONS, "comment_id")
        };
        let key = self.next_id();
        let child = [(table.to_owned(), key.to_string())];
        let columns = || columns_of(table).iter().map(|(name, _)| *name);
        let mut data = self.choose_values(columns(), table, &[]);
        data.insert(column.to_owned(), json!(parent.1));
        let mut changes = vec![Change::insert(table, key, data)];
        if self.random.one_in(2) {
            changes.push(self.choose_create(&parent.0));
        }
        self.save_changes(index, changes, false)?;
        for is_pulled in [false, true] {
            if is_pulled {
                let data = self.choose_values(columns(), table, &[]);
                self.web_change(&Change::insert(table, key, data));
                self.pull_all(index)?;
            }
            for _ in 0..2 {
                let edit = self.choose_change(&child, &[]);
                self.save_changes(index, vec![edit], false)?;
            }
        }
        Ok(true)
    }

    pub(super) fn fix(&mut self, index: usize) -> Result<bool, Violation> {
        let refused = self.computers[index].line.ids_in(&[Refused]);
        let Some(refused) = self.random.pick(&refused) else {
            return Ok(false);
        };
        self.fix_edit(index, refused)?;
        Ok(true)
    }

    /// Corrects a refused edit with other values, or tries the same ones again.
    /// Returns `false` if the records do not allow it any more.
    pub(super) fn fix_edit(&mut self, index: usize, refused: Uuid) -> Result<bool, Violation> {
        let line = &self.computers[index].line;
        let mut changes = line.get(refused).changes.clone();
        let has_released = line.first_released(refused).is_some();
        let known = if self.rule == Rule::CorrectionUsesALaterRecord {
            line.records_behind_correction(refused)
        } else {
            line.records_before_correction(refused)
        };
        let known: Vec<_> = known.into_iter().collect();
        if !self.random.one_in(3) {
            for change in &mut changes {
                let columns: Vec<_> = change.data.keys().cloned().collect();
                let columns = columns.iter().map(String::as_str);
                change.data = self.choose_values(columns, &change.table, &known);
            }
        }
        let fix = self.next_id();
        let (old, new, text) = (number(refused), number(fix), describe_changes(&changes));
        self.note(index, &format!("corrects {old} with {new}: {text}"));
        let is_fixed = self.computers[index].fix(refused, fix, changes)?;
        self.trace.count(if is_fixed {
            Event::Correction
        } else {
            Event::ImpossibleCorrection
        });
        if is_fixed && has_released {
            self.trace.count(Event::CorrectionReleasesAnEdit);
        }
        Ok(is_fixed)
    }

    pub(super) fn discard(&mut self, index: usize) -> Result<bool, Violation> {
        let line = &self.computers[index].line;
        let refused = line.ids_in(&[Refused, Blocked]);
        let Some(edit) = self.random.pick(&refused) else {
            return Ok(false);
        };
        let (seen, is_current) = self.ask_for_dependents(index, edit)?;
        self.discard_edit(index, edit, &seen, is_current)?;
        Ok(true)
    }

    pub(super) fn discard_edit(
        &mut self,
        index: usize,
        edit: Uuid,
        seen: &[Uuid],
        is_current: bool,
    ) -> Step {
        self.note(index, &format!("discards {}", number(edit)));
        let computer = &mut self.computers[index];
        let has_released = computer.line.first_released(edit).is_some();
        if !computer.discard(edit, seen, is_current)? {
            self.trace.count(Event::OutdatedList);
            return Ok(());
        }
        self.trace.count(Event::Discard);
        if has_released {
            self.trace.count(Event::DiscardReleasesAnEdit);
        }
        Ok(())
    }

    pub(super) fn undo(&mut self, index: usize) -> Result<bool, Violation> {
        let line = &self.computers[index].line;
        // Often an edit that can be undone, because others only test the refusal.
        let states: &[_] = if self.random.one_in(2) {
            &[Waiting, Sending, Accepted, Refused, Blocked]
        } else {
            &[Waiting]
        };
        let Some(edit) = self.random.pick(&line.ids_in(states)) else {
            return Ok(false);
        };
        let (seen, is_current) = self.ask_for_dependents(index, edit)?;
        self.note(index, &format!("undoes {}", number(edit)));
        let is_undone = self.computers[index].undo(edit, &seen, is_current)?;
        self.trace.count(match (is_undone, is_current) {
            (true, _) => Event::Undo,
            (false, true) => Event::ImpossibleUndo,
            (false, false) => Event::OutdatedList,
        });
        Ok(true)
    }

    /// Returns the list that the person sees, and whether it is still right when
    /// the person decides.
    fn ask_for_dependents(
        &mut self,
        index: usize,
        edit: Uuid,
    ) -> Result<(Vec<Uuid>, bool), Violation> {
        let mut seen = self.computers[index].dependents(edit)?;
        let is_current = !self.random.one_in(6);
        if !is_current && seen.pop().is_none() {
            seen.push(edit);
        }
        Ok((seen, is_current))
    }

    pub(super) fn receive_file(&mut self, index: usize) -> Result<bool, Violation> {
        let edits = self.computers[index].line.edits.iter();
        let waiting = edits.filter(|edit| edit.waits_for_file);
        let waiting: Vec<_> = waiting.map(|edit| edit.id).collect();
        let Some(edit) = self.random.pick(&waiting) else {
            return Ok(false);
        };
        self.note(index, &format!("has the file of {}", number(edit)));
        self.computers[index].file_ready(edit)?;
        Ok(true)
    }
}

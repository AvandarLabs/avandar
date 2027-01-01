//! A web client, which changes the server without an operation.

use sync_core::Change;
use sync_core::OperationState::Accepted;

use super::World;
use super::choices::parse_key;
use crate::simulation::Event;
use crate::simulation::line::Line;
use crate::simulation::records::{
    RecordKey, TABLES, changed_records, columns_of, describe_changes, describe_record,
};

impl World {
    /// Changes something without an operation. Returns `false` if the chosen
    /// change is not possible.
    pub(super) fn web_step(&mut self) -> bool {
        let (wanted, event) = match self.random.below(10) {
            0..=2 => (self.accepted_records(), Event::WebEditOfAcceptedRecord),
            3..=4 => (self.refused_records(), Event::WebCreatesRefusedRecord),
            5 => {
                let table = self.random.pick(&TABLES).expect("a table").0;
                let create = self.choose_create(table);
                self.web_change(&create);
                return true;
            }
            6 => (self.server_records(), Event::WebDelete),
            _ => (self.server_records(), Event::WebEdit),
        };
        let Some(record) = self.random.pick(&wanted) else {
            return false;
        };
        self.trace.count(event);
        if event == Event::WebDelete {
            let text = describe_record(&record);
            self.trace.step(format!("the web client deletes {text}"));
            self.server.delete(&record);
            return true;
        }
        let (table, key) = record;
        let known = self.server_records();
        let change = if event == Event::WebCreatesRefusedRecord {
            let columns = columns_of(&table).iter().map(|(name, _)| *name);
            let data = self.choose_values(columns, &table, &known);
            Change::insert(table, parse_key(&key), data)
        } else {
            let column = self.random.pick(columns_of(&table)).expect("a column").0;
            let data = self.choose_values([column], &table, &known);
            Change::update(table, parse_key(&key), data)
        };
        self.web_change(&change);
        true
    }

    /// Records of accepted edits that the server still has.
    fn accepted_records(&self) -> Vec<RecordKey> {
        let lines = self.computers.iter().map(|computer| &computer.line);
        let accepted = lines.flat_map(|line| &line.edits);
        let accepted = accepted.filter(|edit| edit.state == Accepted);
        let records = accepted.flat_map(|edit| changed_records(&edit.changes));
        let on_server = records.filter(|record| self.server.rows().contains_key(record));
        on_server.collect()
    }

    /// Records of refused edits that the server does not have.
    fn refused_records(&self) -> Vec<RecordKey> {
        let lines = self.computers.iter().map(|computer| &computer.line);
        let refused = lines.flat_map(Line::hidden_records);
        let missing = refused.filter(|record| !self.server.rows().contains_key(record));
        missing.collect()
    }

    pub(super) fn web_change(&mut self, change: &Change) {
        let text = describe_changes(std::slice::from_ref(change));
        self.trace.step(format!("the web client saves: {text}"));
        self.server.edit(change);
    }

    pub(super) fn server_records(&self) -> Vec<RecordKey> {
        self.server.rows().keys().cloned().collect()
    }
}

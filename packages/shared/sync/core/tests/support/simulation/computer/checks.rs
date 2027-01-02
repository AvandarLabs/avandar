//! Comparisons of a computer's store with what it should hold.

use std::collections::BTreeSet;

use serde_json::json;
use sync_core::OperationState::{Accepted, Sending, Waiting};
use sync_core::Read;

use super::{Computer, describe_ids};
use crate::simulation::records::{RecordKey, Rows, TABLES, describe_record, number};
use crate::simulation::server::Server;
use crate::simulation::{Check, Step, Violation};

impl Computer {
    /// Compares the store with everything that the person decided and the server
    /// answered.
    pub fn check(&self, server: &Server) -> Step {
        self.check_applied(server)?;
        self.check_line()?;
        let missing = self
            .line
            .find_edit_without_its_record(|record| server.has_known(record));
        if let Some((id, record)) = missing {
            let (edit, record) = (number(id), describe_record(&record));
            let detail = format!("may send edit {edit} before {record} exists");
            return Err(self.violation(Check::RecordComesFirst, &detail));
        }
        self.compare_rows(&self.line.rows())
    }

    /// The server has each accepted edit once, and none that was refused or taken
    /// back.
    fn check_applied(&self, server: &Server) -> Step {
        let in_line = self.line.edits.iter().map(|edit| (edit.id, edit.state));
        let expected = in_line.filter_map(|(id, state)| match state {
            Accepted => Some((id, 1)),
            Sending => None,
            _ => Some((id, 0)),
        });
        for (id, count) in expected.chain(self.taken_back.iter().map(|id| (*id, 0))) {
            let found = server.num_applied(id);
            if found != count {
                let edit = number(id);
                let detail = format!("has edit {edit}, applied {found} times and not {count}");
                return Err(self.violation(Check::AppliedOnce, &detail));
            }
        }
        Ok(())
    }

    fn check_line(&self) -> Step {
        let stored = self.operations()?;
        let stored_ids: Vec<_> = stored.iter().map(|edit| edit.operation_id).collect();
        let edits = &self.line.edits;
        if let Some(lost) = edits.iter().find(|edit| !stored_ids.contains(&edit.id)) {
            let detail = format!("lost edit {}", number(lost.id));
            return Err(self.violation(Check::NoEditDisappears, &detail));
        }
        let ids: Vec<_> = edits.iter().map(|edit| edit.id).collect();
        if stored_ids != ids {
            let (found, expected) = (describe_ids(&stored_ids), describe_ids(&ids));
            let detail = format!("has the line {found}, not {expected}");
            return Err(self.violation(Check::OrderHolds, &detail));
        }
        if let Some(id) = self.line.first_released() {
            let detail = format!("blocks edit {}, which needs no refused one", number(id));
            return Err(self.violation(Check::EverythingArrives, &detail));
        }
        for (edit, stored) in edits.iter().zip(&stored) {
            let is_unsent = |state| matches!(state, Waiting | Sending);
            // Which of these two it is shows in what happens to the edit.
            let is_same_state =
                edit.state == stored.state || is_unsent(edit.state) && is_unsent(stored.state);
            if !is_same_state || edit.blocked_by != stored.blocked_by {
                let (found, by) = (stored.state, stored.blocked_by.map(number));
                let (expected, expected_by) = (edit.state, edit.blocked_by.map(number));
                let detail = format!(
                    "has edit {} as {found:?} by {by:?}, not {expected:?} by {expected_by:?}",
                    number(edit.id)
                );
                return Err(self.violation(Check::OrderHolds, &detail));
            }
            if edit.seq != stored.seq || edit.request_bytes != stored.request_bytes {
                let detail = format!("changed the place or bytes of edit {}", number(edit.id));
                return Err(self.violation(Check::OrderHolds, &detail));
            }
        }
        Ok(())
    }

    /// Fails unless the screen shows exactly these rows.
    pub fn compare_rows(&self, expected: &Rows) -> Step {
        let shown = self.read_rows()?;
        if shown == *expected {
            return Ok(());
        }
        let records: BTreeSet<_> = shown.keys().chain(expected.keys()).collect();
        let differs = |record: &&RecordKey| shown.get(*record) != expected.get(*record);
        let differences = records.into_iter().filter(differs).map(|record| {
            let (found, expected) = (json!(shown.get(record)), json!(expected.get(record)));
            let record = describe_record(record);
            format!("{record} as {found}, not {expected}")
        });
        let detail = format!("shows {}", differences.collect::<Vec<_>>().join("; "));
        Err(self.violation(Check::RowsAgree, &detail))
    }

    fn read_rows(&self) -> Result<Rows, Violation> {
        let mut shown = Rows::new();
        for (table, _) in TABLES {
            let rows = self.core.read(Read::table(table));
            for row in rows.map_err(|error| self.unexpected("read", &error))? {
                let key = row["id"].as_str().expect("a key").to_owned();
                shown.insert((table.to_owned(), key), row);
            }
        }
        Ok(shown)
    }
}

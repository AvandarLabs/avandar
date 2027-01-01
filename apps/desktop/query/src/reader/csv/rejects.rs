//! Lists the rows of a CSV file that are kept out, and why.

use std::ops::Range;

use avandar_query::{ImportError, wire::REJECTS_TABLE};
use duckdb::params;

use super::{MOST_REJECTS, REJECTED_CHARACTERS, table::Table};
use crate::reader::{
    Failure,
    csv_rows::{Row, RowLines},
    not_kept,
};

/// One reason why a row is kept out.
pub(super) struct Reject {
    pub(super) lines: RowLines,
    /// Where the row starts in the file.
    pub(super) start: u64,
    /// The start of the row.
    pub(super) text: String,
    /// The index of the column that it is about.
    pub(super) column: Option<usize>,
    /// What the engine calls it, if it has a name for it.
    pub(super) reason: &'static str,
}

impl Table<'_> {
    /// Adds a row to the list, unless that is full.
    pub(super) fn list_row(
        &mut self,
        row: Row,
        reason: &'static str,
        column: Option<usize>,
    ) -> Result<(), ImportError> {
        if self.rejects.len() < MOST_REJECTS {
            let reject = self.reject(row.lines, row.bytes, column, reason)?;
            self.rejects.push(reject);
        }
        Ok(())
    }

    /// Adds the first `most` texts of the part that do not fit their columns.
    pub(super) fn list_misfits(&mut self, most: usize) -> Result<(), Failure> {
        self.file.reader.go_on()?;
        let connection = self.file.reader.engine.connection();
        let mut statement = connection.prepare(&self.statements.misfits)?;
        let mut rows = statement.query([])?;
        let mut num_listed = 0;
        while num_listed < most
            && let Some(row) = rows.next()?
        {
            let lines = RowLines {
                first: row.get(0)?,
                last: row.get(1)?,
            };
            let bytes = row.get(2)?..row.get(3)?;
            let columns: String = row.get(4)?;
            for column in columns.split(',').filter_map(|index| index.parse().ok()) {
                let reject = self.reject(lines, bytes.clone(), Some(column), "CAST")?;
                self.rejects.push(reject);
                num_listed += 1;
            }
        }
        Ok(())
    }

    fn reject(
        &self,
        lines: RowLines,
        bytes: Range<u64>,
        column: Option<usize>,
        reason: &'static str,
    ) -> Result<Reject, ImportError> {
        // No character has more than four bytes.
        let most_bytes = REJECTED_CHARACTERS as u64 * 4;
        let num_bytes = (bytes.end - bytes.start).min(most_bytes);
        let text = self.file.text_at(bytes.start, num_bytes)?;
        Ok(Reject {
            lines,
            start: bytes.start,
            text: text.chars().take(REJECTED_CHARACTERS).collect(),
            column,
            reason,
        })
    }

    /// Keeps the list in [`REJECTS_TABLE`].
    pub(super) fn keep_rejects(&self) -> Result<(), Failure> {
        let reader = self.file.reader;
        reader.execute(&format!(
            "CREATE TEMP TABLE {REJECTS_TABLE} (line UBIGINT, last_line UBIGINT, \
             column_idx UBIGINT, column_name VARCHAR, error_type VARCHAR, csv_line VARCHAR)"
        ))?;
        let connection = reader.engine.connection();
        let mut appender = connection
            .appender_to_catalog_and_db(REJECTS_TABLE, "temp", "main")
            .map_err(not_kept)?;
        for reject in &self.rejects {
            appender
                .append_row(params![
                    reject.lines.first,
                    reject.lines.last,
                    // Counted from one, as in the engine.
                    reject.column.map(|index| index as u64 + 1),
                    reject.column.map(|index| &self.columns[index].name),
                    reject.reason,
                    reject.text,
                ])
                .map_err(not_kept)?;
        }
        Ok(appender.flush().map_err(not_kept)?)
    }
}

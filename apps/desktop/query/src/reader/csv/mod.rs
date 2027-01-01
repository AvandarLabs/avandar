//! Reads a CSV file. The engine detects its options and types on a sample, with
//! the steps of the web app in `src/clients/DuckDbClient/csvParse`, and turns
//! texts into values. It never opens the chosen file.
//!
//! The rows and cells come from [`Rows`]. Each row is kept as the file has it,
//! or it is listed, or the file is refused.

mod detect;
mod engine_errors;
mod rejects;
mod sample;
mod table;
#[cfg(test)]
mod tests;

use std::{
    collections::HashSet,
    io::{Read, Seek, SeekFrom},
};

use avandar_query::{
    Column, CsvDetails, CsvDialect, CsvOptions, Details, ImportError,
    wire::{ImportAction, ImportTask, Imported},
};

use self::{engine_errors::is_about_options, table::Table};
use super::{
    Failure, Reader,
    csv_dialect::{dialect_from_options, has_zero_byte, is_known_type},
    csv_rows::{Marks, Rows},
    unreadable,
    utf8_text::Utf8Text,
};

/// The first rows of the file, for the detection.
const SAMPLE_FILE: &str = "sample.csv";

/// How many entries the list of rejected rows has at most.
const MOST_REJECTS: usize = 1001;

/// How much of a row that was kept out is shown.
const REJECTED_CHARACTERS: usize = 10_000;

/// Keeps the rows of a CSV file.
pub(super) fn import(
    reader: &Reader<'_>,
    task: &ImportTask,
    options: &CsvOptions,
) -> Result<Imported, ImportError> {
    if has_zero_byte(options) || !are_valid_columns(&options.columns) {
        return Err(ImportError::InvalidOptions);
    }
    let text = Utf8Text::open(reader, &task.source)?;
    if text.is_empty {
        return Err(ImportError::NoRows);
    }
    let file = CsvFile {
        reader,
        text: &text,
        options,
    };
    file.import(task.action)
        .map_err(|failure| failure.sorted(|error| file.reason(error)))
}

/// Checks the columns that the person chose. The engine would give a second
/// column with the same name another one.
fn are_valid_columns(columns: &[Column]) -> bool {
    let mut names = HashSet::new();
    columns.iter().all(|column| {
        is_known_type(&column.data_type) && names.insert(column.name.to_ascii_lowercase())
    })
}

struct CsvFile<'a> {
    reader: &'a Reader<'a>,
    text: &'a Utf8Text,
    options: &'a CsvOptions,
}

impl CsvFile<'_> {
    fn import(&self, action: ImportAction) -> Result<Imported, Failure> {
        let detected = self.detect()?;
        let mut table = Table::open(self, &detected)?;
        let (columns, rows) = match action {
            ImportAction::Inspect => table.preview(),
            ImportAction::Convert => table.load(),
        }?;
        let (num_lines_above, rounded_numbers) = (table.num_lines_above, table.rounded_numbers);
        let num_rejected_rows = table.num_rejected_rows;
        let num_rows_above = table.num_rows_above;
        drop(table);
        Ok(Imported {
            columns,
            rows,
            details: Details::Csv(CsvDetails {
                dialect: Box::new(CsvDialect {
                    skip_rows: u32::try_from(num_lines_above).unwrap_or(u32::MAX),
                    ..detected.dialect
                }),
                rounded_numbers,
                num_rejected_rows,
                num_rows_above,
                // The library reads them from their table.
                rejected_rows: Vec::new(),
            }),
        })
    }

    /// Reads the file from its first byte.
    pub(super) fn rows(&self, dialect: &CsvDialect) -> Result<Rows<'_>, ImportError> {
        let marks = Marks::new(dialect).ok_or(ImportError::InvalidOptions)?;
        Ok(Rows::new(self.text.read()?, marks, || self.reader.go_on()))
    }

    /// Returns the line end at a place in the file, in escaped form.
    fn line_end_at(&self, start: u64) -> Result<Option<String>, ImportError> {
        let line_end = match self.text_at(start, 2)?.as_bytes() {
            [b'\r', b'\n'] => r"\r\n",
            [b'\r', ..] => r"\r",
            [b'\n', ..] => r"\n",
            _ => return Ok(None),
        };
        Ok(Some(line_end.to_owned()))
    }

    /// Reads at most `num_bytes` of the file from `start` on.
    pub(super) fn text_at(&self, start: u64, num_bytes: u64) -> Result<String, ImportError> {
        let mut file = self.text.read()?;
        let mut bytes = Vec::new();
        file.seek(SeekFrom::Start(start))
            .and_then(|_| file.take(num_bytes).read_to_end(&mut bytes))
            .map_err(unreadable)?;
        Ok(String::from_utf8_lossy(&bytes).into_owned())
    }

    /// Says why the engine did not read the file. Without choices of the person
    /// the options are always good, so it can only be the file.
    fn reason(&self, error: duckdb::Error) -> ImportError {
        let defaults = dialect_from_options(&CsvOptions::default());
        // A comma or no line to skip can be chosen too, and then the dialect is
        // still the default.
        let has_choices = dialect_from_options(self.options) != defaults
            || self.options.delimiter.is_some()
            || self.options.skip_rows.is_some();
        if has_choices && is_about_options(&error) {
            ImportError::InvalidOptions
        } else {
            super::reason(error)
        }
    }
}

//! Detects the options and the types of a CSV file on samples of it.

use std::{fs, path::Path};

use avandar_query::{CsvDialect, ImportError};

use super::{
    CsvFile, SAMPLE_FILE,
    engine_errors::is_refused_option,
    sample::{Sample, SampleRows},
};
use crate::{
    engine::literal,
    reader::{
        Failure,
        csv_dialect::{Sniffed, dialect_from_options, merged, sniff_arguments},
    },
};

/// What is known about a file before its rows are read.
pub(super) struct Detected {
    /// Its `skip_rows` is not that of the file yet.
    pub(super) dialect: CsvDialect,
    /// The names of the columns in the file, whatever the person chose.
    pub(super) names: Vec<String>,
    /// How many rows of the file are above the table, whether or not they were
    /// in the sample.
    pub(super) num_rows_above: u32,
    /// Whether the table starts at the first row of the sample.
    pub(super) is_whole_sample: bool,
}

impl Detected {
    /// Returns what the person chose, with the marks that divide this table.
    fn with_marks(&self, chosen: &CsvDialect) -> CsvDialect {
        CsvDialect {
            delimiter: self.dialect.delimiter.clone(),
            quote: self.dialect.quote.clone(),
            escape: self.dialect.escape.clone(),
            ..chosen.clone()
        }
    }
}

/// What the engine made of one sample.
struct Attempt {
    result: Result<Detected, Failure>,
    /// Whether a broken quotation mark ended the sample.
    is_cut: bool,
    /// Whether rows that start with `#` are not in the sample.
    has_notes: bool,
}

impl Attempt {
    /// Reports whether the engine found nothing in the sample that fits the
    /// options. The reason can be in the file.
    fn is_undetected(&self) -> bool {
        matches!(&self.result, Err(Failure::Engine(error)) if !is_refused_option(error))
    }

    /// The escape to try when nobody chose one: what the engine found, or a
    /// backslash when the usual marks break.
    fn other_escape(&self) -> Option<String> {
        if let Ok(Detected { dialect, .. }) = &self.result
            && dialect.escape != dialect.quote
        {
            return dialect.escape.clone();
        }
        let can_help = self.is_cut && (self.result.is_ok() || self.is_undetected());
        can_help.then(|| "\\".into())
    }
}

impl CsvFile<'_> {
    /// Detects what the person did not choose.
    pub(super) fn detect(&self) -> Result<Detected, Failure> {
        let chosen = dialect_from_options(self.options);
        let attempt = self.detect_with(&chosen);
        if self.options.escape.is_none()
            && let Some(escape) = attempt.other_escape()
        {
            let escaped = self.detect_with(&CsvDialect {
                escape: Some(escape),
                ..chosen.clone()
            });
            if escaped.result.is_ok() && !escaped.is_cut {
                return escaped.result;
            }
        }
        if attempt.is_undetected() {
            // The engine says only that nothing fits. A broken quotation mark
            // says more.
            let mut rows = self.rows(&chosen)?;
            rows.skip_lines(chosen.skip_rows)?;
            while rows.next()?.is_some() {}
        }
        attempt.result
    }

    /// Detects what `chosen` leaves out.
    fn detect_with(&self, chosen: &CsvDialect) -> Attempt {
        if self.options.skip_rows.is_some() {
            return self.detect_from_first_row(chosen);
        }
        if chosen.comment.is_some() {
            return self.sniff(chosen, SampleRows::All);
        }
        // Notes have other cells than the table, so they do not help to find
        // it.
        let without_notes = self.sniff(chosen, SampleRows::NoNotes);
        if !without_notes.has_notes {
            return without_notes;
        }
        if without_notes.is_undetected() {
            return self.sniff(chosen, SampleRows::All);
        }
        let Ok(detected) = &without_notes.result else {
            return without_notes;
        };
        let marks = detected.with_marks(chosen);
        let width = detected.names.len();
        match self.first_like(&marks, detected.num_rows_above, width) {
            // The rows of the table that start with `#` count for its types.
            Ok(first) => self.detect_table(&marks, without_notes, first, Some(width)),
            Err(_) => without_notes,
        }
    }

    /// Detects the table that starts where the person says. The engine looks
    /// for a start of its own when later rows have more cells.
    fn detect_from_first_row(&self, chosen: &CsvDialect) -> Attempt {
        let all = self.sniff(chosen, SampleRows::All);
        let marks = match &all.result {
            Ok(detected) if !detected.is_whole_sample => detected.with_marks(chosen),
            Err(_) if all.is_undetected() => chosen.clone(),
            _ => return all,
        };
        self.detect_table(&marks, all, 0, None)
    }

    /// Detects the table that starts at row `first`, with only the rows that
    /// are as wide. The others are listed later. Returns `found` when there is
    /// none.
    fn detect_table(
        &self,
        marks: &CsvDialect,
        found: Attempt,
        first: u32,
        width: Option<usize>,
    ) -> Attempt {
        let table = self.sniff(marks, SampleRows::SameWidth { first, width });
        let starts_there = matches!(&table.result, Ok(detected) if detected.is_whole_sample);
        if starts_there { table } else { found }
    }

    /// Returns the first of the rows directly above row `table` that have
    /// `width` cells too, or `table` when there is none. They belong to the
    /// table: a header can start with `#`.
    fn first_like(&self, marks: &CsvDialect, table: u32, width: usize) -> Result<u32, ImportError> {
        let mut rows = self.rows(marks)?;
        let mut first = None;
        for number in 0..table {
            let is_like =
                rows.next()?.is_some_and(|row| !row.bytes.is_empty()) && rows.num_cells() == width;
            first = is_like.then(|| first.unwrap_or(number));
        }
        Ok(first.unwrap_or(table))
    }

    /// Follows `sniffCsvWithDuckDb`, with a sample of the file.
    fn sniff(&self, chosen: &CsvDialect, sample_rows: SampleRows) -> Attempt {
        let path = self.reader.engine.scratch().join(SAMPLE_FILE);
        let attempt = match self.write_sample(chosen, sample_rows, &path) {
            Ok(sample) => Attempt {
                result: self.sniff_sample(chosen, sample_rows, &sample, &path),
                is_cut: sample.is_cut,
                has_notes: sample.has_notes,
            },
            Err(error) => Attempt {
                result: Err(error.into()),
                is_cut: false,
                has_notes: false,
            },
        };
        // The rest of the scratch folder goes later in any case.
        let _ = fs::remove_file(&path);
        attempt
    }

    fn sniff_sample(
        &self,
        chosen: &CsvDialect,
        sample_rows: SampleRows,
        sample: &Sample,
        path: &Path,
    ) -> Result<Detected, Failure> {
        let least_rows = match sample_rows {
            SampleRows::All => 0,
            SampleRows::NoNotes => usize::from(sample.has_notes),
            // One row alone is a title.
            SampleRows::SameWidth { .. } => 2,
        };
        if sample.num_full_rows < least_rows {
            return Err(duckdb::Error::QueryReturnedNoRows.into());
        }
        let sniffed = self.reader.value::<String>(&format!(
            "SELECT to_json(sniffed)::VARCHAR FROM sniff_csv({}, {}) sniffed",
            literal(&path.to_string_lossy()),
            sniff_arguments(chosen)
        ))?;
        let sniffed: Sniffed =
            serde_json::from_str(&sniffed).map_err(|_| ImportError::BrokenFile)?;
        self.reader.check_columns(sniffed.num_columns())?;
        let first_row = sample.rows.get(sniffed.num_rows_above() as usize);
        Ok(Detected {
            names: sniffed.names(),
            num_rows_above: first_row.copied().unwrap_or(0),
            is_whole_sample: sniffed.num_rows_above() == 0,
            dialect: CsvDialect {
                newline_delimiter: self.line_end_at(sample.first_row_end)?,
                ..merged(self.options, sniffed)
            },
        })
    }
}

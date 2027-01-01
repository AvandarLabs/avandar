//! Reads a CSV file. The engine detects its options and types on a sample, with
//! the steps of the web app in `src/clients/DuckDbClient/csvParse`, and turns
//! texts into values. It never opens the chosen file.
//!
//! The rows and cells come from [`Rows`]. Each row is kept as the file has it,
//! or it is listed, or the file is refused.

use std::{
    collections::HashSet,
    fs::{self, File},
    io::{self, BufWriter, Read, Seek, SeekFrom, Write},
    ops::Range,
    path::Path,
};

use avandar_query::{
    Column, CsvDetails, CsvDialect, CsvOptions, Details, ImportError,
    wire::{ImportAction, ImportTask, Imported, REJECTS_TABLE},
};
use duckdb::{ToSql, appender_params_from_iter, params};

use super::{
    Failure, Kept, MOST_GROUP_ROWS, MOST_PART_BYTES, Reader,
    csv_dialect::{
        SAMPLE_ROWS, Sniffed, dialect_from_options, has_zero_byte, is_known_type, merged,
        sniff_arguments,
    },
    csv_rows::{MOST_ROW_BYTES, Marks, NOTE, Row, RowLines, Rows},
    csv_values::{Statements, TEXTS_TABLE},
    group_rows, not_kept,
    parquet::table_of,
    unreadable, unwritable,
    utf8_text::Utf8Text,
};
use crate::engine::literal;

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

/// Which rows at the start of a file the engine gets to detect its options.
#[derive(Clone, Copy, PartialEq)]
enum SampleRows {
    All,
    /// Without the rows that start with [`NOTE`]. Only the last one of those above
    /// the table stays, because it can be the header.
    LastNote,
    /// Without any row that starts with [`NOTE`].
    NoNotes,
    /// Only rows with as many cells as the first one that is not empty.
    SameWidth,
}

/// What is known about a file before its rows are read.
struct Detected {
    /// Its `skip_rows` is not that of the file yet.
    dialect: CsvDialect,
    /// The names of the columns in the file, whatever the person chose.
    names: Vec<String>,
    sample_rows: SampleRows,
    /// How many lines at the start of the file are not in the sample, because
    /// they are notes or empty.
    num_note_lines: u32,
    /// How many rows of the sample the engine left out above the header.
    num_rows_above: u32,
}

impl Detected {
    /// Reports whether the row is a note that the engine did not get.
    fn is_unseen(&self, row: &Row) -> bool {
        row.is_note
            && match self.sample_rows {
                SampleRows::All | SampleRows::SameWidth => false,
                SampleRows::LastNote => row.lines.first != u64::from(self.num_note_lines) + 1,
                SampleRows::NoNotes => true,
            }
    }

    /// Reports whether the header itself starts with [`NOTE`]. No other note can
    /// be the header then.
    fn has_note_as_header(&self) -> bool {
        let name = self.names.first();
        name.is_some_and(|name| name.as_bytes().first() == Some(&NOTE))
    }

    /// Checks the row that was read last, which is above the header. A note that
    /// can be the header, or have it in a quoted cell, refuses the file. The
    /// engine then took a row below it for the header.
    fn check_note(&self, row: &Row, rows: &Rows<'_>) -> Result<(), ImportError> {
        let has_many_lines = row.lines.first < row.lines.last;
        let can_have_header = has_many_lines || rows.num_cells() == self.names.len();
        if row.is_note && can_have_header && !self.has_note_as_header() {
            return Err(ImportError::BrokenFile);
        }
        Ok(())
    }
}

/// What the engine made of one sample.
struct Attempt {
    result: Result<Detected, Failure>,
    /// Whether a broken quotation mark ended the sample.
    is_cut: bool,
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

    /// Detects what the person did not choose.
    fn detect(&self) -> Result<Detected, Failure> {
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
        let mut attempt = self.sniff(chosen, SampleRows::All);
        if self.options.skip_rows.is_some() {
            return self.detect_from_first_row(chosen, attempt);
        }
        if chosen.comment.is_none() {
            // Notes have other cells than the rows of the table. The ones below
            // its header are rows that do not fit, so the person sees them.
            for sample_rows in [SampleRows::LastNote, SampleRows::NoNotes] {
                if !attempt.is_undetected() {
                    break;
                }
                let without_notes = self.sniff(chosen, sample_rows);
                if !without_notes.is_undetected() {
                    attempt = without_notes;
                }
            }
        }
        attempt
    }

    /// Detects the table that starts where the person says. The engine looks for
    /// a start of its own when later rows have more cells, so it then gets only
    /// the rows that are like the first one. The others are listed later.
    fn detect_from_first_row(&self, chosen: &CsvDialect, attempt: Attempt) -> Attempt {
        let marks = match &attempt.result {
            Ok(Detected {
                dialect,
                num_rows_above: 1..,
                ..
            }) => CsvDialect {
                delimiter: dialect.delimiter.clone(),
                quote: dialect.quote.clone(),
                escape: dialect.escape.clone(),
                ..chosen.clone()
            },
            Err(_) if attempt.is_undetected() => chosen.clone(),
            _ => return attempt,
        };
        let from_first_row = self.sniff(&marks, SampleRows::SameWidth);
        let starts_there = matches!(
            from_first_row.result,
            Ok(Detected {
                num_rows_above: 0,
                ..
            })
        );
        if starts_there {
            from_first_row
        } else {
            attempt
        }
    }

    /// Follows `sniffCsvWithDuckDb`, with a sample of the file.
    fn sniff(&self, chosen: &CsvDialect, sample_rows: SampleRows) -> Attempt {
        let path = self.reader.engine.scratch().join(SAMPLE_FILE);
        let attempt = match self.write_sample(chosen, sample_rows, &path) {
            Ok(sample) => Attempt {
                result: self.sniff_sample(chosen, sample_rows, &sample, &path),
                is_cut: sample.is_cut,
            },
            Err(error) => Attempt {
                result: Err(error.into()),
                is_cut: false,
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
        if sample_rows == SampleRows::SameWidth && sample.num_rows < 2 {
            // The first row is a title, and no row of a table is like it.
            return Err(ImportError::InvalidOptions.into());
        }
        let sniffed = self.reader.value::<String>(&format!(
            "SELECT to_json(sniffed)::VARCHAR FROM sniff_csv({}, {}) sniffed",
            literal(&path.to_string_lossy()),
            sniff_arguments(chosen)
        ))?;
        let sniffed: Sniffed =
            serde_json::from_str(&sniffed).map_err(|_| ImportError::BrokenFile)?;
        self.reader.check_columns(sniffed.num_columns())?;
        Ok(Detected {
            names: sniffed.names(),
            sample_rows,
            num_note_lines: sample.num_note_lines,
            num_rows_above: sniffed.num_rows_above(),
            dialect: CsvDialect {
                newline_delimiter: self.line_end_at(sample.first_row_end)?,
                ..merged(self.options, sniffed)
            },
        })
    }

    /// Writes the first rows as they stand in the file, each with `\n` after it,
    /// and without the lines that the person skips. Rows that are too long for
    /// the engine are left out. It counts their quotes and delimiters too. A row
    /// of which it would read other cells is written in another way. The sample
    /// ends early after [`MOST_PART_BYTES`].
    fn write_sample(
        &self,
        chosen: &CsvDialect,
        sample_rows: SampleRows,
        path: &Path,
    ) -> Result<Sample, ImportError> {
        let mut file = BufWriter::new(File::create_new(path).map_err(unwritable)?);
        let mut rows = self.rows(chosen)?;
        rows.skip_lines(chosen.skip_rows)?;
        let mut sample = Sample::default();
        if matches!(sample_rows, SampleRows::LastNote | SampleRows::NoNotes) {
            let (num_lines, num_above_last) = rows.skip_notes()?;
            sample.num_note_lines = num_lines;
            if sample_rows == SampleRows::LastNote {
                sample.num_note_lines = num_above_last;
                rows = self.rows(chosen)?;
                rows.skip_lines(num_above_last)?;
            }
        }
        let mut text = self.text.read()?;
        let (mut first_width, mut num_bytes) = (None, 0);
        // The engine looks at half of them, so it knows that more follow.
        for number in 0..2 * SAMPLE_ROWS {
            let row = match rows.next() {
                Ok(Some(row)) => row,
                Ok(None) => break,
                // Where a row ends after a broken quotation mark is not known.
                Err(ImportError::BrokenLine { .. }) => {
                    sample.is_cut = true;
                    break;
                }
                Err(error) => return Err(error),
            };
            if number == 0 {
                sample.first_row_end = row.bytes.end;
            }
            let quoted = rows.quoted_again();
            let length = quoted
                .as_ref()
                .map_or(row.bytes.end - row.bytes.start, |row| row.len() as u64);
            if row.is_too_long || length >= MOST_ROW_BYTES as u64 {
                continue;
            }
            let num_cells = rows.num_cells();
            let is_in_sample = match sample_rows {
                SampleRows::All => true,
                SampleRows::LastNote => !row.is_note || number == 0,
                SampleRows::NoNotes => !row.is_note,
                SampleRows::SameWidth => {
                    length > 0 && *first_width.get_or_insert(num_cells) == num_cells
                }
            };
            if !is_in_sample {
                continue;
            }
            if let Some(quoted) = quoted {
                file.write_all(&quoted).map_err(unwritable)?;
            } else {
                text.seek(SeekFrom::Start(row.bytes.start))
                    .map_err(unreadable)?;
                let mut row = Read::by_ref(&mut text).take(length);
                // These bytes were read a moment ago, so a failure is about
                // writing.
                io::copy(&mut row, &mut file).map_err(unwritable)?;
            }
            file.write_all(b"\n").map_err(unwritable)?;
            sample.num_rows += 1;
            num_bytes += length + 1;
            if num_bytes >= MOST_PART_BYTES as u64 {
                break;
            }
        }
        file.flush().map_err(unwritable)?;
        Ok(sample)
    }

    /// Checks the lines at the start of the file that are not in the sample. One
    /// with a broken quotation mark is a note like any other.
    fn check_first_notes(&self, detected: &Detected) -> Result<(), ImportError> {
        if detected.has_note_as_header() {
            return Ok(());
        }
        let mut rows = self.rows(&detected.dialect)?;
        // A row with more than one line does not pass.
        for line in 1..=detected.num_note_lines {
            match rows.next() {
                Ok(Some(row)) => detected.check_note(&row, &rows)?,
                Ok(None) => break,
                Err(ImportError::BrokenLine { .. }) => {
                    rows = self.rows(&detected.dialect)?;
                    rows.skip_lines(line)?;
                }
                Err(error) => return Err(error),
            }
        }
        Ok(())
    }

    /// Reads the file from its first byte.
    fn rows(&self, dialect: &CsvDialect) -> Result<Rows<'_>, ImportError> {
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
    fn text_at(&self, start: u64, num_bytes: u64) -> Result<String, ImportError> {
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

/// What writing a sample found out about the file.
#[derive(Default)]
struct Sample {
    num_note_lines: u32,
    num_rows: u32,
    /// Whether a broken quotation mark ended it.
    is_cut: bool,
    /// Where the first row of the sample ends in the file.
    first_row_end: u64,
}

/// The table in the file. Its rows go through [`TEXTS_TABLE`] in parts.
struct Table<'a> {
    file: &'a CsvFile<'a>,
    columns: &'a [Column],
    statements: Statements,
    /// What is left of the file.
    rows: Rows<'a>,
    num_lines_above: u64,
    /// How many rows the current part has, and how much text is in them.
    part_rows: u64,
    part_bytes: usize,
    rounded_numbers: u64,
    num_rejected_rows: u64,
    num_rows_above: u64,
    rejects: Vec<Reject>,
}

/// One reason why a row is kept out.
struct Reject {
    lines: RowLines,
    /// Where the row starts in the file.
    start: u64,
    /// The start of the row.
    text: String,
    /// The index of the column that it is about.
    column: Option<usize>,
    /// What the engine calls it, if it has a name for it.
    reason: &'static str,
}

impl<'a> Table<'a> {
    /// Checks the options with the engine, and reads the file up to the first
    /// row below the header.
    fn open(file: &'a CsvFile<'a>, detected: &'a Detected) -> Result<Self, Failure> {
        let dialect = &detected.dialect;
        let statements = Statements::new(dialect);
        check_statements(file.reader, dialect, &statements)?;
        let mut rows = file.rows(dialect)?;
        if file.options.skip_rows.is_some() {
            rows.skip_lines(dialect.skip_rows)?;
        } else {
            file.check_first_notes(detected)?;
            rows.skip_lines(detected.num_note_lines)?;
        }
        let mut table = Self {
            file,
            columns: &dialect.columns,
            statements,
            num_lines_above: rows.num_lines(),
            rows,
            part_rows: 0,
            part_bytes: 0,
            rounded_numbers: 0,
            num_rejected_rows: 0,
            num_rows_above: 0,
            rejects: Vec::new(),
        };
        if file.options.skip_rows.is_none() {
            table.skip_rows_above(detected)?;
        }
        if dialect.has_header {
            table.read_header(detected)?;
        }
        Ok(table)
    }

    /// Lists the rows that the engine left out above the header, such as a title
    /// or the first rows of a table that got more columns later. Notes and empty
    /// lines are no rows.
    fn skip_rows_above(&mut self, detected: &Detected) -> Result<(), ImportError> {
        let mut num_left = detected.num_rows_above;
        while num_left > 0
            && let Some(row) = self.rows.next()?
        {
            detected.check_note(&row, &self.rows)?;
            if detected.is_unseen(&row) {
                continue;
            }
            num_left -= 1;
            if !row.is_note && !row.bytes.is_empty() {
                self.num_rows_above += 1;
                self.list_row(row, "ABOVE HEADER", None)?;
            }
        }
        self.num_lines_above = self.rows.num_lines();
        Ok(())
    }

    /// Leaves out the header. Refuses the file when the engine found the names
    /// in another row, because it then looked at other rows than these.
    fn read_header(&mut self, detected: &Detected) -> Result<(), ImportError> {
        let names = &detected.names;
        // What the engine makes of a file with nothing but empty lines.
        let is_unnamed = names[..] == ["column0"];
        let header = loop {
            match self.rows.next()? {
                Some(row) if row.bytes.is_empty() && !is_unnamed => {}
                Some(row) if detected.is_unseen(&row) => {
                    detected.check_note(&row, &self.rows)?;
                    self.num_lines_above = self.rows.num_lines();
                }
                row => break row,
            }
        };
        let has_name = |(cell, name): (&[u8], &String)| {
            let cell = String::from_utf8_lossy(cell);
            // The engine adds a number to a name that it has already.
            name.trim().starts_with(match cell.trim() {
                "" => "column",
                cell => cell,
            })
        };
        let is_header = header.is_some_and(|row| !row.is_too_long)
            && self.rows.num_cells() == names.len()
            && self.rows.cells().zip(names).all(has_name);
        if is_header {
            Ok(())
        } else if self.file.options.skip_rows.is_some() {
            Err(ImportError::InvalidOptions)
        } else {
            Err(ImportError::BrokenFile)
        }
    }

    /// Keeps the first rows of the first part.
    fn preview(&mut self) -> Result<Kept, Failure> {
        let reader = self.file.reader;
        self.fill_part()?;
        let num_misfits = reader.value::<u64>(&self.statements.num_misfits)?;
        self.num_rejected_rows += num_misfits;
        self.count_rounded(num_misfits > 0)?;
        reader.keep_preview(&self.statements.values)
    }

    /// Writes every row that fits, and lists the others.
    fn load(&mut self) -> Result<Kept, Failure> {
        let reader = self.file.reader;
        let mut parts = Vec::new();
        let mut most_rows = MOST_GROUP_ROWS;
        loop {
            let first_reject = self.rejects.len();
            if !self.fill_part()? {
                break;
            }
            let num_columns = self.columns.len() as u64;
            reader.write_part(&self.statements.values, num_columns, &mut parts)?;
            let num_written = reader.value::<u64>(&format!(
                "SELECT num_rows::UBIGINT FROM parquet_file_metadata({})",
                literal(&parts[parts.len() - 1].to_string_lossy())
            ))?;
            if self.part_bytes >= MOST_PART_BYTES && num_written > 0 {
                most_rows = most_rows.min(num_written);
            }
            // Finding the others takes as long as writing these.
            let num_misfits = self.part_rows - num_written;
            self.num_rejected_rows += num_misfits;
            if num_misfits > 0 && first_reject < MOST_REJECTS {
                self.list_misfits(MOST_REJECTS - first_reject)?;
            }
            self.rejects[first_reject..].sort_by_key(|reject| reject.start);
            self.rejects.truncate(MOST_REJECTS);
            self.count_rounded(num_misfits > 0)?;
            drop_texts(reader)?;
        }
        drop_texts(reader)?;
        self.keep_rejects()?;
        if parts.is_empty() {
            return Err(ImportError::NoRows.into());
        }
        reader.stage_parts(&format!("FROM {}", table_of(&parts)), &parts, most_rows)
    }

    fn count_rounded(&mut self, has_misfits: bool) -> Result<(), Failure> {
        if let Some(count) = self.statements.num_rounded(has_misfits) {
            self.rounded_numbers += self.file.reader.value::<u64>(&count)?;
        }
        Ok(())
    }

    /// Fills [`TEXTS_TABLE`] with the next rows, as many as the result has in
    /// one group, or fewer when they reach [`MOST_PART_BYTES`]. Returns `false`
    /// when no row is left.
    fn fill_part(&mut self) -> Result<bool, Failure> {
        let num_columns = self.columns.len();
        let most_rows = group_rows(num_columns as u64);
        let reader = self.file.reader;
        reader.execute(&self.statements.create)?;
        let mut appender = reader
            .engine
            .connection()
            .appender_to_catalog_and_db(TEXTS_TABLE, "temp", "main")
            .map_err(not_kept)?;
        (self.part_rows, self.part_bytes) = (0, 0);
        let mut num_rows = 0;
        while num_rows < most_rows && self.part_bytes < MOST_PART_BYTES {
            let Some(row) = self.rows.next()? else {
                break;
            };
            if row.bytes.is_empty() && num_columns > 1 {
                continue;
            }
            num_rows += 1;
            if let Some((reason, column)) = self.shape_fault(&row) {
                self.num_rejected_rows += 1;
                self.list_row(row, reason, column)?;
                continue;
            }
            let mut texts = Vec::with_capacity(num_columns);
            for cell in self.rows.cells().take(num_columns) {
                self.part_bytes += cell.len();
                let text = str::from_utf8(cell).map_err(|_| ImportError::BrokenFile)?;
                texts.push((!text.is_empty()).then_some(text));
            }
            let (lines, bytes) = (row.lines, row.bytes);
            let place = [lines.first, lines.last, bytes.start, bytes.end];
            let place = place.iter().map(|value| value as &dyn ToSql);
            let texts = texts.iter().map(|text| text as &dyn ToSql);
            appender
                .append_row(appender_params_from_iter(place.chain(texts)))
                .map_err(not_kept)?;
            self.part_rows += 1;
        }
        appender.flush().map_err(not_kept)?;
        Ok(num_rows > 0)
    }

    /// Says what is wrong with a row that has not one cell for each column, and
    /// which column has none. Cells after the last column can be empty, as in the
    /// engine.
    fn shape_fault(&self, row: &Row) -> Option<(&'static str, Option<usize>)> {
        let (num_cells, num_columns) = (self.rows.num_cells(), self.columns.len());
        if row.is_too_long {
            Some(("LINE SIZE OVER MAXIMUM", None))
        } else if num_cells < num_columns {
            Some(("MISSING COLUMNS", Some(num_cells)))
        } else {
            let mut surplus = self.rows.cells().skip(num_columns);
            let is_wider = surplus.any(|cell| !cell.is_empty());
            is_wider.then_some(("TOO MANY COLUMNS", None))
        }
    }

    /// Adds a row to the list, unless that is full.
    fn list_row(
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
    fn list_misfits(&mut self, most: usize) -> Result<(), Failure> {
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
    fn keep_rejects(&self) -> Result<(), Failure> {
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

/// Lets the engine refuse a type, a format or a name before any row is read.
fn check_statements(
    reader: &Reader<'_>,
    dialect: &CsvDialect,
    statements: &Statements,
) -> Result<(), Failure> {
    // A format can be chosen although no column uses it.
    let formats = [&dialect.date_format, &dialect.timestamp_format];
    for format in formats.into_iter().flatten() {
        let format = literal(format);
        reader.execute(&format!("SELECT TRY_STRPTIME(NULL::VARCHAR, {format})"))?;
    }
    reader.execute(&statements.create)?;
    reader.execute(&statements.values)?;
    drop_texts(reader)
}

/// Removing only the rows would not give the memory back.
fn drop_texts(reader: &Reader<'_>) -> Result<(), Failure> {
    reader.execute(&format!("DROP TABLE temp.main.{TEXTS_TABLE}"))
}

fn message_of(error: &duckdb::Error) -> &str {
    match error {
        duckdb::Error::DuckDBFailure(_, Some(message)) => message,
        _ => "",
    }
}

/// Reports whether the engine refuses an option, or finds nothing in the file
/// that fits the options. Anything else that it says is about the file.
fn is_about_options(error: &duckdb::Error) -> bool {
    let is_nothing_found = [
        "Invalid Input Error: Error when sniffing file",
        "Invalid Input Error: CSV Sniffer",
    ]
    .iter()
    .any(|start| message_of(error).starts_with(start));
    is_nothing_found || is_refused_option(error)
}

/// Reports whether the engine refuses an option whatever the file has.
fn is_refused_option(error: &duckdb::Error) -> bool {
    let is_refused = [
        "Binder Error",
        "Catalog Error",
        "Parser Error",
        // A mark that is too long.
        "Invalid Input Error: The ",
        // A type.
        "Invalid Input Error: Value ",
        // A format of dates or moments.
        "Invalid Input Error: Could not parse ",
        "Invalid Input Error: Failed to parse format specifier",
    ]
    .iter()
    .any(|start| message_of(error).starts_with(start));
    // What the engine says about a text that it cannot divide starts with "The "
    // too.
    is_refused
        && !message_of(error).starts_with("Invalid Input Error: The CSV Parser state machine")
}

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
    Failure, Kept, Reader,
    csv_dialect::{
        SAMPLE_ROWS, Sniffed, dialect_from_options, has_zero_byte, is_known_type, merged,
        sniff_arguments,
    },
    csv_rows::{MOST_ROW_BYTES, Marks, Row, RowLines, Rows},
    csv_values::{Statements, TEXTS_TABLE},
    group_rows, not_kept,
    parquet::table_of,
    unreadable, unwritable,
    utf8_text::Utf8Text,
};
use crate::engine::literal;

/// The first rows of the file, for the detection.
const SAMPLE_FILE: &str = "sample.csv";

/// How much text is in one part of the file, if its rows are long.
const MOST_PART_BYTES: usize = 64 * 1024 * 1024;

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

/// What is known about a file before its rows are read.
struct Detected {
    /// Counts the rows above the table, and not yet their lines.
    dialect: CsvDialect,
    /// The names of the columns in the file, whatever the person chose.
    names: Vec<String>,
    /// How many lines stand above these rows, when there are notes.
    num_note_lines: u32,
    /// Whether the notes between these rows and the header do not count. The
    /// engine did not get them.
    skips_notes: bool,
}

impl Detected {
    /// Reports whether the row that was read last is a note that the engine did
    /// not get. One that can be the header, or have it in a quoted cell, refuses
    /// the file. The engine then took a row below it for the header.
    const fn leaves_out(&self, row: &Row, rows: &Rows<'_>) -> Result<bool, ImportError> {
        let is_left_out = self.skips_notes && row.is_note;
        let has_many_lines = row.lines.first < row.lines.last;
        if is_left_out && (has_many_lines || rows.num_cells() == self.names.len()) {
            return Err(ImportError::BrokenFile);
        }
        Ok(is_left_out)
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
                // The library reads them from their table.
                rejected_rows: Vec::new(),
            }),
        })
    }

    /// Detects what the person did not choose.
    fn detect(&self) -> Result<Detected, Failure> {
        let chosen = dialect_from_options(self.options);
        let mut result = self.sniff(&chosen, false);
        if is_undetected(&result) && chosen.comment.is_none() {
            // Notes have other cells than the rows of the table. The ones below
            // its header are rows that do not fit, so the person sees them.
            let without_notes = self.sniff(&chosen, true);
            if !is_undetected(&without_notes) {
                result = without_notes;
            }
        }
        if is_undetected(&result) {
            // The engine says only that nothing fits. A broken quotation mark
            // says more.
            let mut rows = self.rows(&chosen)?;
            rows.skip_lines(chosen.skip_rows)?;
            while rows.next()?.is_some() {}
        }
        result
    }

    /// Follows `sniffCsvWithDuckDb`. The detection is without notes when
    /// `leaves_out_notes` is set.
    fn sniff(&self, chosen: &CsvDialect, leaves_out_notes: bool) -> Result<Detected, Failure> {
        let path = self.reader.engine.scratch().join(SAMPLE_FILE);
        let sample = self.write_sample(chosen, leaves_out_notes, &path)?;
        let sniffed = self.reader.value::<String>(&format!(
            "SELECT to_json(sniffed)::VARCHAR FROM sniff_csv({}, {}) sniffed",
            literal(&path.to_string_lossy()),
            sniff_arguments(chosen)
        ));
        // The rest of the scratch folder goes later in any case.
        let _ = fs::remove_file(&path);
        let sniffed: Sniffed =
            serde_json::from_str(&sniffed?).map_err(|_| ImportError::BrokenFile)?;
        self.reader.check_columns(sniffed.num_columns())?;
        Ok(Detected {
            names: sniffed.names(),
            dialect: CsvDialect {
                newline_delimiter: self.line_end_at(sample.first_row_end)?,
                ..merged(self.options, sniffed)
            },
            num_note_lines: sample.num_note_lines,
            skips_notes: leaves_out_notes && self.options.skip_rows.is_none(),
        })
    }

    /// Writes the first rows as they stand in the file, each with `\n` after it,
    /// and without the lines that the person skips. Rows that are too long for
    /// the engine are left out. It counts their quotes and delimiters too.
    fn write_sample(
        &self,
        chosen: &CsvDialect,
        leaves_out_notes: bool,
        path: &Path,
    ) -> Result<Sample, ImportError> {
        let mut file = BufWriter::new(File::create_new(path).map_err(unwritable)?);
        let mut rows = self.rows(chosen)?;
        rows.skip_lines(chosen.skip_rows)?;
        let mut sample = Sample::default();
        if leaves_out_notes && self.options.skip_rows.is_none() {
            sample.num_note_lines = rows.skip_notes()?;
        }
        let mut text = self.text.read()?;
        // The engine looks at half of them, so it knows that more follow.
        for number in 0..2 * SAMPLE_ROWS {
            let row = match rows.next() {
                Ok(Some(row)) => row,
                // Where a row ends after a broken quotation mark is not known.
                Ok(None) | Err(ImportError::BrokenLine { .. }) => break,
                Err(error) => return Err(error),
            };
            if number == 0 {
                sample.first_row_end = row.bytes.end;
            }
            let length = row.bytes.end - row.bytes.start;
            let is_too_long = row.is_too_long || length >= MOST_ROW_BYTES as u64;
            if is_too_long || (leaves_out_notes && row.is_note) {
                continue;
            }
            text.seek(SeekFrom::Start(row.bytes.start))
                .map_err(unreadable)?;
            let mut row = Read::by_ref(&mut text).take(length);
            // These bytes were read a moment ago, so a failure is about writing.
            io::copy(&mut row, &mut file).map_err(unwritable)?;
            file.write_all(b"\n").map_err(unwritable)?;
        }
        file.flush().map_err(unwritable)?;
        Ok(sample)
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
        // A comma can be chosen too, and then the dialect is still the default.
        let has_choices = self.options.delimiter.is_some()
            || dialect_from_options(self.options) != dialect_from_options(&CsvOptions::default());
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
    /// How many rows the current part has.
    part_rows: u64,
    rounded_numbers: u64,
    num_rejected_rows: u64,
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
    /// What the engine calls it.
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
            rows.skip_lines(detected.num_note_lines)?;
            let mut num_left = dialect.skip_rows;
            while num_left > 0
                && let Some(row) = rows.next()?
            {
                if !detected.leaves_out(&row, &rows)? {
                    num_left -= 1;
                }
            }
        }
        let mut table = Self {
            file,
            columns: &dialect.columns,
            statements,
            num_lines_above: rows.num_lines(),
            rows,
            part_rows: 0,
            rounded_numbers: 0,
            num_rejected_rows: 0,
            rejects: Vec::new(),
        };
        if dialect.has_header {
            table.read_header(detected)?;
        }
        Ok(table)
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
                Some(row) if detected.leaves_out(&row, &self.rows)? => {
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
        reader.stage_parts(&format!("FROM {}", table_of(&parts)), &parts)
    }

    fn count_rounded(&mut self, has_misfits: bool) -> Result<(), Failure> {
        if let Some(count) = self.statements.num_rounded(has_misfits) {
            self.rounded_numbers += self.file.reader.value::<u64>(&count)?;
        }
        Ok(())
    }

    /// Fills [`TEXTS_TABLE`] with the next rows, as many as the result has in
    /// one group. Returns `false` when no row is left.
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
        self.part_rows = 0;
        let (mut num_rows, mut num_bytes) = (0, 0);
        while num_rows < most_rows && num_bytes < MOST_PART_BYTES {
            let Some(row) = self.rows.next()? else {
                break;
            };
            if row.bytes.is_empty() && num_columns > 1 {
                continue;
            }
            num_rows += 1;
            if let Some((reason, column)) = self.shape_fault(&row) {
                self.num_rejected_rows += 1;
                if self.rejects.len() < MOST_REJECTS {
                    let reject = self.reject(row.lines, row.bytes, column, reason)?;
                    self.rejects.push(reject);
                }
                continue;
            }
            let mut texts = Vec::with_capacity(num_columns);
            for cell in self.rows.cells().take(num_columns) {
                num_bytes += cell.len();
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

/// Reports whether the engine found nothing in the sample that fits the options.
/// The reason can be in the file.
fn is_undetected(result: &Result<Detected, Failure>) -> bool {
    matches!(result, Err(Failure::Engine(error)) if !is_refused_option(error))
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

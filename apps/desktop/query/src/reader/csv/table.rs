//! Reads the rows of the table of a CSV file, and keeps those that fit.

use avandar_query::{Column, CsvDialect, ImportError};
use duckdb::{ToSql, appender_params_from_iter};

use super::{CsvFile, MOST_REJECTS, detect::Detected, rejects::Reject};
use crate::{
    engine::literal,
    reader::{
        Failure, Kept, MOST_GROUP_ROWS, MOST_PART_BYTES, Reader,
        csv_rows::{Row, Rows},
        csv_values::{Statements, TEXTS_TABLE},
        group_rows, not_kept,
        parquet::table_of,
    },
};

/// The table in the file. Its rows go through [`TEXTS_TABLE`] in parts.
pub(super) struct Table<'a> {
    pub(super) file: &'a CsvFile<'a>,
    pub(super) columns: &'a [Column],
    pub(super) statements: Statements,
    /// What is left of the file.
    pub(super) rows: Rows<'a>,
    pub(super) num_lines_above: u64,
    /// How many rows the current part has, and how much text is in them.
    pub(super) part_rows: u64,
    pub(super) part_bytes: usize,
    pub(super) rounded_numbers: u64,
    pub(super) num_rejected_rows: u64,
    pub(super) num_rows_above: u64,
    pub(super) rejects: Vec<Reject>,
}

impl<'a> Table<'a> {
    /// Checks the options with the engine, and reads the file up to the first
    /// row below the header.
    pub(super) fn open(file: &'a CsvFile<'a>, detected: &'a Detected) -> Result<Self, Failure> {
        let dialect = &detected.dialect;
        let statements = Statements::new(dialect);
        check_statements(file.reader, dialect, &statements)?;
        let mut rows = file.rows(dialect)?;
        if file.options.skip_rows.is_some() {
            rows.skip_lines(dialect.skip_rows)?;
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

    /// Lists the rows above the header, such as a title, a note, or the first
    /// rows of a table that got more columns later. Empty lines are no rows.
    fn skip_rows_above(&mut self, detected: &Detected) -> Result<(), ImportError> {
        for _ in 0..detected.num_rows_above {
            let Some(row) = self.rows.next()? else {
                break;
            };
            if !row.bytes.is_empty() {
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
    pub(super) fn preview(&mut self) -> Result<Kept, Failure> {
        let reader = self.file.reader;
        self.fill_part()?;
        let num_misfits = reader.value::<u64>(&self.statements.num_misfits)?;
        self.num_rejected_rows += num_misfits;
        self.count_rounded(num_misfits > 0)?;
        reader.keep_preview(&self.statements.values)
    }

    /// Writes every row that fits, and lists the others.
    pub(super) fn load(&mut self) -> Result<Kept, Failure> {
        let reader = self.file.reader;
        let mut parts = Vec::new();
        let mut most_rows = MOST_GROUP_ROWS;
        loop {
            let first_reject = self.rejects.len();
            if !self.fill_part()? {
                break;
            }
            let num_columns = self.columns.len() as u64;
            reader.write_part(
                &self.statements.values,
                num_columns,
                MOST_GROUP_ROWS,
                &mut parts,
            )?;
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
        if let Some(select) = self.statements.num_rounded(has_misfits) {
            self.rounded_numbers += self.file.reader.value::<u64>(&select)?;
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
    /// which column has none. Cells after the last column can be empty, as in
    /// the engine.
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

//! Writes the rows of a CSV file that the engine gets to detect its options.

use std::{
    fs::File,
    io::{self, BufWriter, Read, Seek, SeekFrom, Write},
    path::Path,
};

use avandar_query::{CsvDialect, ImportError};

use super::CsvFile;
use crate::reader::{
    MOST_PART_BYTES,
    csv_dialect::SAMPLE_ROWS,
    csv_rows::{MOST_ROW_BYTES, Row, Rows},
    unreadable, unwritable,
};

/// Which rows at the start of a file the engine gets to detect its options.
#[derive(Clone, Copy)]
pub(super) enum SampleRows {
    All,
    /// Without the rows that start with `#`.
    NoNotes,
    /// Only rows with this number of cells, from a row of the file on. Without
    /// a number it is that of the first row that is not empty.
    SameWidth {
        first: u32,
        width: Option<usize>,
    },
}

/// What writing a sample found out about the file.
#[derive(Default)]
pub(super) struct Sample {
    /// The numbers of its rows in the file, counted from zero.
    pub(super) rows: Vec<u32>,
    /// How many of them are not empty.
    pub(super) num_full_rows: usize,
    /// Whether a broken quotation mark ended it.
    pub(super) is_cut: bool,
    pub(super) has_notes: bool,
    /// Where the first row of the sample ends in the file.
    pub(super) first_row_end: u64,
}

impl CsvFile<'_> {
    /// Writes the first rows as they stand in the file, each with `\n` after
    /// it, and without the lines that the person skips. Rows that are too long
    /// for the engine are left out. It counts their quotes and delimiters too.
    /// A row of which it would read other cells is written in another way. The
    /// sample ends early after [`MOST_PART_BYTES`].
    pub(super) fn write_sample(
        &self,
        chosen: &CsvDialect,
        sample_rows: SampleRows,
        path: &Path,
    ) -> Result<Sample, ImportError> {
        let mut file = BufWriter::new(File::create_new(path).map_err(unwritable)?);
        let mut rows = self.rows(chosen)?;
        rows.skip_lines(chosen.skip_rows)?;
        let mut sample = Sample::default();
        let mut text = self.text.read()?;
        let mut width = match sample_rows {
            SampleRows::SameWidth { width, .. } => width,
            _ => None,
        };
        let mut num_bytes = 0;
        // The engine looks at half of them, so it knows that more follow.
        for number in 0..2 * SAMPLE_ROWS {
            let Some(row) = next_row(&mut rows, &mut sample)? else {
                break;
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
            if !is_in_sample(&rows, sample_rows, number, length, &mut width, &mut sample) {
                continue;
            }
            write_row(&mut file, &mut text, row.bytes.start, length, quoted)?;
            sample.rows.push(number);
            sample.num_full_rows += usize::from(length > 0);
            num_bytes += length + 1;
            if num_bytes >= MOST_PART_BYTES as u64 {
                break;
            }
        }
        file.flush().map_err(unwritable)?;
        Ok(sample)
    }
}

/// Reports whether the current row of `rows` is one that the sample is about.
/// `width` is the number of cells that those rows have, once it is known.
fn is_in_sample(
    rows: &Rows<'_>,
    sample_rows: SampleRows,
    number: u32,
    length: u64,
    width: &mut Option<usize>,
    sample: &mut Sample,
) -> bool {
    let num_cells = rows.num_cells();
    match sample_rows {
        SampleRows::All => true,
        SampleRows::NoNotes => {
            let first_cell = rows.cells().next();
            let is_note = first_cell.is_some_and(|cell| cell.starts_with(b"#"));
            sample.has_notes |= is_note;
            !is_note
        }
        SampleRows::SameWidth { first, .. } => {
            length > 0 && number >= first && *width.get_or_insert(num_cells) == num_cells
        }
    }
}

/// Returns the next row of the file, or `None` at its end and after a broken
/// quotation mark, because where a row ends behind one is not known.
fn next_row(rows: &mut Rows<'_>, sample: &mut Sample) -> Result<Option<Row>, ImportError> {
    match rows.next() {
        Err(ImportError::BrokenLine { .. }) => {
            sample.is_cut = true;
            Ok(None)
        }
        row => row,
    }
}

/// Writes one row and `\n` after it. The row is `quoted`, or else `length`
/// bytes of the text from `start` on.
fn write_row(
    file: &mut BufWriter<File>,
    text: &mut File,
    start: u64,
    length: u64,
    quoted: Option<Vec<u8>>,
) -> Result<(), ImportError> {
    if let Some(quoted) = quoted {
        file.write_all(&quoted).map_err(unwritable)?;
    } else {
        text.seek(SeekFrom::Start(start)).map_err(unreadable)?;
        let mut row = Read::by_ref(text).take(length);
        // These bytes were read a moment ago, so a failure is about writing.
        io::copy(&mut row, file).map_err(unwritable)?;
    }
    file.write_all(b"\n").map_err(unwritable)
}

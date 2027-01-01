//! Divides the text of a CSV file into rows and cells.
//!
//! The engine's own reader changes or loses some cells and says nothing, for
//! example where it cuts a large file. So the engine only detects the options
//! and the types, and turns texts into values. Which text belongs to which cell
//! is decided here.

mod marks;
mod take;
#[cfg(test)]
mod tests;

use std::{fs::File, io::Read, iter, ops::Range};

use avandar_query::ImportError;

pub(super) use self::marks::Marks;
use super::unreadable;

/// How much of the file is in memory at once. Tests have small pieces, so every
/// mark also lies across two of them.
const PIECE_BYTES: u64 = if cfg!(test) { 7 } else { 64 * 1024 };

/// How much text a row can have, as in the engine, and how many cells.
pub(super) const MOST_ROW_BYTES: usize = 2_000_000;

const BYTE_ORDER_MARK: &[u8] = "\u{feff}".as_bytes();

/// What the text before a byte means for that byte.
#[derive(Clone, Copy, PartialEq)]
enum Place {
    CellStart,
    /// After one space at the start of a cell, where a quote still opens it.
    /// The space is not text yet.
    OneSpace,
    /// In a cell without quotes around it.
    Plain,
    /// After the first bytes of a delimiter that has more. They are not text
    /// yet.
    Delimiter {
        num_bytes: usize,
        is_after_quote: bool,
        /// Whether the cell has nothing before these bytes.
        starts_cell: bool,
    },
    Quoted,
    /// After an escape inside quotes that is not the quote.
    QuotedEscape,
    /// After a quote that closes its cell, unless another one follows.
    Closed,
    /// After such a quote and spaces, where no other quote can follow.
    ClosedSpaces,
    Comment,
}

/// The first and the last line of a row in the file, counted from one.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct RowLines {
    pub(super) first: u64,
    pub(super) last: u64,
}

/// One row of the file. Its cells are in [`Rows`].
#[derive(Debug, PartialEq)]
pub(super) struct Row {
    pub(super) lines: RowLines,
    /// Where the row stands in the file, without its line end. An empty line
    /// has no bytes.
    pub(super) bytes: Range<u64>,
    /// Whether the row has more text than a row can have. Its cells are not
    /// complete then.
    pub(super) is_too_long: bool,
}

/// Asks whether the import goes on, before each piece of the file.
type GoOn<'a> = Box<dyn Fn() -> Result<(), ImportError> + 'a>;

/// Reads the rows of a file from the first to the last.
pub(super) struct Rows<'a> {
    marks: Marks,
    file: File,
    go_on: GoOn<'a>,
    piece: Vec<u8>,
    /// How much of the piece was read.
    read: usize,
    place: Place,
    /// Where the next byte stands in the file, and on which line.
    offset: u64,
    line: u64,
    /// Where the row starts.
    row_offset: u64,
    row_line: u64,
    /// The line on which the last quoted cell starts.
    cell_line: u64,
    /// Whether the last byte was a `\r` that ended a line. A `\n` after it
    /// belongs to the same line end.
    is_after_return: bool,
    /// Whether the row has nothing but spaces so far.
    is_blank: bool,
    is_too_long: bool,
    /// How many escapes in the quoted cells of the row are text.
    num_kept_escapes: usize,
    /// The text of all cells of the row, and where each one ends.
    text: Vec<u8>,
    ends: Vec<usize>,
}

impl<'a> Rows<'a> {
    pub(super) fn new(
        file: File,
        marks: Marks,
        go_on: impl Fn() -> Result<(), ImportError> + 'a,
    ) -> Self {
        Self {
            marks,
            file,
            go_on: Box::new(go_on),
            piece: Vec::new(),
            read: 0,
            place: Place::CellStart,
            offset: 0,
            line: 1,
            row_offset: 0,
            row_line: 1,
            cell_line: 1,
            is_after_return: false,
            is_blank: true,
            is_too_long: false,
            num_kept_escapes: 0,
            text: Vec::new(),
            ends: Vec::new(),
        }
    }

    /// Returns the next row, or `None` at the end of the file. An empty line is
    /// a row with one empty cell. A line with only a comment is none.
    ///
    /// # Errors
    ///
    /// Returns [`ImportError::BrokenLine`] for a cell with a broken quotation
    /// mark.
    pub(super) fn next(&mut self) -> Result<Option<Row>, ImportError> {
        self.start_row();
        while let Some(byte) = self.peek()? {
            if self.is_after_return {
                self.is_after_return = false;
                if byte == b'\n' {
                    self.step();
                    if self.place == Place::Quoted {
                        self.push(byte);
                    } else {
                        self.row_offset = self.offset;
                    }
                    continue;
                }
            }
            if self.take_ordinary() {
                continue;
            }
            let end = self.offset;
            self.step();
            if !matches!(byte, b'\n' | b'\r') {
                self.take(byte)?;
                self.is_blank &= byte == b' ';
            } else if let Some(row) = self.take_line_end(byte, end)? {
                return Ok(Some(row));
            }
        }
        if matches!(self.place, Place::Quoted | Place::QuotedEscape) {
            return Err(self.broken_line());
        }
        if self.offset == self.row_offset {
            return Ok(None);
        }
        self.end_row(self.offset)
    }

    /// Leaves out the next lines, whatever they hold.
    pub(super) fn skip_lines(&mut self, num_lines: u32) -> Result<(), ImportError> {
        let mut num_left = num_lines;
        while num_left > 0
            && let Some(byte) = self.peek()?
        {
            self.step();
            let is_second_half = self.is_after_return && byte == b'\n';
            self.is_after_return = byte == b'\r';
            if matches!(byte, b'\n' | b'\r') && !is_second_half {
                self.line += 1;
                num_left -= 1;
            }
        }
        Ok(())
    }

    /// The cells of the row that was read last.
    pub(super) fn cells(&self) -> impl Iterator<Item = &[u8]> {
        let starts = iter::once(0).chain(self.ends.iter().copied());
        starts
            .zip(&self.ends)
            .map(|(start, end)| &self.text[start..*end])
    }

    pub(super) const fn num_cells(&self) -> usize {
        self.ends.len()
    }

    /// Writes the row that was read last in another way, if the engine would
    /// read other cells than these. It leaves out an escape before any
    /// character.
    pub(super) fn quoted_again(&self) -> Option<Vec<u8>> {
        if self.num_kept_escapes == 0 {
            return None;
        }
        let Marks { quote, escape, .. } = self.marks;
        let mut row = Vec::new();
        for (index, cell) in self.cells().enumerate() {
            if index > 0 {
                row.extend_from_slice(&self.marks.delimiter);
            }
            row.push(quote);
            for &byte in cell {
                if byte == quote || byte == escape {
                    row.push(escape);
                }
                row.push(byte);
            }
            row.push(quote);
        }
        Some(row)
    }

    /// How many lines of the file ended before the next row.
    pub(super) const fn num_lines(&self) -> u64 {
        self.line - 1
    }

    /// Returns the next byte, or `None` at the end of the file.
    fn peek(&mut self) -> Result<Option<u8>, ImportError> {
        if self.read == self.piece.len() {
            (self.go_on)()?;
            self.piece.clear();
            self.read = 0;
            Read::by_ref(&mut self.file)
                .take(PIECE_BYTES)
                .read_to_end(&mut self.piece)
                .map_err(unreadable)?;
            if self.offset == 0 && self.piece.starts_with(BYTE_ORDER_MARK) {
                self.read = BYTE_ORDER_MARK.len();
                self.offset = BYTE_ORDER_MARK.len() as u64;
                self.row_offset = self.offset;
            }
        }
        Ok(self.piece.get(self.read).copied())
    }

    const fn step(&mut self) {
        self.read += 1;
        self.offset += 1;
    }

    fn start_row(&mut self) {
        self.place = Place::CellStart;
        self.row_offset = self.offset;
        self.row_line = self.line;
        self.is_blank = true;
        self.is_too_long = false;
        self.num_kept_escapes = 0;
        self.text.clear();
        self.ends.clear();
    }

    fn end_cell(&mut self) {
        if self.ends.len() < MOST_ROW_BYTES {
            self.ends.push(self.text.len());
        } else {
            self.is_too_long = true;
        }
    }

    const fn broken_line(&self) -> ImportError {
        ImportError::BrokenLine {
            line: self.cell_line,
        }
    }
}

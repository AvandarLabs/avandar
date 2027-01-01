//! Divides the text of a CSV file into rows and cells.
//!
//! The engine's own reader changes or loses some cells and says nothing, for
//! example where it cuts a large file. So the engine only detects the options
//! and the types, and turns texts into values. Which text belongs to which cell
//! is decided here.

use std::{fs::File, io::Read, iter, ops::Range};

use avandar_query::{CsvDialect, ImportError};

use super::{csv_dialect::QUOTE, unreadable};

/// How much of the file is in memory at once. Tests have small pieces, so every
/// mark also lies across two of them.
const PIECE_BYTES: u64 = if cfg!(test) { 7 } else { 64 * 1024 };

/// How much text a row can have, as in the engine, and how many cells.
pub(super) const MOST_ROW_BYTES: usize = 2_000_000;

const BYTE_ORDER_MARK: &[u8] = "\u{feff}".as_bytes();

/// What a note starts with, in a file where nobody chose a comment mark.
pub(super) const NOTE: u8 = b'#';

/// The characters that divide a text into rows and cells.
pub(super) struct Marks {
    delimiter: Vec<u8>,
    quote: u8,
    escape: u8,
    comment: Option<u8>,
}

impl Marks {
    /// Without a quote in `dialect` it is `"`, and without an escape a quote is
    /// doubled inside its cell. Returns `None` when a character would have two
    /// meanings.
    pub(super) fn new(dialect: &CsvDialect) -> Option<Self> {
        let first_byte = |mark: &Option<String>| mark.as_ref()?.bytes().next();
        let mut delimiter = dialect.delimiter.replace("\\t", "\t").into_bytes();
        if delimiter.is_empty() {
            // What the engine takes for no delimiter.
            delimiter.push(0);
        }
        let quote = first_byte(&dialect.quote).unwrap_or(QUOTE.as_bytes()[0]);
        let marks = Self {
            delimiter,
            quote,
            escape: first_byte(&dialect.escape).unwrap_or(quote),
            comment: first_byte(&dialect.comment),
        };
        marks.are_different().then_some(marks)
    }

    /// Only the quote and the escape can be the same.
    fn are_different(&self) -> bool {
        let quotes = [self.quote, self.escape];
        let is_line_end = |mark: &u8| matches!(mark, b'\n' | b'\r');
        !self.delimiter.iter().any(is_line_end)
            && !self
                .comment
                .iter()
                .chain(&quotes)
                .any(|mark| is_line_end(mark) || self.delimiter.contains(mark))
            && !self.comment.is_some_and(|mark| quotes.contains(&mark))
    }

    /// How many bytes of a delimiter the text ends with after `byte`, when it
    /// ended with `before` of them until then.
    fn delimiter_bytes(&self, before: usize, byte: u8) -> usize {
        let delimiter = &self.delimiter;
        (0..=before)
            .rev()
            .find(|&kept| {
                delimiter[kept] == byte && delimiter[..kept] == delimiter[before - kept..before]
            })
            .map_or(0, |kept| kept + 1)
    }
}

/// What the text before a byte means for that byte.
#[derive(Clone, Copy, PartialEq)]
enum Place {
    CellStart,
    /// After one space at the start of a cell, where a quote still opens it. The
    /// space is not text yet.
    OneSpace,
    /// In a cell without quotes around it.
    Plain,
    /// After the first bytes of a delimiter that has more. They are not text yet.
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
    /// Where the row stands in the file, without its line end. An empty line has
    /// no bytes.
    pub(super) bytes: Range<u64>,
    /// Whether the row has more text than a row can have. Its cells are not
    /// complete then.
    pub(super) is_too_long: bool,
    /// Whether the row starts with [`NOTE`].
    pub(super) is_note: bool,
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
    /// The first byte of the row, unless that is a line end.
    first_byte: Option<u8>,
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
            first_byte: None,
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
                self.first_byte.get_or_insert(byte);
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

    /// Leaves out the next lines that start with [`NOTE`], whatever they hold,
    /// and the empty ones between and after them. Returns how many these are, and
    /// how many of them are above the last note.
    pub(super) fn skip_notes(&mut self) -> Result<(u32, u32), ImportError> {
        let (mut num_lines, mut num_above_last) = (0, 0);
        loop {
            if self.is_after_return && self.peek()? == Some(b'\n') {
                self.step();
            }
            self.is_after_return = false;
            match self.peek()? {
                Some(NOTE) => num_above_last = num_lines,
                Some(b'\n' | b'\r') => {}
                _ => return Ok((num_lines, num_above_last)),
            }
            self.skip_lines(1)?;
            num_lines += 1;
        }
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

    /// Writes the row that was read last in another way, if the engine would read
    /// other cells than these. It leaves out an escape before any character.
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
        self.first_byte = None;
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

    /// Keeps a byte of the current cell, unless the row has too much text.
    fn push(&mut self, byte: u8) {
        if self.text.len() < MOST_ROW_BYTES {
            self.text.push(byte);
        } else {
            self.is_too_long = true;
        }
    }

    /// Keeps the escape before the current byte, which it does not change.
    fn keep_escape(&mut self) {
        if self.place == Place::QuotedEscape {
            self.num_kept_escapes += 1;
            self.push(self.marks.escape);
        }
    }

    /// Keeps the bytes of the current cell up to the next one that can mean
    /// something. Returns `false` when there are none.
    fn take_ordinary(&mut self) -> bool {
        let marks = &self.marks;
        let is_quoted = match self.place {
            Place::Quoted => true,
            Place::Plain => false,
            _ => return false,
        };
        let rest = &self.piece[self.read..];
        let has_meaning = |byte: &u8| {
            matches!(byte, b'\n' | b'\r')
                || if is_quoted {
                    *byte == marks.quote || *byte == marks.escape
                } else {
                    *byte == marks.delimiter[0] || marks.comment == Some(*byte)
                }
        };
        let num_bytes = rest.iter().position(has_meaning).unwrap_or(rest.len());
        self.is_blank = self.is_blank && rest[..num_bytes].iter().all(|byte| *byte == b' ');
        let num_kept = num_bytes.min(MOST_ROW_BYTES - self.text.len());
        self.is_too_long |= num_kept < num_bytes;
        self.text.extend_from_slice(&rest[..num_kept]);
        self.read += num_bytes;
        self.offset += num_bytes as u64;
        num_bytes > 0
    }

    /// Goes on with the line end that starts at `end`, and returns the row that
    /// it ends.
    fn take_line_end(&mut self, byte: u8, end: u64) -> Result<Option<Row>, ImportError> {
        self.is_after_return = byte == b'\r';
        let row = if matches!(self.place, Place::Quoted | Place::QuotedEscape) {
            self.keep_escape();
            self.push(byte);
            self.place = Place::Quoted;
            None
        } else {
            let row = self.end_row(end)?;
            if row.is_none() {
                self.start_row();
                self.row_line += 1;
            }
            row
        };
        self.line += 1;
        Ok(row)
    }

    /// Ends the row before the byte at `end`. Returns `None` for a line with
    /// only a comment.
    fn end_row(&mut self, end: u64) -> Result<Option<Row>, ImportError> {
        self.leave_delimiter()?;
        self.keep_space();
        if self.place != Place::Comment {
            self.end_cell();
        } else if self.ends.is_empty() {
            return Ok(None);
        }
        Ok(Some(Row {
            lines: RowLines {
                first: self.row_line,
                last: self.line,
            },
            bytes: self.row_offset..end,
            is_too_long: self.is_too_long,
            is_note: self.first_byte == Some(NOTE),
        }))
    }

    /// Goes on with anything but a line end.
    fn take(&mut self, byte: u8) -> Result<(), ImportError> {
        match self.place {
            Place::Quoted if byte == self.marks.quote => self.place = Place::Closed,
            Place::Quoted if byte == self.marks.escape => self.place = Place::QuotedEscape,
            Place::Quoted | Place::QuotedEscape => {
                if byte != self.marks.quote && byte != self.marks.escape {
                    self.keep_escape();
                }
                self.push(byte);
                self.place = Place::Quoted;
            }
            Place::Comment => {}
            _ => return self.take_outside_quotes(byte),
        }
        Ok(())
    }

    fn take_outside_quotes(&mut self, byte: u8) -> Result<(), ImportError> {
        let (before, is_after_quote, starts_cell) = match self.place {
            Place::Delimiter {
                num_bytes,
                is_after_quote,
                starts_cell,
            } => (num_bytes, is_after_quote, starts_cell),
            Place::Closed | Place::ClosedSpaces => (0, true, false),
            place => (0, false, place == Place::CellStart),
        };
        let num_bytes = self.marks.delimiter_bytes(before, byte);
        if num_bytes == 0 {
            self.leave_delimiter()?;
            self.place = self.place_after(byte)?;
            return Ok(());
        }
        self.keep_space();
        let num_given_back = before + 1 - num_bytes;
        self.give_back(num_given_back, is_after_quote)?;
        self.place = if num_bytes < self.marks.delimiter.len() {
            Place::Delimiter {
                num_bytes,
                is_after_quote,
                starts_cell: starts_cell && num_given_back == 0,
            }
        } else {
            self.end_cell();
            Place::CellStart
        };
        Ok(())
    }

    /// Goes on with a byte that is no part of a delimiter. Returns the place
    /// after it.
    fn place_after(&mut self, byte: u8) -> Result<Place, ImportError> {
        let is_quote = byte == self.marks.quote;
        Ok(match self.place {
            _ if self.marks.comment == Some(byte) => {
                if self.is_blank {
                    // Spaces can be delimiters, and then there are cells.
                    self.ends.clear();
                } else {
                    self.keep_space();
                    self.end_cell();
                }
                Place::Comment
            }
            Place::CellStart | Place::OneSpace if is_quote => {
                self.cell_line = self.line;
                Place::Quoted
            }
            Place::CellStart if byte == b' ' => Place::OneSpace,
            Place::Closed if is_quote && self.marks.escape == byte => {
                self.push(byte);
                Place::Quoted
            }
            Place::Closed | Place::ClosedSpaces if byte == b' ' => Place::ClosedSpaces,
            Place::Closed | Place::ClosedSpaces => return Err(self.broken_line()),
            _ => {
                self.keep_space();
                self.push(byte);
                Place::Plain
            }
        })
    }

    /// Keeps the space at the start of a cell once no quote can open it.
    fn keep_space(&mut self) {
        if self.place == Place::OneSpace {
            self.push(b' ');
            self.place = Place::Plain;
        }
    }

    /// Goes back to the cell when a delimiter does not go on.
    fn leave_delimiter(&mut self) -> Result<(), ImportError> {
        if let Place::Delimiter {
            num_bytes,
            is_after_quote,
            starts_cell,
        } = self.place
        {
            self.place = if starts_cell && self.marks.delimiter[..num_bytes] == *b" " {
                Place::OneSpace
            } else {
                self.give_back(num_bytes, is_after_quote)?;
                if is_after_quote {
                    Place::ClosedSpaces
                } else {
                    Place::Plain
                }
            };
        }
        Ok(())
    }

    /// Keeps the first bytes of a delimiter that did not go on as text of the
    /// cell. After a closing quote they can only be spaces, which are dropped.
    fn give_back(&mut self, num_bytes: usize, is_after_quote: bool) -> Result<(), ImportError> {
        for index in 0..num_bytes {
            let byte = self.marks.delimiter[index];
            if !is_after_quote {
                self.push(byte);
            } else if byte != b' ' {
                return Err(self.broken_line());
            }
        }
        Ok(())
    }

    const fn broken_line(&self) -> ImportError {
        ImportError::BrokenLine {
            line: self.cell_line,
        }
    }
}

#[cfg(test)]
mod tests {
    use std::{fs, path::Path};

    use duckdb::Connection;

    use super::*;

    /// The cells of each row.
    type Table = Vec<Vec<String>>;

    const HEADER: &str = "h,k\n";

    fn dialect(delimiter: &str, quote: &str, escape: &str) -> CsvDialect {
        CsvDialect {
            delimiter: delimiter.into(),
            quote: Some(quote.into()),
            escape: Some(escape.into()),
            ..CsvDialect::default()
        }
    }

    /// Stores a text at `path` and reads it.
    fn read(
        path: &Path,
        text: &str,
        dialect: &CsvDialect,
    ) -> Result<(Table, Vec<Row>), ImportError> {
        fs::write(path, text).unwrap();
        let marks = Marks::new(dialect).unwrap();
        let mut rows = Rows::new(File::open(path).unwrap(), marks, || Ok(()));
        let (mut table, mut places) = (Vec::new(), Vec::new());
        while let Some(row) = rows.next()? {
            let cells = rows.cells();
            table.push(
                cells
                    .map(|cell| String::from_utf8(cell.to_vec()).unwrap())
                    .collect(),
            );
            places.push(row);
        }
        Ok((table, places))
    }

    /// Reads a text in a folder of its own.
    fn read_text(text: &str, dialect: &CsvDialect) -> Result<(Table, Vec<Row>), ImportError> {
        let folder = tempfile::tempdir().unwrap();
        read(&folder.path().join("text.csv"), text, dialect)
    }

    #[test]
    fn a_broken_quotation_mark_names_its_line() {
        for (text, escape, line) in [
            ("h,k\n1,\"a\"b", QUOTE, 2),
            ("h,k\n1,\"a \"b\" c\"", QUOTE, 2),
            ("h,k\n1,\"a\\\"b\"", QUOTE, 2),
            ("h,k\n1,\"a\"\"b\"", "\\", 2),
            ("h,k\n1,\"a\n2,b", QUOTE, 2),
            ("h,k\n1,\"a\"\"\n2,b", QUOTE, 2),
            ("h,k\n1,b\n1,\"a\n2,b\n", QUOTE, 3),
            ("h,k\n\"", QUOTE, 2),
            // A second quoted part, which the engine takes into the cell.
            ("h,k\n1,\"a\" \"b\"\n", QUOTE, 2),
            ("h,k\n1,\"a\"  \"b\"\n", QUOTE, 2),
            ("h,k\n1,\"a\" \"\"\n", QUOTE, 2),
            ("h,k\n1,\"a\" \"\n2,b\"\n", QUOTE, 2),
            // Above the table and in its header.
            ("\"a\"b\nh,k\n1,a\n", QUOTE, 1),
            ("\"a\nh,k\n1,\"b, c\"\n", QUOTE, 1),
            ("a\n\"h\"x,k\n1,a\n", QUOTE, 2),
        ] {
            let result = read_text(text, &dialect(",", QUOTE, escape));

            assert_eq!(
                result.err(),
                Some(ImportError::BrokenLine { line }),
                "{text}"
            );
        }
    }

    /// The first bytes of a delimiter can be text of the cell before it. After a
    /// closing quote there is no such text.
    #[test]
    fn the_first_bytes_of_a_delimiter_are_never_dropped() {
        let broken = Err(ImportError::BrokenLine { line: 1 });
        for (delimiter, text, expected) in [
            ("||", "a|||b", Ok(["a", "|b"])),
            ("|-|", "a|-|-|b", Ok(["a", "-|b"])),
            ("|-|", "a||-|b", Ok(["a|", "b"])),
            ("|-|", "\"a\"|-|b", Ok(["a", "b"])),
            ("|-|", "\"a\"||-|b", broken),
            ("|-|", "\"a\"|-b", broken),
            ("|-|", "\"a\"|-", broken),
            (" | ", "\"a\"  | b", Ok(["a", "b"])),
            (" | ", "\"a\" |b | c", broken),
            (" | ", "a |  \"b\" ", Ok(["a", "b"])),
            (" | ", "a |   \"b\"", Ok(["a", "  \"b\""])),
        ] {
            let result = read_text(text, &dialect(delimiter, QUOTE, QUOTE));

            let cells = result.map(|(table, _)| table.concat());
            let expected = expected.map(|cells| cells.map(str::to_owned).to_vec());
            assert_eq!(cells, expected, "{delimiter:?}, {text}");
        }
    }

    /// The spaces can be delimiters too, and then there are cells between them.
    #[test]
    fn a_line_with_only_spaces_before_a_comment_is_no_row() {
        for (delimiter, text, expected) in [
            (",", "# note", None),
            (",", "   # note", None),
            (",", ",# note", Some(["", ""].as_slice())),
            (" ", " # note", None),
            (" ", "     # note", None),
            ("  ", "   # note", None),
            (" | ", "  # note", None),
            (" ", "\"\" # note", Some(&["", ""])),
            (" ", " a # note", Some(&["", "a", ""])),
            (" ", "  a# note", Some(&["", "", "a"])),
        ] {
            for end in ["", "\n", "\r\n1\n"] {
                let dialect = CsvDialect {
                    comment: Some("#".into()),
                    ..dialect(delimiter, QUOTE, QUOTE)
                };

                let (table, places) = read_text(&format!("{text}{end}"), &dialect).unwrap();

                let next = end.ends_with("1\n").then_some(["1"].as_slice());
                let expected: Vec<_> = expected.into_iter().chain(next).collect();
                assert_eq!(table, expected, "{delimiter:?}, {text:?}, {end:?}");
                if next.is_some() {
                    let lines = RowLines { first: 2, last: 2 };
                    assert_eq!(places.last().unwrap().lines, lines);
                }
            }
        }
    }

    #[test]
    fn two_marks_are_never_the_same() {
        for (delimiter, quote, escape, comment, is_clear) in [
            (",", "'", "'", "#", true),
            (",", ",", "\"", "#", false),
            (",", "\"", ",", "#", false),
            ("||", "\"", "|", "#", false),
            (",", "\"", "\"", ",", false),
            (",", "\"", "\\", "\"", false),
            (",", "\"", "\\", "\\", false),
            (",", "\n", "\"", "#", false),
            (",", "\"", "\"", "\r", false),
            ("\n", "\"", "\"", "#", false),
        ] {
            let dialect = CsvDialect {
                comment: Some(comment.into()),
                ..dialect(delimiter, quote, escape)
            };

            let marks = Marks::new(&dialect);

            let what = format!("{delimiter:?}, {quote:?}, {escape:?}, {comment:?}");
            assert_eq!(marks.is_some(), is_clear, "{what}");
        }
    }

    #[test]
    fn a_row_with_too_much_text_is_read_to_its_end() {
        let long = "x".repeat(MOST_ROW_BYTES);
        let almost = &long[1..];
        for (delimiter, row, is_too_long) in [
            ("||", long.clone(), false),
            ("||", format!("{long}x"), true),
            // A delimiter is no text, but its first byte alone is.
            ("||", format!("{long}||"), false),
            ("||", format!("{long}||||"), false),
            ("||", format!("{long}|"), true),
            ("||", format!("{long}||a|b||c"), true),
            ("||", format!("\"{long}\n\"\"\"||\"a\""), true),
            // A space is text, unless a quote opens the cell after it.
            (",", format!("{long}, \"\""), false),
            ("||", format!("{long}|| \"\"||"), false),
            (" | ", format!("{long} |  \"\""), false),
            (",", format!("{long}, "), true),
            (" | ", format!("{long} |  "), true),
            // Which quote opens a cell does not depend on what is kept.
            (" | ", format!("{long}x |  \"p\nq | r\""), true),
            ("||", format!("{almost}|| x|\"y"), true),
            ("||", format!("{almost}|| a \"b"), true),
            (" | ", format!("{almost} |  a \"b"), true),
        ] {
            let text = format!("{row}\n1{delimiter}b\n");

            let result = read_text(&text, &dialect(delimiter, QUOTE, QUOTE));

            let end = &row[row.len() - 9..];
            let (table, places) = result.expect(end);
            assert_eq!(table.len(), 2, "{delimiter:?}, {end:?}");
            assert_eq!(table[1], ["1", "b"]);
            assert_eq!(places[0].is_too_long, is_too_long, "{delimiter:?}, {end:?}");
            assert_eq!(places[0].bytes, 0..row.len() as u64);
            assert!(!places[1].is_too_long);
        }
    }

    /// Numbers that are the same in every run.
    struct Random(u64);

    impl Random {
        fn below(&mut self, limit: usize) -> usize {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 7;
            self.0 ^= self.0 << 17;
            usize::try_from(self.0 % limit as u64).unwrap()
        }

        fn one<T: Copy>(&mut self, items: &[T]) -> T {
            items[self.below(items.len())]
        }

        /// Is true once in `times`.
        fn once_in(&mut self, times: usize) -> bool {
            self.below(times) == 0
        }

        fn cell(&mut self) -> String {
            const PARTS: [&str; 17] = [
                "a", "1", "é", "🦠", " ", ",", ";", "\t", "|", "-", "\"", "'", "\\", "#", "\n",
                "\r", "\r\n",
            ];
            (0..self.below(6)).map(|_| self.one(&PARTS)).collect()
        }
    }

    /// Writes a cell in one of the ways that keep its text.
    fn write_cell(random: &mut Random, text: &mut String, cell: &str, dialect: &CsvDialect) {
        let quote = dialect.quote.as_deref().unwrap();
        let escape = dialect.escape.as_deref().unwrap();
        let has_mark =
            |character| "\n\r#\"'\\ ".contains(character) || dialect.delimiter.contains(character);
        if !cell.contains(has_mark) && !random.once_in(3) {
            *text += cell;
            return;
        }
        let can_have_spaces = dialect.delimiter != " ";
        if can_have_spaces && random.once_in(4) {
            *text += " ";
        }
        *text += quote;
        let is_mark = |character| quote.contains(character) || escape.contains(character);
        let mut characters = cell.chars().peekable();
        while let Some(character) = characters.next() {
            // Before any other character, an escape can stand alone.
            let is_clear =
                !quote.contains(character) && characters.peek().is_some_and(|&next| !is_mark(next));
            if is_mark(character) && !(is_clear && random.once_in(2)) {
                *text += escape;
            }
            text.push(character);
        }
        *text += quote;
        if can_have_spaces && random.once_in(4) {
            *text += random.one(&[" ", "   "]);
        }
    }

    /// Writes random tables in every way that keeps their cells, and reads them.
    #[test]
    fn what_was_written_is_read() {
        const LINE_ENDS: [&str; 3] = ["\n", "\r\n", "\r"];
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("table.csv");
        let mut random = Random(0x9e37_79b9_7f4a_7c15);
        for _ in 0..20_000 {
            let quote = random.one(&["\"", "'"]);
            let dialect = CsvDialect {
                comment: random.one(&[None, Some("#")]).map(str::to_owned),
                ..dialect(
                    random.one(&[",", ";", "\t", "||", " ", "|-|", " | "]),
                    quote,
                    random.one(&[quote, "\\"]),
                )
            };
            let has_comments = dialect.comment.is_some();
            let line_end = random.one(&LINE_ENDS);
            let is_mixed = random.once_in(3);
            let num_columns = 2 + random.below(3);
            let mut text = String::from(random.one(&["", "\u{feff}"]));
            let (mut table, mut places) = (Table::new(), Vec::new());
            let mut line = 1;
            let mut last_end = "";
            for _ in 0..=random.below(6) {
                if has_comments && random.once_in(4) {
                    text += random.one(&["# a \"b", "#", "#'',x"]);
                    text += line_end;
                    line += 1;
                }
                let (start, first) = (text.len(), line);
                let cells: Vec<_> = (0..num_columns).map(|_| random.cell()).collect();
                for (column, cell) in cells.iter().enumerate() {
                    if column > 0 {
                        text += &dialect.delimiter;
                    }
                    write_cell(&mut random, &mut text, cell, &dialect);
                    let breaks = cell.replace("\r\n", "\n");
                    line += breaks.matches(['\n', '\r']).count() as u64;
                }
                // After nothing but spaces it would hide the whole line.
                let is_blank = text[start..].bytes().all(|byte| byte == b' ');
                if has_comments && random.once_in(5) && !is_blank {
                    text += "# \" note";
                }
                table.push(cells);
                places.push(Row {
                    lines: RowLines { first, last: line },
                    bytes: start as u64..text.len() as u64,
                    is_too_long: false,
                    is_note: false,
                });
                last_end = if is_mixed {
                    random.one(&LINE_ENDS)
                } else {
                    line_end
                };
                text += last_end;
                line += 1;
            }
            if random.once_in(3) {
                text.truncate(text.len() - last_end.len());
            }

            let result = read(&path, &text, &dialect);

            assert_eq!(result, Ok((table, places)), "{text:?}");
        }
    }

    /// What the engine makes of a text with two columns, and how many rows it
    /// rejects.
    fn read_with_engine(connection: &Connection, path: &Path) -> (Table, usize) {
        connection
            .execute_batch(&format!(
                "DROP TABLE IF EXISTS reject_errors; DROP TABLE IF EXISTS reject_scans; \
                 CREATE OR REPLACE TABLE kept AS FROM read_csv('{}', auto_detect = false, \
                 header = true, parallel = false, columns = {{'h': 'VARCHAR', 'k': 'VARCHAR'}}, \
                 store_rejects = true)",
                path.display()
            ))
            .unwrap();
        let select = "SELECT coalesce(h, ''), coalesce(k, '') FROM kept";
        let mut statement = connection.prepare(select).unwrap();
        let rows = statement.query_map([], |row| Ok(vec![row.get(0)?, row.get(1)?]));
        let select = "SELECT count(DISTINCT line)::UBIGINT FROM reject_errors";
        let num_rejected: u64 = connection.query_row(select, [], |row| row.get(0)).unwrap();
        (
            rows.unwrap().map(Result::unwrap).collect(),
            usize::try_from(num_rejected).unwrap(),
        )
    }

    /// Writes a cell that a program would hardly write.
    fn write_odd_cell(random: &mut Random, text: &mut String, line_end: &str) {
        const QUOTED: [&str; 6] = [
            "\"a\"",
            "\"a,b\"",
            "\"a\"\"b\"",
            "\"\"",
            "\" a \"",
            "\"a\nb\"",
        ];
        const ODD: [&str; 6] = [" \"a\"", "\"a\" ", "  \"a\"", " a ", "a\"b\"", ""];
        match random.below(5) {
            0 => *text += "ab",
            1 => *text += &random.one(&QUOTED).replace('\n', line_end),
            2 => {
                for _ in 0..random.below(4) {
                    *text += random.one(&["a", " ", "\"", "x"]);
                }
            }
            3 => *text += random.one(&ODD),
            _ => {}
        }
    }

    /// The engine loses nothing in a file as small as these, when all its lines
    /// end in the same way.
    #[test]
    fn the_engine_reads_the_same_cells() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("text.csv");
        let connection = Connection::open_in_memory().unwrap();
        connection.execute_batch("SET threads = 1").unwrap();
        let dialect = dialect(",", QUOTE, QUOTE);
        let mut random = Random(0x1234_5678_9abc_def1);
        let mut num_compared = 0;
        for _ in 0..6_000 {
            let line_end = random.one(&["\n", "\r\n"]);
            let mut text = HEADER.replace('\n', line_end);
            for _ in 0..=random.below(4) {
                for column in 0..random.one(&[2, 2, 2, 2, 2, 1, 3]) {
                    if column > 0 {
                        text += ",";
                    }
                    write_odd_cell(&mut random, &mut text, line_end);
                }
                text += line_end;
            }
            if random.once_in(4) {
                text.truncate(text.len() - line_end.len());
            }
            // The engine accepts some of the texts that are refused here.
            let Ok((table, places)) = read(&path, &text, &dialect) else {
                continue;
            };
            let rows = table.into_iter().zip(places).skip(1);
            let (mut kept, rejected): (Table, Table) = rows
                .filter(|(_, place)| !place.bytes.is_empty())
                .map(|(cells, _)| cells)
                .partition(|cells| cells.len() > 1 && cells[2..].iter().all(String::is_empty));
            for cells in &mut kept {
                cells.truncate(2);
            }

            let by_engine = read_with_engine(&connection, &path);

            assert_eq!((kept, rejected.len()), by_engine, "{text:?}");
            num_compared += 1;
        }
        assert!(num_compared >= 5_000, "{num_compared} texts");
    }
}

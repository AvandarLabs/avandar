//! Walks through the text of a CSV file and follows its quotation marks by the
//! engine's own rules.
//!
//! When the engine reads a file in one part, it says nothing about a quote that
//! is still open at the end, and every row after that quote is missing. The walk
//! refuses such a file. It also refuses these, where the engine can change cells
//! or lose rows without a word:
//!
//! - A second quoted part in a cell, as in `"a" "b"`.
//! - Text after a closing quote, as in `"a"b`, also in a relaxed attempt, where
//!   the engine allows it.
//! - A line above the table that does not end like the first one. After a failed
//!   detection this goes for every line before a `"` outside a quoted cell.
//! - A cell with nothing but spaces between a delimiter and a comment.
//!
//! The engine counts rows, so its numbers are not those of the lines in the
//! file. The walk finds the lines of each row that the engine rejected.

use std::io::Read;

use avandar_query::{CsvDialect, ImportError};

use super::csv_dialect::QUOTE;

/// How much of the text is in memory at once.
const PIECE_BYTES: usize = 64 * 1024;

const BYTE_ORDER_MARK: &[u8] = "\u{feff}".as_bytes();

/// The characters that divide a text into rows and cells, as the engine uses
/// them in one attempt.
pub(super) struct Marks {
    delimiter: Vec<u8>,
    quote: u8,
    escape: u8,
    comment: Option<u8>,
    /// How many rows the engine leaves out, the header among them.
    num_rows_above: u32,
    /// Whether a character outside quotes can be escaped.
    has_plain_escape: bool,
}

impl Marks {
    /// Uses the engine's own marks where `dialect` has none.
    pub(super) fn new(dialect: &CsvDialect, is_strict: bool) -> Self {
        let first_byte = |mark: Option<&str>| mark.and_then(|mark| mark.bytes().next());
        let mark_or_quote = |mark: &Option<String>| {
            first_byte(mark.as_deref())
                .or_else(|| first_byte(Some(QUOTE)))
                .unwrap_or_default()
        };
        let quote = mark_or_quote(&dialect.quote);
        let escape = mark_or_quote(&dialect.escape);
        let mut delimiter = dialect.delimiter.replace("\\t", "\t").into_bytes();
        if delimiter.is_empty() {
            delimiter.push(0);
        }
        Self {
            delimiter,
            quote,
            escape,
            comment: first_byte(dialect.comment.as_deref()),
            num_rows_above: dialect.skip_rows.saturating_add(dialect.has_header.into()),
            has_plain_escape: !is_strict && escape != quote,
        }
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
#[derive(Clone, Copy, Debug, PartialEq)]
enum Place {
    CellStart,
    /// After one space at the start of a cell, where a quote still opens it.
    OneSpace,
    /// After more spaces at the start of a cell, where a quote is part of it.
    Spaces,
    /// In a cell without quotes around it.
    Plain,
    /// After an escape outside quotes.
    PlainEscape,
    /// After the first bytes of a delimiter that has more.
    Delimiter {
        num_bytes: usize,
        is_after_quote: bool,
    },
    Quoted,
    /// After an escape inside quotes.
    QuotedEscape,
    /// After a quote that closes its cell, unless another one follows.
    Closed,
    /// After such a quote and spaces, where no other quote can follow.
    ClosedSpaces,
    Comment {
        /// Whether the engine counts the line when it skips rows.
        is_counted: bool,
    },
}

/// Which lines have to end like the first one. No line end inside quotes does.
#[derive(Clone, Copy)]
pub(super) enum EqualLineEnds {
    /// The lines above the table, where the engine can lose rows without a word.
    AboveTable,
    /// Every line. At a second kind the engine can fail to detect the options,
    /// and it does not say why. Below the table this ends at the first `"`
    /// outside a quoted cell. A chosen mark can be wrong then, and the next line
    /// end can be part of a cell.
    Everywhere,
}

/// Which lines below those that the engine leaves out have to end like the first
/// one.
#[derive(Clone, Copy, PartialEq)]
enum EqualBelow {
    /// The empty ones, which can belong to the last row that is left out.
    Empty,
    All,
    /// None, because a `"` came outside a quoted cell.
    Nothing,
}

/// How a line of the file ends.
#[derive(Clone, Copy, PartialEq)]
enum LineEnd {
    Feed,
    Return,
    Both,
}

/// The first and the last line of a row in the file, counted from one.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct RowLines {
    pub(super) first: u64,
    pub(super) last: u64,
}

/// Walks through `text` from its first byte to its last, and asks `go_on`
/// between two pieces of it.
///
/// Each of the `positions` is where the engine says that a row starts, counted
/// from one and in ascending order. The result has the lines of these rows in
/// the same order.
///
/// # Errors
///
/// Returns [`ImportError::BrokenLine`] for the first cell with a broken
/// quotation mark, also in a row that is left out. Returns
/// [`ImportError::BrokenFile`] for a row that the engine drops without a word
/// and for a line that has to end like the first one and does not, and the error
/// of `go_on`.
pub(super) fn check_quotes(
    mut text: impl Read,
    marks: &Marks,
    equal_line_ends: EqualLineEnds,
    positions: &[u64],
    go_on: impl Fn() -> Result<(), ImportError>,
) -> Result<Vec<RowLines>, ImportError> {
    let mut walk = Walk::new(marks, equal_line_ends, positions);
    let mut piece = Vec::with_capacity(PIECE_BYTES);
    loop {
        go_on()?;
        piece.clear();
        text.by_ref()
            .take(PIECE_BYTES as u64)
            .read_to_end(&mut piece)
            .map_err(|_| ImportError::SourceUnreadable)?;
        if piece.is_empty() {
            return walk.finish();
        }
        if walk.offset == 0 && piece.starts_with(BYTE_ORDER_MARK) {
            walk.start_after(BYTE_ORDER_MARK.len());
            piece.drain(..BYTE_ORDER_MARK.len());
        }
        for byte in &piece {
            walk.take(*byte)?;
        }
    }
}

struct Walk<'a> {
    marks: &'a Marks,
    equal_below: EqualBelow,
    place: Place,
    /// How many bytes came before the next one.
    offset: u64,
    /// The line of the next byte.
    line: u64,
    /// The line on which the last quoted cell starts.
    cell_line: u64,
    row_offset: u64,
    row_line: u64,
    is_first_cell: bool,
    is_after_return: bool,
    /// How the first line ends. The engine expects it of all others.
    line_end: Option<LineEnd>,
    /// Whether the last line end has to be like the first one.
    must_be_equal: bool,
    /// How many of [`Marks::num_rows_above`] did not end yet.
    num_rows_above_left: u32,
    /// The positions whose rows did not end yet.
    positions: &'a [u64],
    rows: Vec<RowLines>,
}

impl<'a> Walk<'a> {
    fn new(marks: &'a Marks, equal_line_ends: EqualLineEnds, positions: &'a [u64]) -> Self {
        Self {
            marks,
            equal_below: match equal_line_ends {
                EqualLineEnds::AboveTable => EqualBelow::Empty,
                EqualLineEnds::Everywhere => EqualBelow::All,
            },
            place: Place::CellStart,
            offset: 0,
            line: 1,
            cell_line: 1,
            row_offset: 0,
            row_line: 1,
            is_first_cell: true,
            is_after_return: false,
            line_end: None,
            must_be_equal: false,
            num_rows_above_left: marks.num_rows_above,
            positions,
            rows: Vec::with_capacity(positions.len()),
        }
    }

    /// Leaves out bytes at the start of the file.
    const fn start_after(&mut self, num_bytes: usize) {
        self.offset = num_bytes as u64;
        self.row_offset = self.offset;
    }

    fn take(&mut self, byte: u8) -> Result<(), ImportError> {
        // Both bytes of `\r\n` are one line end, in quotes and outside them.
        let is_second_half = byte == b'\n' && self.is_after_return;
        if is_second_half {
            self.see_line_end(LineEnd::Both)?;
        } else if self.is_after_return {
            self.see_line_end(LineEnd::Return)?;
        }
        self.is_after_return = byte == b'\r';
        if is_second_half {
            if self.row_offset == self.offset {
                self.row_offset += 1;
            }
            self.offset += 1;
            return Ok(());
        }
        let is_line_end = matches!(byte, b'\n' | b'\r');
        if is_line_end {
            let is_quoted = matches!(self.place, Place::Quoted | Place::QuotedEscape);
            let is_equal_below = match self.equal_below {
                EqualBelow::Empty => self.row_offset == self.offset,
                EqualBelow::All => true,
                EqualBelow::Nothing => false,
            };
            self.must_be_equal = !is_quoted && (self.num_rows_above_left > 0 || is_equal_below);
        }
        if byte == b'\n' {
            self.see_line_end(LineEnd::Feed)?;
        }
        let place = self.next_place(byte, is_line_end)?;
        if byte == b'"' && self.equal_below == EqualBelow::All {
            let is_in_quoted_cell = matches!(
                place,
                Some(Place::Quoted | Place::QuotedEscape | Place::Closed)
            );
            if !is_in_quoted_cell {
                self.equal_below = EqualBelow::Nothing;
            }
        }
        self.offset += 1;
        if is_line_end {
            self.line += 1;
        }
        match place {
            Some(place) => self.place = place,
            None => self.start_row(),
        }
        Ok(())
    }

    /// Refuses a second kind of line end where all of them have to be the same.
    /// Above the table the engine can then leave out every row up to its next
    /// buffer.
    fn see_line_end(&mut self, line_end: LineEnd) -> Result<(), ImportError> {
        let expected = *self.line_end.get_or_insert(line_end);
        if self.must_be_equal && line_end != expected {
            return Err(ImportError::BrokenFile);
        }
        Ok(())
    }

    /// Returns `None` when `byte` ends the row.
    fn next_place(&mut self, byte: u8, is_line_end: bool) -> Result<Option<Place>, ImportError> {
        let marks = self.marks;
        Ok(Some(match self.place {
            Place::Quoted if byte == marks.quote => Place::Closed,
            Place::Quoted if byte == marks.escape => Place::QuotedEscape,
            Place::Quoted | Place::QuotedEscape => Place::Quoted,
            Place::PlainEscape => Place::Plain,
            Place::Comment { is_counted } if is_line_end => {
                self.end_row(is_counted);
                return Ok(None);
            }
            Place::Comment { .. } => self.place,
            _ if is_line_end => {
                self.end_row(true);
                return Ok(None);
            }
            _ => self.next_place_in_row(byte)?,
        }))
    }

    /// Goes on outside quotes with anything but a line end.
    fn next_place_in_row(&mut self, byte: u8) -> Result<Place, ImportError> {
        let marks = self.marks;
        let (delimiter_bytes, is_after_quote) = match self.place {
            Place::Delimiter {
                num_bytes,
                is_after_quote,
            } => (num_bytes, is_after_quote),
            place => (0, matches!(place, Place::Closed | Place::ClosedSpaces)),
        };
        let num_bytes = marks.delimiter_bytes(delimiter_bytes, byte);
        if num_bytes == marks.delimiter.len() {
            self.is_first_cell = false;
            return Ok(Place::CellStart);
        }
        if num_bytes > 0 {
            return Ok(Place::Delimiter {
                num_bytes,
                is_after_quote,
            });
        }
        let is_quote = byte == marks.quote;
        Ok(match self.place {
            Place::Delimiter { .. } if is_after_quote => return Err(self.broken_line()),
            Place::Delimiter { .. } => Place::Plain,
            place if marks.comment == Some(byte) => {
                // The engine takes such a row for a comment, and can also put
                // the next row together wrongly.
                let is_blank = matches!(place, Place::OneSpace | Place::Spaces);
                if is_blank && !self.is_first_cell {
                    return Err(ImportError::BrokenFile);
                }
                Place::Comment {
                    is_counted: matches!(place, Place::Plain | Place::Spaces),
                }
            }
            Place::CellStart | Place::OneSpace if is_quote => {
                self.cell_line = self.line;
                Place::Quoted
            }
            Place::Closed if is_quote && marks.escape == marks.quote => Place::Quoted,
            Place::Closed | Place::ClosedSpaces if byte == b' ' => Place::ClosedSpaces,
            // The engine reads on at another quote after the spaces, but leaves
            // out these quotation marks without a word.
            Place::Closed | Place::ClosedSpaces => return Err(self.broken_line()),
            _ if byte == marks.escape && marks.has_plain_escape => Place::PlainEscape,
            Place::CellStart if byte == b' ' => Place::OneSpace,
            Place::OneSpace | Place::Spaces if byte == b' ' => Place::Spaces,
            _ => Place::Plain,
        })
    }

    const fn broken_line(&self) -> ImportError {
        ImportError::BrokenLine {
            line: self.cell_line,
        }
    }

    /// Ends a row before the byte at the current offset.
    fn end_row(&mut self, is_counted: bool) {
        // The engine can point to the empty lines before a row.
        if self.offset > self.row_offset {
            let num_ended = self
                .positions
                .partition_point(|position| *position <= self.offset);
            self.give_lines(num_ended);
        }
        if is_counted {
            self.num_rows_above_left = self.num_rows_above_left.saturating_sub(1);
        }
    }

    const fn start_row(&mut self) {
        self.place = Place::CellStart;
        self.is_first_cell = true;
        self.row_offset = self.offset;
        self.row_line = self.line;
    }

    /// Gives the lines of the current row to the next `num_positions`.
    fn give_lines(&mut self, num_positions: usize) {
        let lines = RowLines {
            first: self.row_line,
            last: self.line,
        };
        self.rows.extend(std::iter::repeat_n(lines, num_positions));
        self.positions = &self.positions[num_positions..];
    }

    fn finish(mut self) -> Result<Vec<RowLines>, ImportError> {
        let is_open = match self.place {
            Place::Quoted | Place::QuotedEscape => true,
            Place::Delimiter { is_after_quote, .. } => is_after_quote,
            _ => false,
        };
        if is_open {
            return Err(self.broken_line());
        }
        if self.is_after_return {
            self.see_line_end(LineEnd::Return)?;
        }
        self.give_lines(self.positions.len());
        Ok(self.rows)
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use duckdb::Connection;

    use super::*;

    fn dialect() -> CsvDialect {
        CsvDialect {
            delimiter: ",".into(),
            ..CsvDialect::default()
        }
    }

    fn check(text: &str, dialect: &CsvDialect, is_strict: bool) -> Result<(), ImportError> {
        let marks = Marks::new(dialect, is_strict);
        check_with(text, &marks, EqualLineEnds::AboveTable)
    }

    fn check_with(
        text: &str,
        marks: &Marks,
        equal_line_ends: EqualLineEnds,
    ) -> Result<(), ImportError> {
        check_quotes(text.as_bytes(), marks, equal_line_ends, &[], || Ok(())).map(drop)
    }

    /// Reads two columns with the engine in a strict attempt. Without
    /// `parallel = false` it reports the broken quotation marks of a file that
    /// is this small.
    fn engine_finds_fault(text: &str, escape: &str) -> bool {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("text.csv");
        fs::write(&path, text).unwrap();
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(&format!(
                "CREATE TABLE kept AS FROM read_csv('{}', auto_detect = false, \
                 header = true, columns = {{'h': 'VARCHAR', 'k': 'VARCHAR'}}, \
                 escape = '{escape}', store_rejects = true)",
                path.display()
            ))
            .unwrap();
        let select = "SELECT count(*) > 0 FROM reject_errors \
                      WHERE error_type::VARCHAR = 'UNQUOTED VALUE'";
        connection.query_row(select, [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn the_check_agrees_with_the_engine() {
        const HEADER: &str = "h,k\n";
        for (header, rows, escape, has_fault) in [
            (HEADER, r#"1,"a""#, QUOTE, false),
            (HEADER, r#"1,"a""b""#, QUOTE, false),
            (HEADER, r#"1, "a,b""#, QUOTE, false),
            (HEADER, r#"1,5" pipe"#, QUOTE, false),
            (HEADER, r#"1,"a" "#, QUOTE, false),
            (HEADER, "1,\"a\nb\"", QUOTE, false),
            (HEADER, "1,  \"a\n2,b", QUOTE, false),
            (HEADER, r#"1,"a\"b""#, "\\", false),
            ("\u{feff}\"h,\nx\",k\n", "1,a", QUOTE, false),
            (HEADER, r#"1,"a"b"#, QUOTE, true),
            (HEADER, r#"1,"a "b" c""#, QUOTE, true),
            (HEADER, r#"1,"a\"b""#, QUOTE, true),
            (HEADER, r#"1,"a""b""#, "\\", true),
            (HEADER, "1,\"a\n2,b", QUOTE, true),
            (HEADER, "1,\"a\"\"\n2,b", QUOTE, true),
            (HEADER, "\"", QUOTE, true),
        ] {
            let text = format!("{header}{rows}");
            let dialect = CsvDialect {
                escape: Some(escape.into()),
                ..dialect()
            };

            let result = check(&text, &dialect, true);

            assert_eq!(result.is_err(), has_fault, "{text}");
            assert_eq!(engine_finds_fault(&text, escape), has_fault, "{text}");
        }
    }

    /// The engine makes `a b` of the first one, and one cell of the two lines
    /// of the last one.
    #[test]
    fn a_second_quoted_part_in_a_cell_is_a_fault_that_the_engine_hides() {
        for rows in [
            "1,\"a\" \"b\"\n",
            "1,\"a\"  \"b\"\n",
            "1,\"a\" \"\"\n",
            "1,\"a\" \"\n2,b\"\n",
        ] {
            let text = format!("h,k\n{rows}");

            let results = [true, false].map(|is_strict| check(&text, &dialect(), is_strict));

            let expected = Err(ImportError::BrokenLine { line: 2 });
            assert_eq!(results, [expected; 2], "{text}");
            assert!(!engine_finds_fault(&text, QUOTE), "{text}");
        }
    }

    #[test]
    fn two_quoted_cells_can_have_a_space_as_their_delimiter() {
        let dialect = CsvDialect {
            delimiter: " ".into(),
            ..CsvDialect::default()
        };

        let result = check("\"h\" \"k\"\n\"a\" \"b\"\n", &dialect, true);

        assert_eq!(result, Ok(()));
    }

    #[test]
    fn a_relaxed_attempt_refuses_the_same_quotes() {
        for (text, line) in [("h,k\n1,\"a \"b\" c\"\n", 2), ("h,k\n1,b\n1,\"a\n2,b\n", 3)] {
            let results = [true, false].map(|is_strict| check(text, &dialect(), is_strict));

            assert_eq!(results, [Err(ImportError::BrokenLine { line }); 2]);
        }
    }

    #[test]
    fn a_fault_in_a_row_that_is_left_out_counts() {
        let dialect = CsvDialect {
            skip_rows: 1,
            ..dialect()
        };
        for (text, line) in [
            ("\"a\"b\nh,k\n1,a\n", 1),
            ("\"a\nh,k\n1,\"b, c\"\n", 1),
            ("a\n\"h\"x,k\n1,a\n", 2),
        ] {
            let result = check(text, &dialect, true);

            assert_eq!(result, Err(ImportError::BrokenLine { line }), "{text}");
        }
    }

    #[test]
    fn above_the_table_all_lines_end_like_the_first() {
        let dialect = CsvDialect {
            skip_rows: 1,
            has_header: true,
            ..dialect()
        };
        for (text, is_refused) in [
            ("a\nh,k\n1,a\n", false),
            ("a\nh,k\r\n1,a\n", true),
            ("a\rb\nh,k\n1,a\n", true),
            ("a\r\nh,k\n1,a\r\n", true),
            ("a\r\nh,k\r1,a\r\n", true),
            // The engine takes the end inside the quotes for the first.
            ("\"a\nb\"\r\nh,k\r\n1,a\r\n", true),
            ("a\r\n\"h\ni\",k\r\n1,a\r\n", false),
            // Below the header the engine says so itself.
            ("a\nh,k\n1,a\r\n", false),
        ] {
            let result = check(text, &dialect, true);

            let expected = if is_refused {
                Err(ImportError::BrokenFile)
            } else {
                Ok(())
            };
            assert_eq!(result, expected, "{text:?}");
        }
    }

    #[test]
    fn everywhere_all_lines_outside_quotes_end_like_the_first() {
        let marks = Marks::new(&dialect(), true);
        for (text, is_refused) in [
            ("h,k\n1,a\n1,b\r\n1,c\n", true),
            ("h,k\n1,a\n1,b\r1,c\n", true),
            ("h,k\r\n1,a\r\n1,b\n1,c\r\n", true),
            ("h,k\n1,a\n1,\"b\"\r\n1,c\n", true),
            ("h,k\n1,a\n1,b\r", true),
            ("h,k\n1,a\n1,\"b\r\nc\"\n", false),
            ("h,k\r\n1,a\r\n1,\"b\nc\"\r\n", false),
            ("h,k\r\n1,a\r\n\r\n1,b", false),
        ] {
            let result = check_with(text, &marks, EqualLineEnds::Everywhere);

            let expected = if is_refused {
                Err(ImportError::BrokenFile)
            } else {
                Ok(())
            };
            assert_eq!(result, expected, "{text:?}");
        }
    }

    /// The marks can be wrong then, and the line end part of a cell.
    #[test]
    fn everywhere_a_quotation_mark_outside_quoted_cells_excuses_the_rows_after_it() {
        for (skip_rows, quote, text, is_refused) in [
            (0, "'", "h,k\r\n1,\"a\nb\"\r\n", false),
            (0, "'", "h,k\r\n1,\"a\n\nb\"\r\n", false),
            (0, "\"", "h;k\r\n1;\"a\nb\"\r\n", false),
            // These quotation marks are in quoted cells.
            (0, "'", "h,k\n1,'\"'\n1,b\r\n", true),
            (0, "\"", "h,k\n1,\"a\"\"b\"\n1,b\r\n", true),
            // This one comes too late.
            (0, "\"", "h,k\n1,a\r\n1,5\" pipe\n", true),
            // Above the table it excuses nothing.
            (1, "\"", "5\" pipe\nh,k\r\n1,a\r\n", false),
            (2, "\"", "5\" pipe\nh,k\r\n1,a\r\n", true),
        ] {
            let dialect = CsvDialect {
                quote: Some(quote.into()),
                escape: Some(quote.into()),
                skip_rows,
                ..dialect()
            };
            let marks = Marks::new(&dialect, true);

            let result = check_with(text, &marks, EqualLineEnds::Everywhere);

            let expected = if is_refused {
                Err(ImportError::BrokenFile)
            } else {
                Ok(())
            };
            assert_eq!(result, expected, "{skip_rows}, {quote}, {text:?}");
        }
    }

    #[test]
    fn only_a_blank_cell_before_a_comment_is_a_row_that_the_engine_drops() {
        for (skip_rows, row, result) in [
            (0, "1, # \"note", Err(ImportError::BrokenFile)),
            (0, "1,   # \"note", Err(ImportError::BrokenFile)),
            // The row is left out.
            (2, "1, # \"note", Err(ImportError::BrokenFile)),
            (0, "1,# \"note", Ok(())),
            (0, "1,a # \"note", Ok(())),
            (0, "1,\"\" # \"note", Ok(())),
            (0, " # \"note", Ok(())),
        ] {
            let dialect = CsvDialect {
                comment: Some("#".into()),
                skip_rows,
                ..dialect()
            };
            let text = format!("h,k\n{row}\n2,b\n");

            assert_eq!(check(&text, &dialect, true), result, "{skip_rows}, {row}");
        }
    }

    #[test]
    fn a_position_gets_the_lines_of_the_row_that_starts_there() {
        let marks = Marks::new(&dialect(), true);
        for line_end in ["\n", "\r\n", "\r"] {
            let text = ["h,k", "1,\"a", "", "b\"", "", "2,b", "3,c"].join(line_end);
            let place = |row: &str| text.find(row).unwrap() as u64 + 1;
            // The engine can also point to the empty line before a row.
            let positions = [place("1,"), place("2,") - 1, place("3,")];

            let lines = check_quotes(
                text.as_bytes(),
                &marks,
                EqualLineEnds::AboveTable,
                &positions,
                || Ok(()),
            );

            let expected = [(2, 4), (6, 6), (7, 7)].map(|(first, last)| RowLines { first, last });
            assert_eq!(lines, Ok(expected.to_vec()), "{line_end:?}");
        }
    }
}

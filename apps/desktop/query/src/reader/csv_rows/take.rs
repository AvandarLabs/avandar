//! What one byte adds to the row that is read.

use avandar_query::ImportError;

use super::{MOST_ROW_BYTES, Place, Row, RowLines, Rows};

impl Rows<'_> {
    /// Keeps a byte of the current cell, unless the row has too much text.
    pub(super) fn push(&mut self, byte: u8) {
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
    pub(super) fn take_ordinary(&mut self) -> bool {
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
    pub(super) fn take_line_end(&mut self, byte: u8, end: u64) -> Result<Option<Row>, ImportError> {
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
    pub(super) fn end_row(&mut self, end: u64) -> Result<Option<Row>, ImportError> {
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
        }))
    }

    /// Goes on with anything but a line end.
    pub(super) fn take(&mut self, byte: u8) -> Result<(), ImportError> {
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
}

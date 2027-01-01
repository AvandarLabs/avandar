//! The characters of a dialect that divide a text.

use avandar_query::CsvDialect;

use crate::reader::csv_dialect::QUOTE;

/// The characters that divide a text into rows and cells.
pub(in crate::reader) struct Marks {
    pub(super) delimiter: Vec<u8>,
    pub(super) quote: u8,
    pub(super) escape: u8,
    pub(super) comment: Option<u8>,
}

impl Marks {
    /// Without a quote in `dialect` it is `"`, and without an escape a quote is
    /// doubled inside its cell. Returns `None` when a character would have two
    /// meanings.
    pub(in crate::reader) fn new(dialect: &CsvDialect) -> Option<Self> {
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
    pub(super) fn delimiter_bytes(&self, before: usize, byte: u8) -> usize {
        let delimiter = &self.delimiter;
        (0..=before)
            .rev()
            .find(|&kept| {
                delimiter[kept] == byte && delimiter[..kept] == delimiter[before - kept..before]
            })
            .map_or(0, |kept| kept + 1)
    }
}

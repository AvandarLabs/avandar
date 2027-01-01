//! How to read a chosen file, and what reading it found out.

use std::fmt;

use serde::{Deserialize, Serialize};

use super::SourceFormat;
use crate::ArrowPage;

/// How to read a CSV file. Whatever is left out is detected, unless its field
/// names a default. A blank quote or format counts as left out.
#[derive(Clone, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(default)]
pub struct CsvOptions {
    /// How many lines to leave out at the start of the file. The next row that is
    /// not empty is the first row of the table.
    pub skip_rows: Option<u32>,
    /// What stands between two cells. It is a comma by default, and never
    /// detected. A blank text is passed on as it is, so each line is read as
    /// one column.
    pub delimiter: Option<String>,
    /// What stands around a cell that contains a delimiter or a line end.
    pub quote: Option<String>,
    /// What stands before a quote that belongs to its cell. It goes away only
    /// before a quote or another escape. A blank text switches off its
    /// detection, and means the quote that is in use.
    pub escape: Option<String>,
    /// What a line starts with that is no row. It is never detected, so a blank
    /// text means that there is none. Notes above the table that start with `#`
    /// are then left out all the same, unless `skip_rows` is chosen.
    pub comment: Option<String>,
    /// Whether the first row names the columns. It does by default.
    pub has_header: Option<bool>,
    /// How dates are written, for example `%d/%m/%Y`.
    pub date_format: Option<String>,
    /// How moments are written, for example `%d/%m/%Y %H:%M`.
    pub timestamp_format: Option<String>,
    /// Every column in the order of the file. The type is one that the engine
    /// knows.
    pub columns: Vec<Column>,
}

/// How to read an Excel workbook.
#[derive(Clone, Deserialize, Eq, PartialEq, Serialize)]
#[serde(default)]
pub struct WorkbookOptions {
    /// The name of the sheet to read. It is the first one by default.
    pub sheet: Option<String>,
    /// Whether the first row of the table names the columns. It does by
    /// default. Otherwise the letters of the columns are their names.
    pub has_header: bool,
    /// How many rows to leave out, counted from the first row that has cells. A
    /// cell with a format and no value counts.
    pub skip_rows: u32,
}

impl Default for WorkbookOptions {
    fn default() -> Self {
        Self {
            sheet: None,
            has_header: true,
            skip_rows: 0,
        }
    }
}

/// How to read a chosen file. The variant has to match the file's format.
#[derive(Clone, Deserialize, Eq, PartialEq, Serialize)]
pub enum ImportOptions {
    Csv(CsvOptions),
    Workbook(WorkbookOptions),
    Parquet,
}

impl ImportOptions {
    /// Returns the format that a file needs for these options.
    pub(crate) const fn format(&self) -> SourceFormat {
        match self {
            Self::Csv(_) => SourceFormat::Csv,
            Self::Workbook(_) => SourceFormat::Workbook,
            Self::Parquet => SourceFormat::Parquet,
        }
    }
}

/// How the rows of a CSV file were read: what the person asked for, and what
/// was detected.
#[derive(Clone, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct CsvDialect {
    pub delimiter: String,
    pub quote: Option<String>,
    pub escape: Option<String>,
    /// The line end in escaped form, for example `\r\n`.
    pub newline_delimiter: Option<String>,
    pub comment: Option<String>,
    pub skip_rows: u32,
    pub has_header: bool,
    pub columns: Vec<Column>,
    pub date_format: Option<String>,
    pub timestamp_format: Option<String>,
}

/// What reading a CSV file found out about it.
#[derive(Clone, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct CsvDetails {
    /// In a box, because it is far larger than what other formats have to say.
    pub dialect: Box<CsvDialect>,
    /// How many whole numbers are too long to be kept exactly in a column with
    /// decimals, so their last digits can differ from what the file shows. A
    /// preview counts only the rows that it read.
    pub rounded_numbers: u64,
    /// How many rows were kept out, also those that the list has no place for. A
    /// preview counts only the rows that it read.
    pub num_rejected_rows: u64,
    /// How many rows above the header were left out and nobody chose that. They
    /// are in the list of rejected rows and not in `num_rejected_rows`.
    pub num_rows_above: u64,
    /// One entry for each error that kept a row out, up to 1,001 errors, with
    /// the start of the row and its place. `line` and `last_line` are the first
    /// and the last line of the row in the file, counted from one, also where
    /// cells have line ends. A row with two errors has two entries, and the list
    /// can end early, so only `num_rejected_rows` and `num_rows_above` say how
    /// many rows were lost. A preview has none. These are not serialized, because
    /// pages are not text.
    #[serde(skip)]
    pub rejected_rows: Vec<ArrowPage>,
}

/// What reading a workbook found out about it.
#[derive(Clone, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct WorkbookDetails {
    /// The names of all sheets in the order of the workbook, hidden ones
    /// included.
    pub sheets: Vec<String>,
    /// The name of the sheet that was read.
    pub sheet: String,
    /// How many whole numbers of the table are too long to be kept exactly, so
    /// their last digits can differ from what the file shows. A preview counts
    /// the whole table too.
    pub rounded_numbers: u64,
    /// The rows that were left out because they are below an empty row, which
    /// ends the table. Missing when nothing follows. A preview counts them too.
    pub rows_below: Option<RowsBelow>,
}

/// The rows with a value below the end of a table.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct RowsBelow {
    /// The number that Excel shows beside the first of them.
    pub first_row: u64,
    /// How many there are up to the end of the sheet. Empty rows between them
    /// do not count.
    pub num_rows: u64,
}

/// What an import found out about its file besides columns and rows.
#[derive(Clone, Deserialize, Eq, PartialEq, Serialize)]
pub enum Details {
    Csv(CsvDetails),
    Workbook(WorkbookDetails),
    Parquet,
}

impl Details {
    /// Returns the format of the file that these details are about.
    pub(crate) const fn format(&self) -> SourceFormat {
        match self {
            Self::Csv(_) => SourceFormat::Csv,
            Self::Workbook(_) => SourceFormat::Workbook,
            Self::Parquet => SourceFormat::Parquet,
        }
    }
}

/// One column of an imported file.
#[derive(Clone, Deserialize, Eq, PartialEq, Serialize)]
pub struct Column {
    pub name: String,
    /// The engine's name for the type, for example `BIGINT`.
    pub data_type: String,
}

impl fmt::Debug for Column {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Column").finish_non_exhaustive()
    }
}

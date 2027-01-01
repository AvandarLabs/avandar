//! Why an import did not succeed.

use serde::{Deserialize, Serialize};
use thiserror::Error;

#[cfg(doc)]
use crate::Limits;
use crate::QueryError;

/// Why a file was not admitted, previewed or imported.
///
/// No variant carries a path, a cell or text from the engine, so a caller can
/// pass one on without exposing them.
#[derive(Clone, Copy, Debug, Deserialize, Eq, Error, PartialEq, Serialize)]
pub enum ImportError {
    /// The caller cancelled the import. Nothing of it is left.
    #[error("the import was cancelled")]
    Cancelled,
    /// The handle was never issued, was released or was not used for too long.
    #[error("the file handle is unknown")]
    HandleUnknown,
    /// The file is gone.
    #[error("the file is missing")]
    SourceMissing,
    /// Another program keeps the file to itself. Only Windows does this.
    #[error("another program is using the file")]
    SourceLocked,
    /// The file is not the one that was chosen any more, or it changed during
    /// the import.
    #[error("the file has changed")]
    SourceChanged,
    /// The file cannot be opened, or it is not a regular file.
    #[error("the file cannot be read")]
    SourceUnreadable,
    /// The file's extension is not one that can be imported.
    #[error("the file format is not supported")]
    UnsupportedFormat,
    /// The text of the file is in an encoding that is not supported.
    #[error("the text encoding is not supported")]
    UnsupportedEncoding,
    /// The options do not fit the file or its format, are too long together, or
    /// the engine refuses one.
    #[error("the import options are not valid")]
    InvalidOptions,
    /// The file has no row to import.
    #[error("the file has no rows")]
    NoRows,
    /// The content of the file is damaged or is not in the format that its
    /// extension names, or the result of the import is not usable. For a CSV
    /// file it means that no table was found in it.
    #[error("the file is damaged")]
    BrokenFile,
    /// A cell of a CSV file has a quotation mark that is never closed or that
    /// is not doubled inside it, or it has two quoted parts, as in `"a" "b"`.
    /// The rows after it cannot be told apart, so none is kept.
    #[error("line {line} of the file has a broken quotation mark")]
    BrokenLine {
        /// The line of the file on which the cell starts, counted from one.
        line: u64,
    },
    /// The workbook needs a password.
    #[error("the workbook is protected")]
    ProtectedWorkbook,
    /// The workbook has no sheet with the requested name.
    #[error("the workbook has no such sheet")]
    SheetMissing,
    /// The workbook unpacks to more than [`Limits::workbook_bytes`].
    #[error("the workbook unpacks to too much data")]
    UnpackedLimit,
    /// The sheet has more cells than [`Limits::workbook_cells`].
    #[error("the sheet has too many cells")]
    CellLimit,
    /// The table has more columns than [`Limits::import_columns`]. In a sheet,
    /// one value far to the right makes a table this wide.
    #[error("the table has {columns} columns, which is too many")]
    ColumnLimit {
        /// How many columns the table has. In a sheet with too many cells as
        /// well, it is how many were found up to that limit.
        columns: u64,
    },
    /// The import needs more than [`Limits::memory_bytes`] or
    /// [`Limits::helper_memory_bytes`].
    #[error("the import needs too much memory")]
    MemoryLimit,
    /// The import needs more than [`Limits::scratch_bytes`] or
    /// [`Limits::scratch_entries`].
    #[error("the import needs too much scratch space")]
    ScratchLimit,
    /// The import was not over within [`Limits::run_time`].
    #[error("the import took too long")]
    TimeLimit,
    /// The session of the import ended or refused for a reason that has no name
    /// of its own here. Few of them are about the file, such as
    /// [`QueryError::RowTooLarge`] for a row of a preview.
    #[error("the import could not run: {0}")]
    Engine(QueryError),
}

impl From<QueryError> for ImportError {
    /// Limits that both name keep their name. Every other reason is passed on
    /// as it is.
    fn from(error: QueryError) -> Self {
        match error {
            QueryError::MemoryLimit => Self::MemoryLimit,
            QueryError::ScratchLimit => Self::ScratchLimit,
            QueryError::TimeLimit => Self::TimeLimit,
            other => Self::Engine(other),
        }
    }
}

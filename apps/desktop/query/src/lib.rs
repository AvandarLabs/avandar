//! Broker for native queries that run in a confined helper process.
//!
//! Each session owns one helper and ends with it. The helper can read the files
//! approved for that session and the operating system's own files, write to its
//! own scratch folder, and do nothing else.

mod broker;
mod import;
pub mod sandbox;
pub mod wire;

use std::{
    fmt, fs,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard, PoisonError},
    time::Duration,
};

use serde::{Deserialize, Serialize};
use thiserror::Error;

pub use broker::{Broker, MAX_WAITING, QueryId, SessionId};
pub use import::{
    Column, CsvDetails, CsvDialect, CsvOptions, Details, FileHandle, ImportError, ImportJob,
    ImportOptions, ImportProgress, ImportStep, Importer, Preview, RowsBelow, SourceFormat,
    SourceInfo, StagedDataset, WorkbookDetails, WorkbookOptions,
};
pub use wire::{MAX_PAGE_BYTES, MAX_TEXT_BYTES};

/// Why a session or statement did not succeed.
///
/// No variant carries a path, a statement or text from the engine, so a caller
/// can pass one on without exposing them.
#[derive(Clone, Copy, Debug, Deserialize, Eq, Error, PartialEq, Serialize)]
pub enum QueryError {
    /// The helper program is missing or its path is not absolute.
    #[error("the query helper is missing")]
    HelperMissing,
    /// [`Limits::helper_memory_bytes`] is not larger than
    /// [`Limits::memory_bytes`], or [`Limits::scratch_entries`] is too low for
    /// [`Limits::scratch_bytes`].
    #[error("the limits do not fit together")]
    InvalidLimits,
    /// The scratch folder cannot be created, resolved or listed.
    #[error("the scratch folder is unavailable")]
    ScratchUnavailable,
    /// An approved file is missing, unreadable or not a regular file.
    #[error("an approved file is unavailable")]
    FileUnavailable,
    /// An approved file no longer has its recorded length or digest.
    #[error("an approved file has changed")]
    FileChanged,
    /// The helper did not start with every restriction in place, so the session
    /// did not open.
    #[error("the query helper could not be confined")]
    ConfinementFailed,
    /// The engine did not start in time or with the settings a session needs,
    /// could not list them after a run, or the app could not read how much
    /// memory the helper uses. The session is closed.
    #[error("the query engine is unavailable")]
    EngineUnavailable,
    /// The session is closed or never existed. A query that was waiting when its
    /// session's helper ended returns this too. It never started.
    #[error("the session is not open")]
    SessionClosed,
    /// The query is over and its result was read, or it never existed.
    #[error("the query is not open")]
    QueryClosed,
    /// The caller cancelled the query.
    #[error("the query was cancelled")]
    Cancelled,
    /// Other queries of the session are waiting, up to [`MAX_WAITING`]. This
    /// one did not start.
    #[error("too many queries are waiting")]
    TooManyWaiting,
    /// The helper ended during the query or sent a message that breaks the
    /// format. The session is closed.
    #[error("the query helper stopped")]
    HelperStopped,
    /// The engine rejected or could not complete the statement.
    #[error("the statement failed")]
    StatementFailed,
    /// The query needs more than [`Limits::memory_bytes`], or its helper used
    /// more than [`Limits::helper_memory_bytes`], which closes the session.
    #[error("the query needs too much memory")]
    MemoryLimit,
    /// The query needs more than [`Limits::scratch_bytes`] for its data, or the
    /// session's scratch folder holds more than that or more than
    /// [`Limits::scratch_entries`], which closes the session.
    #[error("the query needs too much scratch space")]
    ScratchLimit,
    /// The result is larger than [`Limits::result_bytes`].
    #[error("the result is too large")]
    ResultLimit,
    /// The query was not over within [`Limits::run_time`]. The session is
    /// closed.
    #[error("the query took too long")]
    TimeLimit,
    /// The run changed a setting, which ended its session.
    #[error("the query changed a setting")]
    SettingsChanged,
    /// The statement is longer than [`MAX_TEXT_BYTES`]. It did not run.
    #[error("the statement is too long")]
    StatementTooLong,
    /// One row is larger than [`MAX_PAGE_BYTES`].
    #[error("a row of the result is too large")]
    RowTooLarge,
}

/// Absolute location of the helper executable.
#[derive(Clone)]
pub struct HelperProgram(PathBuf);

impl fmt::Debug for HelperProgram {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("HelperProgram")
            .finish_non_exhaustive()
    }
}

impl HelperProgram {
    /// Accepts the absolute path of an existing helper executable.
    ///
    /// # Errors
    ///
    /// Returns [`QueryError::HelperMissing`] for a relative path or a path that
    /// is not a regular file.
    pub fn new(path: impl AsRef<Path>) -> Result<Self, QueryError> {
        let path = path.as_ref();
        if !path.is_absolute() {
            return Err(QueryError::HelperMissing);
        }
        let resolved = fs::canonicalize(path).map_err(|_| QueryError::HelperMissing)?;
        if resolved.is_file() {
            Ok(Self(resolved))
        } else {
            Err(QueryError::HelperMissing)
        }
    }

    /// Returns the location with every link resolved.
    #[must_use]
    pub fn path(&self) -> &Path {
        &self.0
    }
}

/// Whose data a session reads. A caller gives it to [`Broker::open`] and reads
/// it back with [`Broker::scope`], for example to check whose session it holds.
#[derive(Clone, Debug, Eq, Hash, PartialEq)]
pub struct Scope {
    /// The project that the data belongs to.
    pub project: String,
    /// The person who reads the data.
    pub person: String,
    /// The workspace that the data belongs to.
    pub workspace: String,
    /// Set when the session reads one published revision instead of the
    /// person's own copy of the workspace.
    pub public_revision: Option<String>,
}

/// A local file that a trusted native caller resolved for a session.
#[derive(Clone, Eq, PartialEq)]
pub struct ApprovedFile {
    /// Absolute location. A statement names the file by this path with its
    /// links resolved, as [`fs::canonicalize`] returns it.
    pub path: PathBuf,
    /// The file's size in bytes.
    pub length: u64,
    /// The SHA-256 of the file's contents.
    pub digest: [u8; 32],
}

impl fmt::Debug for ApprovedFile {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ApprovedFile")
            .finish_non_exhaustive()
    }
}

/// Budgets that are fixed for the life of a session.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct Limits {
    /// The engine's budget for its data.
    pub memory_bytes: u64,
    /// The limit for the memory of the whole helper, the engine included. A
    /// session needs one that is larger than `memory_bytes`.
    pub helper_memory_bytes: u64,
    /// How many threads the engine may use.
    pub threads: u32,
    /// The size of everything in the session's scratch folder. The parts of a
    /// CSV file, a workbook or a wide Parquet file exist beside the result until
    /// it is written, so both count.
    pub scratch_bytes: u64,
    /// How many files and folders the session's scratch folder may hold,
    /// counted through all its subfolders and across all the session's queries.
    /// The engine writes every block larger than 256 KiB to a file of its own,
    /// so a session needs at least one for each 256 KiB of `scratch_bytes`.
    pub scratch_entries: u64,
    /// The size of one query's pages together.
    pub result_bytes: u64,
    /// From a query's first work to the end of its cleanup, including the time
    /// its caller takes between pages.
    pub run_time: Duration,
    /// What all parts of an Excel workbook may unpack to together.
    pub workbook_bytes: u64,
    /// How many cells the table of an Excel sheet may have, empty ones
    /// included.
    pub workbook_cells: u64,
    /// How many columns a file of any format may have to be imported.
    pub import_columns: u64,
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            memory_bytes: 512 * 1024 * 1024,
            helper_memory_bytes: 2 * 1024 * 1024 * 1024,
            threads: 2,
            scratch_bytes: 2 * 1024 * 1024 * 1024,
            scratch_entries: 10_000,
            result_bytes: 128 * 1024 * 1024,
            run_time: Duration::from_secs(120),
            workbook_bytes: 4 * 1024 * 1024 * 1024,
            workbook_cells: 100_000_000,
            import_columns: 1_000,
        }
    }
}

impl Limits {
    /// The limits of an import, which reads and writes a whole file.
    #[must_use]
    pub fn for_import() -> Self {
        Self {
            scratch_bytes: 8 * 1024 * 1024 * 1024,
            scratch_entries: 40_000,
            run_time: Duration::from_secs(30 * 60),
            ..Self::default()
        }
    }
}

/// One query to run in a session.
#[derive(Clone)]
pub struct QueryRequest {
    /// The statements to run. The result is the last one's.
    pub sql: String,
}

impl fmt::Debug for QueryRequest {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("QueryRequest")
            .finish_non_exhaustive()
    }
}

/// Some rows of a result as a complete Arrow IPC stream of at most
/// [`MAX_PAGE_BYTES`], which can be read without the pages around it.
#[derive(Clone, Eq, PartialEq)]
pub struct ArrowPage(Vec<u8>);

impl ArrowPage {
    /// Returns the Arrow IPC stream.
    #[must_use]
    pub fn into_bytes(self) -> Vec<u8> {
        self.0
    }
}

impl fmt::Debug for ArrowPage {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("ArrowPage").finish_non_exhaustive()
    }
}

/// Locks a value whose invariants hold between statements, so a panic in
/// another thread does not make it unusable.
fn lock<T>(value: &Mutex<T>) -> MutexGuard<'_, T> {
    value.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sandbox::Access;

    #[test]
    fn debug_output_names_no_path() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("private-name");
        fs::write(&file, b"x").unwrap();
        let helper = HelperProgram::new(&file).unwrap();
        let approved = ApprovedFile {
            path: file.clone(),
            length: 1,
            digest: [0; 32],
        };
        let access = Access {
            files: vec![file],
            scratch: folder.path().join("private-scratch"),
        };
        let broker = Broker::new(helper.clone(), &folder.path().join("private-root")).unwrap();

        for text in [
            format!("{helper:?}"),
            format!("{approved:?}"),
            format!("{access:?}"),
            format!("{broker:?}"),
        ] {
            assert!(!text.contains("private-"), "a path is printed: {text}");
        }
    }

    #[test]
    fn a_helper_program_is_an_existing_file_at_an_absolute_path() {
        let folder = tempfile::tempdir().unwrap();

        for path in [
            PathBuf::from("Cargo.toml"),
            folder.path().join("missing"),
            folder.path().to_path_buf(),
        ] {
            let helper = HelperProgram::new(&path).map(drop);
            assert_eq!(helper, Err(QueryError::HelperMissing), "{}", path.display());
        }
    }
}

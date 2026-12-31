//! Reads the chosen file of an import, inside the helper. Each format has a
//! module of its own.
//!
//! The engine's messages contain the path of the file and can quote its cells,
//! so they are sorted into reasons here and go no further.

mod csv;
mod csv_dialect;
mod csv_quotes;
mod parquet;
mod utf8_text;
mod workbook;

use std::{fs::File, path::PathBuf};

use avandar_query::{
    Column, ImportError, ImportOptions, QueryError,
    wire::{ImportTask, Imported, PREVIEW_TABLE, STAGED_FILE},
};

use duckdb::types::FromSql;

use crate::engine::{Engine, failure, literal};

/// How many rows a preview has at most.
const PREVIEW_ROWS: u32 = 200;

/// How many rows are written together. The engine collects them in memory first,
/// and six times as many when nobody says so. Rows with long texts then need
/// more than a session has.
const ROW_GROUP_ROWS: u32 = 20_480;

/// Does `task` with the engine of its session. `is_cancelled` is asked between
/// two steps.
pub fn import(
    engine: &Engine,
    task: &ImportTask,
    is_cancelled: &dyn Fn() -> bool,
) -> Result<Imported, ImportError> {
    // The engine would call a file that the system does not open damaged.
    File::open(&task.source).map_err(|_| ImportError::SourceUnreadable)?;
    let reader = Reader {
        engine,
        is_cancelled,
    };
    match &task.options {
        ImportOptions::Csv(options) => csv::import(&reader, task, options),
        ImportOptions::Workbook(options) => {
            workbook::import(&reader, task, options).map_err(|failure| failure.sorted(reason))
        }
        ImportOptions::Parquet => {
            parquet::import(&reader, task).map_err(|failure| failure.sorted(reason))
        }
    }
}

/// Why a step over the chosen file did not succeed.
enum Failure {
    Known(ImportError),
    /// What the engine says. Each format sorts it in its own way, and only the
    /// reason goes on from there.
    Engine(duckdb::Error),
}

impl Failure {
    fn sorted(self, reason: impl FnOnce(duckdb::Error) -> ImportError) -> ImportError {
        match self {
            Self::Known(error) => error,
            Self::Engine(error) => reason(error),
        }
    }
}

impl From<ImportError> for Failure {
    fn from(error: ImportError) -> Self {
        Self::Known(error)
    }
}

impl From<duckdb::Error> for Failure {
    fn from(error: duckdb::Error) -> Self {
        Self::Engine(error)
    }
}

/// What every format needs to keep rows.
struct Reader<'a> {
    engine: &'a Engine,
    is_cancelled: &'a dyn Fn() -> bool,
}

/// The columns and the number of the rows that were kept.
type Kept = (Vec<Column>, u64);

impl Reader<'_> {
    /// Keeps the first rows of `select` in [`PREVIEW_TABLE`].
    fn keep_preview(&self, select: &str) -> Result<Kept, Failure> {
        self.execute(&format!(
            "CREATE TEMP TABLE {PREVIEW_TABLE} AS FROM ({select}) LIMIT {PREVIEW_ROWS}"
        ))?;
        self.describe(&format!("FROM temp.main.{PREVIEW_TABLE}"))
    }

    /// Writes every row of `select` to [`STAGED_FILE`]. Nothing of the chosen
    /// file gets there but its rows, the names and the types of its columns.
    fn stage(&self, select: &str) -> Result<(), Failure> {
        self.stage_with(select, "")
    }

    /// Does the same as [`Reader::stage`]. `options` follow the ones that every
    /// format has, for example `, PRESERVE_ORDER false`.
    fn stage_with(&self, select: &str, options: &str) -> Result<(), Failure> {
        self.execute(&format!(
            "COPY ({select}) TO {} \
             (FORMAT PARQUET, COMPRESSION ZSTD, ROW_GROUP_SIZE {ROW_GROUP_ROWS}{options})",
            literal(&self.staged_file().to_string_lossy())
        ))
    }

    /// Describes what [`Reader::stage`] wrote. A file without rows is not worth
    /// keeping.
    fn staged(&self) -> Result<Kept, Failure> {
        let kept = self.describe(&parquet::rows_of(&self.staged_file()))?;
        if kept.1 == 0 {
            return Err(ImportError::NoRows.into());
        }
        Ok(kept)
    }

    fn staged_file(&self) -> PathBuf {
        self.engine.scratch().join(STAGED_FILE)
    }

    fn describe(&self, rows: &str) -> Result<Kept, Failure> {
        self.go_on()?;
        let connection = self.engine.connection();
        let columns = connection
            .prepare(&format!(
                "SELECT column_name, column_type FROM (DESCRIBE {rows})"
            ))?
            .query_map([], |row| {
                Ok(Column {
                    name: row.get(0)?,
                    data_type: row.get(1)?,
                })
            })?
            .collect::<Result<_, _>>()?;
        Ok((
            columns,
            self.value(&format!("SELECT count(*)::UBIGINT {rows}"))?,
        ))
    }

    /// Returns the only value of a query.
    fn value<T: FromSql>(&self, sql: &str) -> Result<T, Failure> {
        self.go_on()?;
        let connection = self.engine.connection();
        Ok(connection.query_row(sql, [], |row| row.get(0))?)
    }

    fn execute(&self, sql: &str) -> Result<(), Failure> {
        self.go_on()?;
        Ok(self.engine.connection().execute_batch(sql)?)
    }

    /// Fails once the run is cancelled. The engine forgets an interrupt that
    /// arrives between two statements.
    fn go_on(&self) -> Result<(), ImportError> {
        if (self.is_cancelled)() {
            Err(QueryError::Cancelled.into())
        } else {
            Ok(())
        }
    }
}

/// How the engine's messages start when a file cannot be written, when access
/// is denied and when a run is interrupted. None of these is the fault of the
/// chosen file.
const OTHER_FAULTS: [&str; 7] = [
    "IO Error: Cannot open file",
    "IO Error: Could not write",
    "IO Error: Could not fsync",
    "IO Error: Could not truncate",
    "IO Error: Could not flush",
    "Permission Error",
    "INTERRUPT Error",
];

/// Says why a statement over the chosen file failed. The statements themselves
/// are always the same, so what is left is a file that the engine cannot read.
fn reason(error: duckdb::Error) -> ImportError {
    let is_other_fault = matches!(
        &error,
        duckdb::Error::DuckDBFailure(_, Some(message))
            if OTHER_FAULTS.iter().any(|start| message.starts_with(start))
    );
    match failure(error) {
        QueryError::StatementFailed if !is_other_fault => ImportError::BrokenFile,
        other => other.into(),
    }
}

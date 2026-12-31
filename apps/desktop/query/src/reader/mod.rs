//! Reads the chosen file of an import, inside the helper. Each format has a
//! module of its own.
//!
//! The engine's messages contain the path of the file and can quote its cells,
//! so they are sorted into reasons here and go no further.

mod parquet;

use std::fs::File;

use avandar_query::{
    Column, ImportError, ImportOptions, QueryError,
    wire::{ImportTask, Imported, PREVIEW_TABLE, STAGED_FILE},
};

use crate::engine::{Engine, failure, literal};

/// How many rows a preview has at most.
const PREVIEW_ROWS: u32 = 200;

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
        ImportOptions::Csv(_) | ImportOptions::Workbook(_) => Err(ImportError::UnsupportedFormat),
        ImportOptions::Parquet => parquet::import(&reader, task),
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
    fn keep_preview(&self, select: &str) -> Result<Kept, ImportError> {
        self.execute(&format!(
            "CREATE TEMP TABLE {PREVIEW_TABLE} AS FROM ({select}) LIMIT {PREVIEW_ROWS}"
        ))?;
        self.describe(&format!("FROM temp.main.{PREVIEW_TABLE}"))
    }

    /// Writes every row of `select` to [`STAGED_FILE`]. Nothing of the chosen
    /// file gets there but its rows, the names and the types of its columns.
    fn stage(&self, select: &str) -> Result<Kept, ImportError> {
        let staged = self.engine.scratch().join(STAGED_FILE);
        self.execute(&format!(
            "COPY ({select}) TO {} (FORMAT PARQUET, COMPRESSION ZSTD)",
            literal(&staged.to_string_lossy())
        ))?;
        let kept = self.describe(&parquet::rows_of(&staged))?;
        if kept.1 == 0 {
            return Err(ImportError::NoRows);
        }
        Ok(kept)
    }

    fn describe(&self, rows: &str) -> Result<Kept, ImportError> {
        self.go_on()?;
        let connection = self.engine.connection();
        let columns = connection
            .prepare(&format!(
                "SELECT column_name, column_type FROM (DESCRIBE {rows})"
            ))
            .and_then(|mut statement| {
                statement
                    .query_map([], |row| {
                        Ok(Column {
                            name: row.get(0)?,
                            data_type: row.get(1)?,
                        })
                    })?
                    .collect()
            })
            .map_err(reason)?;
        let count = connection
            .query_row(&format!("SELECT count(*)::UBIGINT {rows}"), [], |row| {
                row.get(0)
            })
            .map_err(reason)?;
        Ok((columns, count))
    }

    fn execute(&self, sql: &str) -> Result<(), ImportError> {
        self.go_on()?;
        self.engine.connection().execute_batch(sql).map_err(reason)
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

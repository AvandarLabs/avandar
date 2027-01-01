//! Reads the chosen file of an import, inside the helper. Each format has a
//! module of its own.
//!
//! The engine's messages contain the path of the file and can quote its cells,
//! so they are sorted into reasons here and go no further.

mod csv;
mod csv_dialect;
mod csv_rows;
mod csv_values;
mod parquet;
mod utf8_text;
mod workbook;

use std::{
    fs::{self, File},
    io,
    path::{Path, PathBuf},
};

use avandar_query::{
    Column, ImportError, ImportOptions, QueryError,
    wire::{ImportTask, Imported, PREVIEW_TABLE, STAGED_FILE},
};

use duckdb::types::FromSql;

use self::parquet::table_of;
use crate::engine::{Engine, append_failure, failure, literal};

/// How many rows a preview has at most.
const PREVIEW_ROWS: u32 = 200;

/// The limits for how many rows are written together. The engine collects them
/// in memory first, and six times as many as the upper limit when nobody says
/// so. Rows with long texts then need more than a session has. Groups below the
/// lower limit make later queries slow.
const LEAST_GROUP_ROWS: u64 = 2_048;
const MOST_GROUP_ROWS: u64 = 20_480;

/// About how many cells are written together in a table of more than 100
/// columns.
const GROUP_CELLS: u64 = 2_048_000;

/// How much text is read or written together when the rows of a table are long.
/// A part of the table ends after the row that reaches it.
const MOST_PART_BYTES: usize = 32 * 1024 * 1024;

/// How much memory the different texts of all columns can take together in a
/// table of more than 100 columns.
const DICTIONARY_BYTES: u64 = 64 * 1024 * 1024;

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
        self.keep_first_rows(select, PREVIEW_TABLE)?;
        self.describe(&format!("FROM temp.main.{PREVIEW_TABLE}"))
    }

    /// Creates the temporary table `name` with as many rows of `select` as a
    /// preview has.
    fn keep_first_rows(&self, select: &str, name: &str) -> Result<(), Failure> {
        self.execute(&format!(
            "CREATE TEMP TABLE {name} AS FROM ({select}) LIMIT {PREVIEW_ROWS}"
        ))
    }

    /// Writes every row of `select` to [`STAGED_FILE`], at most `most_rows`
    /// together. Nothing of the chosen file gets there but its rows, the names
    /// and the types of its columns.
    fn stage(&self, select: &str, most_rows: u64) -> Result<(), Failure> {
        let num_columns = self.count_columns(select)?;
        self.write(select, &self.staged_file(), num_columns, most_rows)
    }

    /// Writes a part of a table with `num_columns` columns to a file of its own
    /// in the scratch folder, at most `most_rows` together. `parts` are the
    /// ones before it.
    fn write_part(
        &self,
        select: &str,
        num_columns: u64,
        most_rows: u64,
        parts: &mut Vec<PathBuf>,
    ) -> Result<(), Failure> {
        let name = format!("part-{}.parquet", parts.len());
        let part = self.engine.scratch().join(name);
        self.write(select, &part, num_columns, most_rows)?;
        parts.push(part);
        Ok(())
    }

    /// Writes the result with a `select` that puts `parts` together, at most
    /// `most_rows` rows together, deletes them and describes the result. When
    /// [`MOST_PART_BYTES`] ended a part, `most_rows` is how many rows the
    /// smallest such part has. Otherwise the long texts of several parts would
    /// be in memory together.
    fn stage_parts(
        &self,
        select: &str,
        parts: &[PathBuf],
        most_rows: u64,
    ) -> Result<Kept, Failure> {
        self.stage(select, most_rows)?;
        for part in parts {
            // The rest of the scratch folder goes later in any case.
            let _ = fs::remove_file(part);
        }
        self.staged()
    }

    /// Writes rows of a table with `num_columns` columns to a Parquet file, at
    /// most `most_rows` together.
    fn write(
        &self,
        select: &str,
        path: &Path,
        num_columns: u64,
        most_rows: u64,
    ) -> Result<(), Failure> {
        let dictionary_limit = most_dictionary_bytes(num_columns)
            .map(|bytes| format!(", STRING_DICTIONARY_PAGE_SIZE_LIMIT {bytes}"))
            .unwrap_or_default();
        self.execute(&format!(
            "COPY ({select}) TO {} \
             (FORMAT PARQUET, COMPRESSION ZSTD, ROW_GROUP_SIZE {}{dictionary_limit})",
            literal(&path.to_string_lossy()),
            group_rows(num_columns).min(most_rows)
        ))
    }

    fn count_columns(&self, select: &str) -> Result<u64, Failure> {
        self.value(&format!(
            "SELECT count(*)::UBIGINT FROM (DESCRIBE {select})"
        ))
    }

    /// Refuses a table that is wider than an import takes. Each column needs
    /// memory of its own, here and in every query that reads the result.
    const fn check_columns(&self, columns: u64) -> Result<(), ImportError> {
        if columns > self.engine.limits().import_columns {
            return Err(ImportError::ColumnLimit { columns });
        }
        Ok(())
    }

    /// Describes what [`Reader::stage`] wrote. A file without rows is not worth
    /// keeping.
    fn staged(&self) -> Result<Kept, Failure> {
        let kept = self.describe(&format!("FROM {}", table_of(&[self.staged_file()])))?;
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

/// Returns how many rows of a table are written together. A table with many
/// columns gets smaller groups, because each column takes memory of its own.
fn group_rows(num_columns: u64) -> u64 {
    let rows = GROUP_CELLS / num_columns.max(1);
    // The engine handles this many rows at once.
    (rows - rows % LEAST_GROUP_ROWS).clamp(LEAST_GROUP_ROWS, MOST_GROUP_ROWS)
}

/// Returns how many bytes of different texts the engine collects for a column.
/// It writes the texts of a column with more as they are. Its own limit is too
/// high for many columns. With fewer, a lower one would only make larger files.
fn most_dictionary_bytes(num_columns: u64) -> Option<u64> {
    (num_columns > 100).then(|| DICTIONARY_BYTES / num_columns)
}

/// Says that the chosen file, or the copy of its text, was not read.
fn unreadable(_: io::Error) -> ImportError {
    ImportError::SourceUnreadable
}

/// Says that a file in the scratch folder was not written.
fn unwritable(_: io::Error) -> ImportError {
    QueryError::ScratchUnavailable.into()
}

/// Says why the engine did not keep a row in a temporary table.
fn not_kept(error: duckdb::Error) -> ImportError {
    append_failure(error).into()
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_table_with_more_columns_is_written_in_smaller_groups_up_to_a_limit() {
        for (num_columns, expected) in [
            (0, 20_480),
            (1, 20_480),
            (100, 20_480),
            (101, 18_432),
            (300, 6_144),
            (500, 4_096),
            (501, 2_048),
            (1_000, 2_048),
            (16_384, 2_048),
        ] {
            assert_eq!(group_rows(num_columns), expected, "{num_columns} columns");
        }
    }

    #[test]
    fn only_a_table_with_many_columns_gets_a_limit_for_its_different_texts() {
        for (num_columns, expected) in [
            (100, None),
            (101, Some(664_444)),
            (500, Some(134_217)),
            (1_000, Some(67_108)),
        ] {
            let limit = most_dictionary_bytes(num_columns);
            assert_eq!(limit, expected, "{num_columns} columns");
        }
    }
}

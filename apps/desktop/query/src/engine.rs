//! One in-memory `DuckDB` database with locked access and limits, results in
//! pages, and a check that the listed settings are still what they were at the
//! start.

use std::{
    path::{Path, PathBuf},
    slice,
};

use arrow::{array::RecordBatch, datatypes::SchemaRef, ipc::writer::StreamWriter};
use avandar_query::{Limits, MAX_PAGE_BYTES, QueryError};
use duckdb::{Config, Connection, Statement};

pub struct Engine {
    connection: Connection,
    /// The settings when the session started.
    settings: Vec<Setting>,
    scratch: PathBuf,
    limits: Limits,
}

/// A setting's name, and its value if it has one.
type Setting = (String, Option<String>);

impl Engine {
    /// Opens a database that can read `files`, spill to `scratch` and reach
    /// nothing else.
    pub fn open(
        files: &[PathBuf],
        scratch: &Path,
        limits: Limits,
        time_zone: Option<&str>,
    ) -> Result<Self, QueryError> {
        let connection = configured(scratch, limits)
            .and_then(Connection::open_in_memory_with_flags)
            .map_err(|_| QueryError::EngineUnavailable)?;
        let mut engine = Self {
            connection,
            settings: Vec::new(),
            scratch: scratch.to_path_buf(),
            limits,
        };
        // Listing extensions reads their folder, which the lock forbids.
        let extensions: String = engine
            .connection
            .query_row(LOADED_EXTENSIONS, [], |row| row.get(0))
            .map_err(|_| QueryError::EngineUnavailable)?;
        if extensions != EXPECTED_EXTENSIONS {
            return Err(QueryError::EngineUnavailable);
        }
        if let Some(time_zone) = time_zone {
            // The engine keeps UTC when it does not know the zone.
            let _ = engine
                .connection
                .execute_batch(&format!("SET TimeZone = {}", literal(time_zone)));
        }
        engine
            .lock(files, limits)
            .map_err(|_| QueryError::EngineUnavailable)?;
        engine.settings = engine.read_settings()?;
        Ok(engine)
    }

    fn lock(&self, files: &[PathBuf], limits: Limits) -> duckdb::Result<()> {
        let files: Vec<_> = files
            .iter()
            .map(|file| literal(&file.to_string_lossy()))
            .collect();
        // The engine enforces a scratch limit only when it is set on an open
        // database.
        self.connection.execute_batch(&format!(
            "SET max_temp_directory_size = '{}B';
             SET allowed_paths = [{}];
             SET enable_external_access = false;
             SET lock_configuration = true;",
            limits.scratch_bytes,
            files.join(", ")
        ))
    }

    /// Compares the settings with those the session started with. Call this
    /// once per run, after the last read of its result, because the engine ends
    /// an open result when another statement starts. The session cannot go on
    /// after an error.
    pub fn check_settings(&self) -> Result<(), QueryError> {
        if self.read_settings()? == self.settings {
            Ok(())
        } else {
            Err(QueryError::SettingsChanged)
        }
    }

    fn read_settings(&self) -> Result<Vec<Setting>, QueryError> {
        self.connection
            .prepare(SETTINGS)
            .and_then(|mut statement| {
                statement
                    .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
                    .collect()
            })
            .map_err(|_| QueryError::EngineUnavailable)
    }

    /// Returns the database of the session, for the statements of an import.
    pub const fn connection(&self) -> &Connection {
        &self.connection
    }

    /// Returns the folder that the session can write to.
    pub fn scratch(&self) -> &Path {
        &self.scratch
    }

    /// Returns the limits that the session was opened with.
    pub const fn limits(&self) -> Limits {
        self.limits
    }

    /// Returns a function that stops the statement which is running, if any.
    pub fn interrupter(&self) -> impl Fn() + Send + 'static {
        let handle = self.connection.interrupt_handle();
        move || handle.interrupt()
    }

    /// Runs SQL and hands the last statement's result to `deliver` one page at
    /// a time. The engine works on the next page only after `deliver` returns.
    pub fn run(
        &self,
        sql: &str,
        mut deliver: impl FnMut(Vec<u8>) -> Result<(), QueryError>,
    ) -> Result<(), QueryError> {
        let mut statement = self.connection.prepare(sql).map_err(failure)?;
        // This starts the statement. Its own iterator panics on an error in the
        // middle of a result, so the pages read the batches another way.
        let _ = statement.stream_arrow([]).map_err(failure)?;
        let mut pages = Pages {
            schema: statement.schema(),
            statement: &statement,
            rest: Vec::new(),
        };
        let mut result_bytes = 0;
        let mut page = pages.next()?.map_or_else(|| pages.encode(&[]), Ok)?;
        loop {
            result_bytes += page.len() as u64;
            if result_bytes > self.limits.result_bytes {
                return Err(QueryError::ResultLimit);
            }
            deliver(page)?;
            page = match pages.next()? {
                Some(page) => page,
                None => return Ok(()),
            };
        }
    }
}

/// Divides a result into pages.
struct Pages<'a> {
    statement: &'a Statement<'a>,
    schema: SchemaRef,
    /// Batches that did not fit the last page, the next one last.
    rest: Vec<RecordBatch>,
}

impl Pages<'_> {
    /// Fills a page as far as the next batch fits, or returns `None` when no
    /// row is left.
    fn next(&mut self) -> Result<Option<Vec<u8>>, QueryError> {
        let mut batches = Vec::new();
        let mut page_bytes = 0;
        while let Some(batch) = self.next_batch()? {
            // Together, batches take no more than they do one by one.
            let bytes = encode(&self.schema, slice::from_ref(&batch))?.len();
            if bytes > MAX_PAGE_BYTES {
                let half = batch.num_rows() / 2;
                if half == 0 {
                    return Err(QueryError::RowTooLarge);
                }
                self.rest.push(batch.slice(half, batch.num_rows() - half));
                self.rest.push(batch.slice(0, half));
            } else if page_bytes + bytes > MAX_PAGE_BYTES {
                self.rest.push(batch);
                break;
            } else {
                page_bytes += bytes;
                batches.push(batch);
            }
        }
        if batches.is_empty() {
            return Ok(None);
        }
        self.encode(&batches).map(Some)
    }

    fn next_batch(&mut self) -> Result<Option<RecordBatch>, QueryError> {
        if let Some(batch) = self.rest.pop() {
            return Ok(Some(batch));
        }
        let rows = self.statement.step().map_err(failure)?;
        Ok(rows.map(RecordBatch::from))
    }

    fn encode(&self, batches: &[RecordBatch]) -> Result<Vec<u8>, QueryError> {
        let page = encode(&self.schema, batches)?;
        if page.len() > MAX_PAGE_BYTES {
            return Err(QueryError::RowTooLarge);
        }
        Ok(page)
    }
}

fn encode(schema: &SchemaRef, batches: &[RecordBatch]) -> Result<Vec<u8>, QueryError> {
    StreamWriter::try_new(Vec::new(), schema)
        .and_then(|mut writer| {
            batches.iter().try_for_each(|batch| writer.write(batch))?;
            writer.into_inner()
        })
        .map_err(|_| QueryError::StatementFailed)
}

/// Says which limit a statement passed, if any. The engine's message can name a
/// path or repeat the statement, so it goes no further.
pub fn failure(error: duckdb::Error) -> QueryError {
    limit_or_failure(error, |message| message.starts_with("Out of Memory Error"))
}

/// Does the same as [`failure`] for an error of an appender. Its message does
/// not name the kind of the error, but one about a limit advises to raise the
/// memory limit.
pub fn append_failure(error: duckdb::Error) -> QueryError {
    limit_or_failure(error, |message| message.contains("SET memory_limit"))
}

fn limit_or_failure(error: duckdb::Error, is_about_limit: impl Fn(&str) -> bool) -> QueryError {
    match error {
        duckdb::Error::DuckDBFailure(_, Some(message)) if is_about_limit(&message) => {
            if message.contains("max_temp_directory_size") {
                QueryError::ScratchLimit
            } else {
                QueryError::MemoryLimit
            }
        }
        _ => QueryError::StatementFailed,
    }
}

/// The full name reaches the engine's own list even when a query creates
/// something with the same short name.
const SETTINGS: &str = "SELECT name, value FROM system.main.duckdb_settings()";

const LOADED_EXTENSIONS: &str = "SELECT string_agg(extension_name, ' ' ORDER BY extension_name)
     FROM duckdb_extensions() WHERE loaded";

/// Every extension in the kit. A build that links any other `DuckDB` differs.
const EXPECTED_EXTENSIONS: &str = "core_functions icu json parquet spatial";

fn configured(scratch: &Path, limits: Limits) -> duckdb::Result<Config> {
    Config::default()
        .enable_autoload_extension(false)?
        .with("allow_community_extensions", "false")?
        .with("allow_persistent_secrets", "false")?
        .with("temp_directory", scratch.to_string_lossy())?
        .with("memory_limit", format!("{}B", limits.memory_bytes))?
        .threads(limits.threads.into())
}

/// Quotes `text` as a string of a SQL statement.
pub fn literal(text: &str) -> String {
    format!("'{}'", text.replace('\'', "''"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_row_that_an_appender_refuses_for_another_reason_passes_no_limit() {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch("CREATE TABLE filled (id BIGINT NOT NULL)")
            .unwrap();
        let mut appender = connection.appender("filled").unwrap();

        let result = appender
            .append_row([None::<i64>])
            .and_then(|()| appender.flush());

        assert_eq!(
            result.map_err(append_failure),
            Err(QueryError::StatementFailed)
        );
    }
}

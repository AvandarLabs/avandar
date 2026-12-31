//! One in-memory `DuckDB` database with locked access and limits, and a check
//! that its listed settings are still what they were at the start.

use std::path::{Path, PathBuf};

use avandar_query::{Limits, MAX_TEXT_BYTES, QueryError};
use duckdb::{Config, Connection, arrow::datatypes::DataType, types::ValueRef};

pub struct Engine {
    connection: Connection,
    /// The settings when the session started.
    settings: Vec<Setting>,
}

/// A setting's name, and its value if it has one.
type Setting = (String, Option<String>);

impl Engine {
    /// Opens a database that can read `files`, spill to `scratch` and reach
    /// nothing else.
    pub fn open(files: &[PathBuf], scratch: &Path, limits: Limits) -> Result<Self, QueryError> {
        let connection = configured(scratch, limits)
            .and_then(Connection::open_in_memory_with_flags)
            .map_err(|_| QueryError::EngineUnavailable)?;
        let mut engine = Self {
            connection,
            settings: Vec::new(),
        };
        // Listing extensions reads their folder, which the lock forbids.
        let extensions = engine
            .run(LOADED_EXTENSIONS)
            .map_err(|_| QueryError::EngineUnavailable)?;
        if extensions.as_deref() != Some(EXPECTED_EXTENSIONS) {
            return Err(QueryError::EngineUnavailable);
        }
        engine
            .lock(files, limits)
            .map_err(|_| QueryError::EngineUnavailable)?;
        engine.settings = engine.read_settings()?;
        Ok(engine)
    }

    fn lock(&self, files: &[PathBuf], limits: Limits) -> duckdb::Result<()> {
        let files: Vec<_> = files.iter().map(|file| literal(file)).collect();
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

    /// Runs SQL and returns the first value of its first row when that value is
    /// text.
    pub fn run(&self, sql: &str) -> Result<Option<String>, QueryError> {
        // The engine's message can name a path or repeat the statement, so it
        // goes no further.
        let failed = |_: duckdb::Error| QueryError::StatementFailed;
        let mut statement = self.connection.prepare(sql).map_err(failed)?;
        let mut rows = statement.query([]).map_err(failed)?;
        let Some(row) = rows.next().map_err(failed)? else {
            return Ok(None);
        };
        // Reading a value panics for a type that the binding does not support,
        // such as a time in nanoseconds, so look at the type first.
        let schema = row.as_ref().schema();
        let first_type = schema.fields().first().map(|column| column.data_type());
        if !matches!(first_type, Some(DataType::Utf8 | DataType::LargeUtf8)) {
            return Ok(None);
        }
        let Ok(ValueRef::Text(value)) = row.get_ref(0) else {
            return Ok(None);
        };
        if value.len() > MAX_TEXT_BYTES {
            return Err(QueryError::ValueTooLarge);
        }
        Ok(Some(String::from_utf8_lossy(value).into_owned()))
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

fn literal(path: &Path) -> String {
    format!("'{}'", path.to_string_lossy().replace('\'', "''"))
}

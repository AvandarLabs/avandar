//! Proves that a chosen file becomes a new Parquet file, that no other file is
//! read for it, and that nothing stays behind when an import does not succeed.

#[path = "../common/mod.rs"]
mod common;
mod csv;
mod csv_quotes;
mod csv_rows;
mod helper;
mod jobs;
#[cfg(target_os = "macos")]
mod memory_use;
mod parquet;
mod samples;
mod sources;
mod workbook;
mod workbook_files;
mod workbook_refusals;
mod workbook_steps;

use std::{
    fs,
    io::Read,
    iter,
    ops::Deref,
    path::{Path, PathBuf},
    sync::Arc,
    thread,
};

use arrow::{
    array::{AsArray, RecordBatch},
    datatypes::{DataType, Int64Type, TimeUnit},
};
use avandar_query::{
    Broker, CsvOptions, Details, FileHandle, HelperProgram, ImportError, ImportJob, ImportOptions,
    ImportStep, Importer, Limits, Preview, QueryError, SourceFormat, StagedDataset,
    WorkbookOptions, wire::ImportAction,
};
use common::{batches, scope, sql_literal_from_path, wait_until};
use helper::Helper;
use sha2::{Digest, Sha256};
use tempfile::TempDir;

const HELPER: &str = env!("CARGO_BIN_EXE_avandar-query-helper");

/// An importer with a scratch folder of its own, and a folder for files that a
/// person could choose.
struct Fixture {
    importer: Importer,
    broker: Arc<Broker>,
    root: TempDir,
}

impl Deref for Fixture {
    type Target = Importer;

    fn deref(&self) -> &Importer {
        &self.importer
    }
}

impl Fixture {
    fn with(helper: &Path, limits: Limits) -> Self {
        let root = tempfile::tempdir().unwrap();
        let broker = Broker::new(HelperProgram::new(helper).unwrap(), &scratch_in(&root)).unwrap();
        let broker = Arc::new(broker);
        fs::create_dir(root.path().join("files")).unwrap();
        Self {
            importer: Importer::new(Arc::clone(&broker)).with_limits(limits),
            broker,
            root,
        }
    }

    fn files(&self) -> PathBuf {
        fs::canonicalize(self.root.path().join("files")).unwrap()
    }

    /// Writes a file that a person could choose, in a new folder if needed.
    fn store(&self, name: &str, bytes: &[u8]) -> PathBuf {
        let path = self.files().join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, bytes).unwrap();
        path
    }

    /// Writes the result of `select` to a Parquet file. `options` follow the
    /// format, for example `, ROW_GROUP_SIZE 2048`.
    fn store_parquet(&self, name: &str, select: &str, options: &str) -> PathBuf {
        let bytes = self.parquet(&format!("COPY ({select})"), options);
        self.store(name, &bytes)
    }

    /// Runs `copy`, which starts with `COPY` or ends with it, and returns the
    /// Parquet file it writes.
    fn parquet(&self, copy: &str, options: &str) -> Vec<u8> {
        self.parquet_with(Limits::default(), copy, options)
    }

    /// Does the same as [`Fixture::parquet`] in a session with these limits.
    fn parquet_with(&self, limits: Limits, copy: &str, options: &str) -> Vec<u8> {
        let session = self.broker.open(scope("samples"), &[], limits).unwrap();
        let written = common::scratch_folder(&self.broker, session).join("sample");
        let sql = format!(
            "{copy} TO {} (FORMAT PARQUET{options})",
            sql_literal_from_path(&written)
        );
        common::run(&self.broker, session, &sql).unwrap();
        let bytes = fs::read(written).unwrap();
        self.broker.close(session);
        bytes
    }

    fn admit_parquet(&self, name: &str, select: &str) -> FileHandle {
        self.admit(&self.store_parquet(name, select, "")).unwrap()
    }

    /// The number of helpers that run for this fixture.
    #[cfg(unix)]
    fn num_helpers(&self) -> usize {
        common::own_helpers_in(self.root.path()).len()
    }

    /// Asserts that an import left nothing: no helper, no scratch folder.
    fn assert_nothing_left(&self) {
        assert!(scratch_is_empty(self), "a scratch folder stayed");
        #[cfg(unix)]
        assert_eq!(self.num_helpers(), 0, "a helper still runs");
    }
}

/// The engine can take a folder with such a name for a column of the files
/// below it.
fn scratch_in(root: &TempDir) -> PathBuf {
    root.path().join("country=KE").join("scratch")
}

fn importer() -> Fixture {
    importer_with(Limits::for_import())
}

fn importer_with(limits: Limits) -> Fixture {
    Fixture::with(HELPER.as_ref(), limits)
}

fn scratch_is_empty(importer: &Fixture) -> bool {
    scratch_folders(importer).is_empty()
}

fn scratch_folders(importer: &Fixture) -> Vec<PathBuf> {
    let entries = fs::read_dir(scratch_in(&importer.root)).unwrap();
    entries.map(|entry| entry.unwrap().path()).collect()
}

/// Parquet with one row and the column `id`.
fn sample_parquet(importer: &Fixture) -> PathBuf {
    importer.store_parquet("sample.parquet", "SELECT 7::BIGINT AS id", "")
}

/// A table with so many columns that the engine has no room for all its rows when
/// it writes them together.
const WIDE_ROWS: usize = 4_200;
const WIDE_COLUMNS: usize = 700;

/// The cells of a row of the wide table. Texts that repeat take the most memory,
/// because the engine first collects the different ones of each column.
fn wide_row(row: usize) -> impl Iterator<Item = String> {
    (0..WIDE_COLUMNS).map(move |column| format!("text {}", (row + column) % 600))
}

/// How many long texts a table has in the tests of its memory, and their length.
/// The engine has no room for all of them, and none for a whole group of rows.
const LONG_TEXTS: u64 = 6_000;
const LONG_TEXT_BYTES: usize = 16_000;

/// Limits that [`LONG_TEXTS`] fit only when they are written in small parts.
fn limits_for_long_texts() -> Limits {
    Limits {
        memory_bytes: 224 * 1024 * 1024,
        ..Limits::for_import()
    }
}

/// Rows that take long to import and stay large when compressed.
fn large_parquet(importer: &Fixture) -> FileHandle {
    importer.admit_parquet(
        "large.parquet",
        "SELECT i, md5(i::VARCHAR) || md5((i + 1)::VARCHAR) AS label \
         FROM range(4000000) numbers(i)",
    )
}

fn convert(importer: &Importer, file: FileHandle) -> Result<StagedDataset, ImportError> {
    convert_with(importer, file, &ImportJob::default())
}

fn convert_with(
    importer: &Importer,
    file: FileHandle,
    job: &ImportJob,
) -> Result<StagedDataset, ImportError> {
    importer.convert(scope("a"), file, &options_for(importer, file), job)
}

fn inspect(importer: &Importer, file: FileHandle) -> Result<Preview, ImportError> {
    importer.inspect(
        scope("a"),
        file,
        &options_for(importer, file),
        &ImportJob::default(),
    )
}

/// The options that leave everything to the importer.
fn options_for(importer: &Importer, file: FileHandle) -> ImportOptions {
    match importer.source(file).map(|source| source.format) {
        Ok(SourceFormat::Csv) => ImportOptions::Csv(CsvOptions::default()),
        Ok(SourceFormat::Workbook) => ImportOptions::Workbook(WorkbookOptions::default()),
        Ok(SourceFormat::Parquet) | Err(_) => ImportOptions::Parquet,
    }
}

/// Both ways to read a file, without what they return.
fn both(importer: &Importer, file: FileHandle) -> [Result<(), ImportError>; 2] {
    [
        inspect(importer, file).map(drop),
        convert(importer, file).map(drop),
    ]
}

fn columns(columns: &[avandar_query::Column]) -> Vec<(&str, &str)> {
    columns
        .iter()
        .map(|column| (column.name.as_str(), column.data_type.as_str()))
        .collect()
}

#[cfg(unix)]
fn names(staged: &StagedDataset) -> Vec<&str> {
    columns(staged.columns())
        .into_iter()
        .map(|(name, _)| name)
        .collect()
}

fn bytes_of(staged: &StagedDataset) -> Vec<u8> {
    let mut bytes = Vec::new();
    staged.reader().unwrap().read_to_end(&mut bytes).unwrap();
    bytes
}

/// The first text value that `select` returns for the staged file, which it
/// calls `staged`.
fn query_staged(importer: &Fixture, staged: &StagedDataset, select: &str) -> Option<String> {
    common::first_text(read_staged(importer, staged, select))
}

/// How many rows of the staged file stand where the number at the start of their
/// `column` says, counted from 0.
fn num_in_place(importer: &Fixture, staged: &StagedDataset, column: &str) -> u64 {
    let select = format!(
        "SELECT count(*) FILTER (split_part(numbered::VARCHAR, ' ', 1) = place::VARCHAR)::VARCHAR \
         FROM (SELECT {column} AS numbered, row_number() OVER () - 1 AS place FROM staged)"
    );
    let num_rows = query_staged(importer, staged, &select).unwrap();
    num_rows.parse().unwrap()
}

/// Everything that `select` returns for the staged file, which it calls
/// `staged`.
fn read_staged(importer: &Fixture, staged: &StagedDataset, select: &str) -> Vec<RecordBatch> {
    let published = importer.store("published.blob", &bytes_of(staged));
    let file = common::approve(&published);
    let session = importer
        .broker
        .open(scope("a"), &[file], Limits::default())
        .unwrap();
    let sql = format!(
        "WITH staged AS (SELECT * FROM read_parquet({})) {select}",
        sql_literal_from_path(&published)
    );
    let batches = common::read(&importer.broker, session, &sql).unwrap();
    importer.broker.close(session);
    batches
}

fn preview_batches(preview: Preview) -> Vec<RecordBatch> {
    preview.rows.into_iter().flat_map(batches).collect()
}

//! Runs each import in a session of its own.

use std::{
    fmt, iter,
    path::{Path, PathBuf},
    sync::Arc,
    time::Instant,
};

use rfd::FileDialog;

use super::{
    Column, Details, FileHandle, ImportError, ImportJob, ImportOptions, ImportStep, SourceInfo,
    StagedDataset,
    sources::{self, Source, Sources},
};
use crate::{
    ArrowPage, Broker, Limits, QueryRequest, Scope, SessionId,
    broker::Scratch,
    wire::{ImportAction, ImportTask, Imported, PREVIEW_TABLE, REJECTS_TABLE},
};

/// The start of a chosen file.
pub struct Preview {
    /// Empty when the sheet of a workbook has no row to import. Its details
    /// still name the other sheets.
    pub columns: Vec<Column>,
    /// The first rows in the order of the file.
    pub rows: Vec<ArrowPage>,
    pub details: Details,
}

impl fmt::Debug for Preview {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Preview").finish_non_exhaustive()
    }
}

/// Opens the files that the person chose, and imports them.
///
/// Every import runs in a session of its own, so two at once cannot see each
/// other, and one that fails or is cancelled leaves nothing behind.
pub struct Importer {
    broker: Arc<Broker>,
    limits: Limits,
    sources: Sources,
}

impl fmt::Debug for Importer {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Importer").finish_non_exhaustive()
    }
}

impl Importer {
    /// Prepares imports with [`Limits::for_import`] in sessions of `broker`.
    #[must_use]
    pub fn new(broker: Arc<Broker>) -> Self {
        Self {
            broker,
            limits: Limits::for_import(),
            sources: Sources::default(),
        }
    }

    /// Replaces the limits of every import.
    #[must_use]
    pub const fn with_limits(mut self, limits: Limits) -> Self {
        self.limits = limits;
        self
    }

    /// Shows the system's dialog for choosing files, and returns a handle for
    /// each one. The result is empty when the person cancels.
    ///
    /// Call this only on the main thread, because macOS shows a dialog nowhere
    /// else. It returns when the person is done.
    ///
    /// # Errors
    ///
    /// Returns the error of [`Importer::admit`] for the first file that cannot
    /// be imported. None of the chosen files gets a handle then.
    ///
    /// # Panics
    ///
    /// Panics on macOS on another thread than the main one, unless the app's
    /// event loop runs.
    pub fn choose(&self) -> Result<Vec<FileHandle>, ImportError> {
        let paths = choose_paths();
        self.sources.admit_all(&paths, Instant::now())
    }

    /// Returns a handle for a file that the system handed over, for example by
    /// a drop. Never call it with a path that came from the window.
    ///
    /// A link stands for the file that it names now.
    ///
    /// # Errors
    ///
    /// Returns an error when the file is missing, locked by another program,
    /// not a regular file, not readable, or has another extension than `.csv`,
    /// `.xlsx` and `.parquet`.
    pub fn admit(&self, path: &Path) -> Result<FileHandle, ImportError> {
        self.sources.admit(path, Instant::now())
    }

    /// Returns what the window may know about a chosen file.
    ///
    /// # Errors
    ///
    /// Returns [`ImportError::HandleUnknown`] when the handle is not valid.
    pub fn source(&self, file: FileHandle) -> Result<SourceInfo, ImportError> {
        let source = self.sources.find(file, Instant::now())?;
        Ok(source.info())
    }

    /// Forgets a chosen file. An import of it that already runs goes on.
    pub fn release(&self, file: FileHandle) {
        self.sources.release(file);
    }

    /// Forgets every chosen file, for example when the person signs out.
    pub fn release_all(&self) {
        self.sources.release_all();
    }

    /// Reads the columns and the first rows of a chosen file.
    ///
    /// # Errors
    ///
    /// Returns [`ImportError::Cancelled`] when `job` was cancelled, and
    /// otherwise the reason why the file could not be read.
    pub fn inspect(
        &self,
        scope: Scope,
        file: FileHandle,
        options: &ImportOptions,
        job: &ImportJob,
    ) -> Result<Preview, ImportError> {
        self.with_source(file, options, job, |source| {
            let session = Session::open(self, scope, source, job)?;
            let imported = session.import(ImportAction::Inspect, options)?;
            let rows = if imported.columns.is_empty() {
                Vec::new()
            } else {
                session.read_table(PREVIEW_TABLE)?
            };
            Ok(Preview {
                columns: imported.columns,
                rows,
                details: imported.details,
            })
        })
    }

    /// Writes every row of a chosen file to a new Parquet file.
    ///
    /// # Errors
    ///
    /// Returns [`ImportError::Cancelled`] when `job` was cancelled, and
    /// otherwise the reason why the file could not be imported. Nothing is left
    /// of the result then.
    pub fn convert(
        &self,
        scope: Scope,
        file: FileHandle,
        options: &ImportOptions,
        job: &ImportJob,
    ) -> Result<StagedDataset, ImportError> {
        self.with_source(file, options, job, |source| {
            let session = Session::open(self, scope, source, job)?;
            let mut imported = session.import(ImportAction::Convert, options)?;
            if let Details::Csv(details) = &mut imported.details {
                details.rejected_rows = session.read_table(REJECTS_TABLE)?;
            }
            let scratch = session.hand_over_scratch()?;
            job.enter(ImportStep::Checking);
            StagedDataset::accept(scratch, imported, &self.limits, job)
        })
    }

    /// Runs `work` on a chosen file that is the same before and after it.
    fn with_source<T>(
        &self,
        file: FileHandle,
        options: &ImportOptions,
        job: &ImportJob,
        work: impl FnOnce(&Source) -> Result<T, ImportError>,
    ) -> Result<T, ImportError> {
        job.check()?;
        let source = self.sources.find(file, Instant::now())?;
        if options.format() != source.format() {
            return Err(ImportError::InvalidOptions);
        }
        source.confirm()?;
        let result = work(&source);
        // A file that changed explains an error better than the error itself.
        let confirmed = source.confirm();
        // Last, so a job that is cancelled before this returns never succeeds.
        job.check()?;
        confirmed?;
        result
    }
}

/// The session of one import. Dropping it ends the helper and deletes what it
/// wrote.
struct Session<'a> {
    broker: &'a Broker,
    id: SessionId,
    /// The name by which the helper opens the file.
    source: PathBuf,
}

impl<'a> Session<'a> {
    fn open(
        importer: &'a Importer,
        scope: Scope,
        source: &Source,
        job: &ImportJob,
    ) -> Result<Self, ImportError> {
        job.enter(ImportStep::Opening);
        let broker = &importer.broker;
        let (id, source) = broker.open_import(scope, source.path(), importer.limits, job)?;
        job.enter(ImportStep::Reading);
        Ok(Self { broker, id, source })
    }

    fn import(
        &self,
        action: ImportAction,
        options: &ImportOptions,
    ) -> Result<Imported, ImportError> {
        let task = ImportTask {
            action,
            source: self.source.clone(),
            options: options.clone(),
        };
        self.broker.import(self.id, task)
    }

    /// Reads a temporary table that the helper filled, in its order.
    fn read_table(&self, name: &str) -> Result<Vec<ArrowPage>, ImportError> {
        let sql = format!("SELECT * FROM temp.main.{name}");
        let query = self.broker.start(self.id, QueryRequest { sql })?;
        iter::from_fn(|| self.broker.next(query).transpose())
            .collect::<Result<_, _>>()
            .map_err(ImportError::from)
    }

    fn hand_over_scratch(self) -> Result<Scratch, ImportError> {
        Ok(self.broker.hand_over_scratch(self.id)?)
    }
}

impl Drop for Session<'_> {
    fn drop(&mut self) {
        self.broker.close(self.id);
    }
}

/// The dialog's own words come from the system. The filter's name is made of
/// names that are the same in every language.
fn choose_paths() -> Vec<PathBuf> {
    FileDialog::new()
        .add_filter("CSV, Excel, Parquet", &sources::extensions())
        .pick_files()
        .unwrap_or_default()
}

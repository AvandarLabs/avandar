//! One helper without a broker, so a test can cancel its run without ending it
//! and look at what an import left in its engine.

use avandar_query::{
    sandbox::Confined,
    wire::{ImportTask, Imported, Reply, Request, STAGED_FILE, receive_reply, send},
};

#[cfg(target_os = "macos")]
use libproc::libproc::pid_rusage::{RUsageInfoV4, pidrusage};

use super::*;

pub struct Helper {
    confined: Confined,
    source: PathBuf,
    scratch: TempDir,
    /// The number of the last run.
    run: u64,
}

impl Helper {
    /// Opens a session that can read `source`.
    pub fn open(source: &Path, limits: Limits) -> Self {
        let source = fs::canonicalize(source).unwrap();
        let scratch = tempfile::tempdir().unwrap();
        let files = vec![source.clone()];
        Self {
            confined: common::open_helper(scratch.path(), files, limits, Some("UTC")),
            source,
            scratch,
            run: 0,
        }
    }

    /// Starts to convert the file that this helper can read.
    pub fn start_import(&mut self) {
        self.start(ImportAction::Convert);
    }

    /// Starts an import of the file that this helper can read, which is a
    /// workbook or a Parquet file.
    pub fn start(&mut self, action: ImportAction) {
        self.run += 1;
        let is_workbook = self.source.extension().is_some_and(|name| name == "xlsx");
        let job = ImportTask {
            action,
            source: self.source.clone(),
            options: if is_workbook {
                ImportOptions::Workbook(WorkbookOptions::default())
            } else {
                ImportOptions::Parquet
            },
        };
        self.send(&Request::Import { run: self.run, job });
    }

    pub fn cancel(&mut self) {
        self.send(&Request::Cancel { run: self.run });
    }

    fn send(&mut self, request: &Request) {
        send(&mut self.confined.pipes.input, request).unwrap();
    }

    fn receive(&mut self) -> Reply {
        receive_reply(&mut self.confined.pipes.output).unwrap()
    }

    /// Waits for the end of the import. Returns what its reader says, and
    /// whether the run was cancelled. A cancelled run ends as cancelled
    /// whatever its reader does, so only the first part shows how far the
    /// reader went.
    pub fn outcome(&mut self) -> (Result<Imported, ImportError>, bool) {
        let Reply::Imported { outcome, .. } = self.receive() else {
            panic!("an import answers with what it found");
        };
        let Reply::Done { result, .. } = self.receive() else {
            panic!("the run of an import ends");
        };
        (outcome, result == Err(QueryError::Cancelled))
    }

    /// The first value of a query, which is text.
    pub fn query(&mut self, sql: &str) -> String {
        self.run += 1;
        let run = self.run;
        self.send(&Request::Start {
            run,
            sql: sql.to_owned(),
        });
        let Reply::Page { page, .. } = self.receive() else {
            panic!("a query answers with a page");
        };
        self.send(&Request::Next { run });
        assert!(matches!(self.receive(), Reply::Done { result: Ok(()), .. }));
        common::first_text(common::batches_in(&page)).unwrap()
    }

    /// The result of the last import, as a query of this helper names it.
    pub fn staged_file(&self) -> PathBuf {
        let folder = fs::canonicalize(self.scratch.path()).unwrap();
        folder.join(STAGED_FILE)
    }

    /// The names of the files in the scratch folder.
    pub fn scratch_files(&self) -> Vec<String> {
        let entries = fs::read_dir(self.scratch.path()).unwrap();
        entries
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect()
    }

    /// The most memory that the helper has used so far.
    #[cfg(target_os = "macos")]
    pub fn peak_mebibytes(&self) -> u64 {
        let [process] = common::own_helpers_in(self.scratch.path())
            .try_into()
            .unwrap();
        let usage: RUsageInfoV4 = pidrusage(process.parse().unwrap()).unwrap();
        usage.ri_lifetime_max_phys_footprint / 1024 / 1024
    }
}

//! Proves what a confined session can and cannot reach.
//!
//! Statements go straight to the engine, so nothing here depends on a check of
//! the SQL text. `Sandbox` first requires each action to work unconfined, and
//! each reader first opens an approved file, which rules out a denial that has
//! another cause. Statements that name a server have no such control, because
//! the engine is built without an HTTP client.

#[path = "../common/mod.rs"]
mod common;
mod program_access;
mod protocol;
mod sandboxed_program;
mod sessions;
mod settings;
mod spatial;

use std::{
    fs,
    io::{self, BufRead, BufReader, Write},
    net::{SocketAddr, TcpListener, TcpStream},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread,
    time::Duration,
};

use avandar_query::{
    ApprovedFile, Broker, HelperProgram, Limits, MAX_PAGE_BYTES, MAX_TEXT_BYTES, QueryError,
    SessionId,
    sandbox::{self, Access},
    wire::{Reply, Request, receive_reply, send},
};
use common::{approve, scope, sql_literal_from_path};
use sandboxed_program::Sandbox;
#[cfg(target_os = "macos")]
use sandboxed_program::only;
use tempfile::TempDir;

const HELPER: &str = env!("CARGO_BIN_EXE_avandar-query-helper");

/// A broker whose files and scratch folders sit below a folder name with a
/// space and an accented letter.
struct Fixture {
    broker: Broker,
    root: TempDir,
}

impl Fixture {
    fn new() -> Self {
        Self::with_helper("Datos de Búsqueda", |_| HELPER.into())
    }

    /// Also keeps the helper in the folder, as an installed app would.
    fn in_folder(name: &str) -> Self {
        Self::with_helper(name, |folder| {
            let helper = folder.join("helper");
            fs::copy(HELPER, &helper).unwrap();
            helper
        })
    }

    fn with_helper(name: &str, helper: impl Fn(&Path) -> PathBuf) -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join(name);
        fs::create_dir(&folder).unwrap();
        let helper = HelperProgram::new(helper(&folder)).unwrap();
        let broker = Broker::new(helper, &folder.join("scratch")).unwrap();
        Self { broker, root }
    }

    fn folder(&self) -> PathBuf {
        let mut entries = fs::read_dir(self.root.path()).unwrap();
        fs::canonicalize(entries.next().unwrap().unwrap().path()).unwrap()
    }

    /// Stores bytes the way the app stores a dataset, readable by its owner
    /// only.
    fn publish(&self, workspace: &str, name: &str, bytes: &[u8]) -> ApprovedFile {
        let folder = self
            .folder()
            .join("project/person/workspaces")
            .join(workspace);
        fs::create_dir_all(&folder).unwrap();
        let path = folder.join(name);
        fs::write(&path, bytes).unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&folder, fs::Permissions::from_mode(0o700)).unwrap();
            fs::set_permissions(&path, fs::Permissions::from_mode(0o600)).unwrap();
        }
        approve(&path)
    }

    fn publish_dataset(&self, workspace: &str, value: &str) -> ApprovedFile {
        let bytes = self.export(&format!("SELECT '{value}' AS name"), "PARQUET", "data");
        let name = format!("{}.blob", uuid::Uuid::new_v4());
        self.publish(workspace, &name, &bytes)
    }

    /// Runs `COPY` in a session of its own and returns the bytes it wrote.
    fn export(&self, select: &str, format: &str, name: &str) -> Vec<u8> {
        let session = self.open("export", &[]);
        let path = session.scratch().join(name);
        let sql = format!(
            "COPY ({select}) TO {} (FORMAT {format})",
            sql_literal_from_path(&path)
        );
        session.run(&sql).unwrap();
        fs::read(path).unwrap()
    }

    fn open(&self, workspace: &str, files: &[&ApprovedFile]) -> Session<'_> {
        self.try_open(workspace, files).unwrap()
    }

    fn try_open(
        &self,
        workspace: &str,
        files: &[&ApprovedFile],
    ) -> Result<Session<'_>, QueryError> {
        let files: Vec<_> = files.iter().copied().cloned().collect();
        let id = self
            .broker
            .open(scope(workspace), &files, Limits::default())?;
        Ok(Session {
            broker: &self.broker,
            id,
        })
    }

    fn open_with(&self, files: &[&ApprovedFile], limits: Limits) -> Session<'_> {
        let files: Vec<_> = files.iter().copied().cloned().collect();
        let id = self.broker.open(scope("a"), &files, limits).unwrap();
        Session {
            broker: &self.broker,
            id,
        }
    }

    /// Asserts that a run returns `error` and that nothing remains of its
    /// session.
    fn assert_ends_session(&self, sql: &str, error: QueryError) {
        let session = self.open("a", &[]);
        let scratch = session.scratch();
        assert!(scratch.is_dir());

        assert_eq!(session.run(sql), Err(error), "{sql}");
        assert_eq!(session.run("SELECT 1"), Err(QueryError::SessionClosed));
        self.broker.close(session.id);
        assert!(!scratch.exists(), "{sql}");
    }
}

struct Session<'a> {
    broker: &'a Broker,
    id: SessionId,
}

impl Session<'_> {
    fn run(&self, sql: &str) -> Result<Option<String>, QueryError> {
        common::run(self.broker, self.id, sql)
    }

    fn text(&self, sql: &str) -> String {
        self.run(sql).unwrap().unwrap()
    }

    fn scratch(&self) -> PathBuf {
        common::scratch_folder(self.broker, self.id)
    }

    fn read(&self, file: &ApprovedFile) -> Result<Option<String>, QueryError> {
        self.run(&format!(
            "SELECT name FROM read_parquet({})",
            sql_literal_from_path(&file.path)
        ))
    }

    /// Asserts that a statement fails in the same way for a file that exists
    /// and for one that does not.
    fn assert_hidden(&self, existing: &Path, statement: impl Fn(&str) -> String) {
        let missing = existing.with_file_name("missing");
        let missing = existing
            .extension()
            .map_or_else(|| missing.clone(), |suffix| missing.with_extension(suffix));
        let outcome = self.run(&statement(&sql_literal_from_path(existing)));
        assert_eq!(outcome, Err(QueryError::StatementFailed));
        assert_eq!(
            outcome,
            self.run(&statement(&sql_literal_from_path(&missing)))
        );
    }
}

fn container_of(source: &str) -> String {
    format!(
        "<OGRVRTDataSource><OGRVRTLayer name=\"b\">\
         <SrcDataSource>{source}</SrcDataSource><SrcLayer>b</SrcLayer>\
         </OGRVRTLayer></OGRVRTDataSource>"
    )
}

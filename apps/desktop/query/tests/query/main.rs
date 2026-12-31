//! Proves that results arrive in bounded pages, that a session goes on after a
//! run that fails or is cancelled, and that it ends with its helper.

mod abandoned_helpers;
#[path = "../common/mod.rs"]
mod common;
mod limits;
#[cfg(target_os = "macos")]
mod memory_use;
#[cfg(target_os = "macos")]
mod misbehaving_helper;
mod pages;
mod scratch_limits;
mod sessions;
mod values;

#[cfg(unix)]
use std::process::{Command, Stdio};
#[cfg(target_os = "macos")]
use std::sync::atomic::{AtomicBool, Ordering};
use std::{
    fs,
    path::{Path, PathBuf},
    thread,
    time::{Duration, Instant},
};

use arrow::{
    array::{Array, ArrayRef, AsArray},
    compute::concat_batches,
    datatypes::{DataType, Decimal128Type, Int64Type, TimestampMicrosecondType},
    util::display::array_value_to_string,
};
use avandar_query::{
    ApprovedFile, ArrowPage, Broker, HelperProgram, Limits, MAX_PAGE_BYTES, MAX_WAITING,
    QueryError, QueryId, SessionId,
    sandbox::{self, Access, Confined},
    wire::{Reply, Request, receive_reply, send},
};
use common::{approve, batches, request, scope, sql_literal_from_path};
#[cfg(target_os = "macos")]
use libproc::libproc::pid_rusage::{RUsageInfoV0, pidrusage};
use tempfile::TempDir;

const HELPER: &str = env!("CARGO_BIN_EXE_avandar-query-helper");

/// A sort too large for 64 MiB of engine memory, so it writes to scratch. Tests
/// interrupt it while its data is there.
const LONG_SORT: &str = "SELECT i::VARCHAR FROM range(40000000) numbers(i) \
     ORDER BY hash(i) LIMIT 1 OFFSET 20000000";

/// Left alone, it runs far longer than any test.
const ENDLESS: &str = "SELECT count(*) FROM range(2000000000000) numbers(i) WHERE hash(i) = 0";

/// Read to its end, it is larger than any test reads.
const ENDLESS_ROWS: &str = "SELECT i FROM range(2000000000000) numbers(i)";

/// A broker with a helper program and a scratch folder of its own.
struct Fixture {
    broker: Broker,
    root: TempDir,
}

impl Fixture {
    fn new() -> Self {
        Self::with_helper(tempfile::tempdir().unwrap(), HELPER.as_ref())
    }

    fn with_helper(root: TempDir, helper: &Path) -> Self {
        let helper = HelperProgram::new(helper).unwrap();
        let broker = Broker::new(helper, &root.path().join("scratch")).unwrap();
        Self { broker, root }
    }

    fn open(&self, limits: Limits) -> Session<'_> {
        self.open_with(&[], limits)
    }

    fn open_with(&self, files: &[ApprovedFile], limits: Limits) -> Session<'_> {
        let id = self.broker.open(scope("a"), files, limits).unwrap();
        Session {
            broker: &self.broker,
            id,
        }
    }

    /// Writes a query's result to a Parquet file and approves it.
    fn publish_parquet(&self, name: &str, select: &str) -> ApprovedFile {
        let session = self.open(Limits::default());
        let written = session.scratch().join("data");
        session
            .run(&format!(
                "COPY ({select}) TO {} (FORMAT PARQUET)",
                sql_literal_from_path(&written)
            ))
            .unwrap();
        let path = fs::canonicalize(self.root.path()).unwrap().join(name);
        fs::rename(written, &path).unwrap();
        session.broker.close(session.id);
        approve(&path)
    }

    /// Writes a file with the text `stored` and approves it.
    fn store_text(&self) -> ApprovedFile {
        let path = fs::canonicalize(self.root.path()).unwrap().join("text");
        fs::write(&path, "stored").unwrap();
        approve(&path)
    }
}

/// Ends the helper that runs in `scratch` the way a crash would.
#[cfg(unix)]
fn crash_helper_in(scratch: &Path) {
    let helpers = helpers_in(scratch);
    assert_eq!(helpers.len(), 1);
    let killed = Command::new("/bin/kill")
        .args(["-KILL", &helpers[0]])
        .status();
    assert!(killed.unwrap().success());
}

/// The process IDs of the helpers that run in `folder` or below it. Each runs in
/// its scratch folder.
#[cfg(unix)]
fn helpers_in(folder: &Path) -> Vec<String> {
    let folder = fs::canonicalize(folder).unwrap();
    let user = nix::unistd::Uid::current().to_string();
    let listing = Command::new("/usr/sbin/lsof")
        .args(["-w", "-a", "-u", &user, "-d", "cwd", "-Fpn"])
        .output()
        .unwrap();
    let listing = String::from_utf8_lossy(&listing.stdout).into_owned();
    let mut helpers = Vec::new();
    let mut process = "";
    listing.lines().for_each(|line| {
        if let Some(id) = line.strip_prefix('p') {
            process = id;
        } else if let Some(path) = line.strip_prefix('n')
            && Path::new(path).starts_with(&folder)
        {
            helpers.push(process.to_owned());
        }
    });
    helpers
}

#[derive(Clone, Copy)]
struct Session<'a> {
    broker: &'a Broker,
    id: SessionId,
}

impl Session<'_> {
    fn start(&self, sql: &str) -> QueryId {
        self.broker.start(self.id, request(sql)).unwrap()
    }

    fn run(&self, sql: &str) -> Result<Option<String>, QueryError> {
        common::run(self.broker, self.id, sql)
    }

    fn next(&self, query: QueryId) -> Result<Option<ArrowPage>, QueryError> {
        self.broker.next(query)
    }

    fn cancel(&self, query: QueryId) {
        self.broker.cancel(query).unwrap();
    }

    fn pages(&self, sql: &str) -> Vec<ArrowPage> {
        let query = self.start(sql);
        std::iter::from_fn(|| self.next(query).unwrap()).collect()
    }

    /// Asserts that the session still works after `before`.
    fn assert_open(&self, before: &str) {
        assert_eq!(
            self.run("SELECT 'open'"),
            Ok(Some("open".into())),
            "{before}"
        );
    }

    /// Waits for the session to close on its own. It gives up before the default
    /// run time limit, so that limit is not what closed it.
    fn wait_until_closed(&self) {
        wait_until("the session stayed open", || {
            self.broker.scope(self.id) == Err(QueryError::SessionClosed)
        });
    }

    fn assert_closed(&self) {
        let started = self.broker.start(self.id, request("SELECT 1"));
        assert_eq!(started, Err(QueryError::SessionClosed));
        assert_eq!(self.broker.scope(self.id), Err(QueryError::SessionClosed));
    }

    fn scratch(&self) -> PathBuf {
        common::scratch_folder(self.broker, self.id)
    }

    /// Reads a result to its end and returns how it ended.
    fn outcome(&self, query: QueryId) -> Result<(), QueryError> {
        while self.next(query)?.is_some() {}
        Ok(())
    }
}

/// Default limits, except for the engine's memory in mebibytes.
fn memory(mebibytes: u64) -> Limits {
    Limits {
        memory_bytes: mebibytes * 1024 * 1024,
        ..Limits::default()
    }
}

/// Default limits, except for the time a run may take.
fn run_time(run_time: Duration) -> Limits {
    Limits {
        run_time,
        ..Limits::default()
    }
}

/// Runs `sql` in `session`, which can read `file`, and lets another query wait
/// behind it. `end` then makes the helper end.
///
/// Asserts that this ends one session and no other: the running query returns
/// `error`, the waiting one never starts, and the file can still be read in a
/// session that was open before and in a new one.
fn assert_only_this_session_ends(
    fixture: &Fixture,
    session: Session<'_>,
    file: &ApprovedFile,
    sql: &str,
    error: QueryError,
    end: impl FnOnce(QueryId),
) {
    let files = std::slice::from_ref(file);
    let other = fixture.open_with(files, Limits::default());

    let running = session.start(sql);
    // A helper that ends at once can close the session before this query starts.
    let waiting = session
        .broker
        .start(session.id, request("SELECT 'waiting'"));
    end(running);

    assert_eq!(session.outcome(running), Err(error));
    let waited = waiting.and_then(|query| session.outcome(query));
    assert_eq!(waited, Err(QueryError::SessionClosed));
    session.assert_closed();
    #[cfg(unix)]
    assert_eq!(helpers_in(fixture.root.path()).len(), 1);
    let new = fixture.open_with(files, Limits::default());
    for session in [other, new] {
        let text = session.run(&format!(
            "SELECT content FROM read_text({})",
            sql_literal_from_path(&file.path)
        ));
        assert_eq!(text, Ok(Some("stored".into())));
    }
}

fn wait_until(what: &str, is_true: impl Fn() -> bool) {
    let started = Instant::now();
    while !is_true() {
        assert!(started.elapsed() < Duration::from_secs(60), "{what}");
        thread::sleep(Duration::from_millis(5));
    }
}

/// Waits until a session that has ended has deleted what it wrote.
fn wait_until_deleted(path: &Path) {
    wait_until("the files of the session stayed", || !path.exists());
}

fn holds_spilled_data(scratch: &Path) -> bool {
    fs::read_dir(scratch).is_ok_and(|mut entries| entries.next().is_some())
}

/// Starts a helper that works in `scratch` and opens its session, so a test can
/// take the place of the broker.
fn open_helper(scratch: &TempDir, limits: Limits, time_zone: Option<&str>) -> Confined {
    let access = Access {
        files: Vec::new(),
        scratch: fs::canonicalize(scratch.path()).unwrap(),
    };
    let program = HelperProgram::new(HELPER).unwrap();
    let mut helper = sandbox::launch(&program, &[], &access, limits.helper_memory_bytes).unwrap();
    let open = Request::Open {
        files: access.files,
        scratch: access.scratch,
        limits,
        time_zone: time_zone.map(str::to_owned),
    };
    send(&mut helper.pipes.input, &open).unwrap();
    let opened = receive_reply(&mut helper.pipes.output);
    assert!(matches!(opened, Ok(Reply::Ready)));
    helper
}

//! Proves that results arrive in bounded pages and that a run which is
//! cancelled, fails or passes a limit leaves the next one unaffected.

mod common;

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
    sandbox::{self, Access},
    wire::{Reply, Request, receive_reply, send},
};
use common::{approve, batches, quoted, request, scope};
#[cfg(target_os = "macos")]
use libproc::libproc::pid_rusage::{RUsageInfoV0, pidrusage};
use tempfile::TempDir;

const HELPER: &str = env!("CARGO_BIN_EXE_avandar-query-helper");

/// Sorts 40 million rows, which takes seconds and writes hundreds of mebibytes
/// to scratch when the engine has 64 MiB of memory.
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
                quoted(&written)
            ))
            .unwrap();
        let path = fs::canonicalize(self.root.path()).unwrap().join(name);
        fs::rename(written, &path).unwrap();
        session.broker.close(session.id);
        approve(&path)
    }

    /// Ends every helper of this broker the way a crash would.
    #[cfg(unix)]
    fn crash_helpers(&self) {
        for helper in helpers_in(self.root.path()) {
            let killed = Command::new("/bin/kill").args(["-KILL", &helper]).status();
            assert!(killed.unwrap().success());
        }
    }
}

/// The process IDs of the helpers whose scratch folders are in `folder`, which
/// are the folders they run in.
#[cfg(unix)]
fn helpers_in(folder: &Path) -> Vec<String> {
    let folder = folder.file_name().unwrap().to_str().unwrap();
    let user = nix::unistd::Uid::current().to_string();
    let listing = Command::new("/usr/sbin/lsof")
        .args(["-w", "-a", "-u", &user, "-d", "cwd", "-Fpn"])
        .output()
        .unwrap();
    let listing = String::from_utf8_lossy(&listing.stdout).into_owned();
    let mut helpers = Vec::new();
    let mut process = "";
    for line in listing.lines() {
        if let Some(id) = line.strip_prefix('p') {
            process = id;
        } else if line.starts_with('n') && line.contains(&format!("/{folder}/scratch/")) {
            helpers.push(process.to_owned());
        }
    }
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

    fn assert_closed(&self) {
        let started = self.broker.start(self.id, request("SELECT 1"));
        assert_eq!(started, Err(QueryError::SessionClosed));
        assert_eq!(self.broker.scope(self.id), Err(QueryError::SessionClosed));
    }

    fn scratch(&self) -> PathBuf {
        let folder = self.run("SELECT current_setting('temp_directory')");
        folder.unwrap().unwrap().into()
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

fn wait_until(what: &str, is_true: impl Fn() -> bool) {
    let started = Instant::now();
    while !is_true() {
        assert!(started.elapsed() < Duration::from_secs(60), "{what}");
        thread::sleep(Duration::from_millis(5));
    }
}

fn holds_spilled_data(scratch: &Path) -> bool {
    fs::read_dir(scratch).is_ok_and(|mut entries| entries.next().is_some())
}

#[derive(Debug, PartialEq)]
enum Event {
    Cancelled,
    Drained,
    Started,
}

/// Cancels a sort that has data in scratch, then starts a query that counts
/// what is still there.
fn cancel_then_start() -> Vec<Event> {
    let fixture = Fixture::new();
    let session = fixture.open(memory(64));
    let scratch = session.scratch();
    let mut events = Vec::new();

    let first = session.start(LONG_SORT);
    wait_until("the sort never used its scratch folder", || {
        holds_spilled_data(&scratch)
    });
    session.cancel(first);
    let second = session.start("SELECT count(*)::VARCHAR FROM duckdb_temporary_files()");
    if session.outcome(first) == Err(QueryError::Cancelled) {
        events.push(Event::Cancelled);
    }
    let page = session.next(second).unwrap().unwrap();
    if common::first_text(batches(page)).as_deref() == Some("0") {
        events.push(Event::Drained);
    }
    events.push(Event::Started);
    events
}

#[test]
fn cancellation_completes_before_reuse() {
    assert_eq!(
        cancel_then_start(),
        [Event::Cancelled, Event::Drained, Event::Started]
    );
}

#[cfg(unix)]
#[test]
fn helper_death_affects_only_the_current_job() {
    let fixture = Fixture::new();
    let session = fixture.open(memory(64));
    let scratch = session.scratch();

    let current = session.start(LONG_SORT);
    let waiting = session.start("SELECT 'waiting'");
    wait_until("the sort never used its scratch folder", || {
        holds_spilled_data(&scratch)
    });
    fixture.crash_helpers();

    assert_eq!(session.outcome(current), Err(QueryError::HelperStopped));
    assert_eq!(session.outcome(waiting), Ok(()));
    assert_eq!(session.run("SELECT 'next'"), Ok(Some("next".into())));
    assert!(!scratch.exists(), "the crashed helper's files stayed");
}

#[test]
fn a_query_that_was_cancelled_while_it_waited_never_runs() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    let written = session.scratch().join("written");

    let current = session.start(ENDLESS);
    let waiting = session.start(&format!("COPY (SELECT 1) TO {}", quoted(&written)));
    session.cancel(waiting);
    session.cancel(current);

    assert_eq!(session.next(waiting), Err(QueryError::Cancelled));
    assert_eq!(session.next(current), Err(QueryError::Cancelled));
    session.assert_open("a cancelled queue");
    assert!(!written.exists());
}

/// The engine drops an interrupt that arrives between two statements, so this
/// cancels at many different moments.
#[test]
fn a_query_can_be_cancelled_at_any_moment() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    let several = format!("{}{ENDLESS}", "SELECT 1; ".repeat(200));
    session
        .run("CREATE TABLE kept AS SELECT 'kept' AS name")
        .unwrap();

    for delay in 0..40 {
        let query = session.start(&several);
        thread::sleep(Duration::from_micros(delay * 250));
        session.cancel(query);
        assert_eq!(session.next(query), Err(QueryError::Cancelled));
        assert_eq!(session.next(query), Err(QueryError::QueryClosed));
        // A helper that did not stop the query in time would be replaced, and
        // the table with it.
        let kept = session.run("SELECT name FROM kept");
        assert_eq!(kept, Ok(Some("kept".into())), "{delay}");
    }
}

#[test]
fn cancelling_answers_a_caller_that_waits_for_a_page() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    let query = session.start(ENDLESS);

    thread::scope(|threads| {
        let waiting = threads.spawn(|| session.next(query));
        thread::sleep(Duration::from_millis(100));
        session.cancel(query);
        assert_eq!(waiting.join().unwrap(), Err(QueryError::Cancelled));
    });
}

#[test]
fn a_result_that_is_cancelled_between_pages_returns_no_more_of_them() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    let query = session.start(ENDLESS_ROWS);
    assert!(session.next(query).unwrap().is_some());

    session.cancel(query);

    assert_eq!(session.next(query), Err(QueryError::Cancelled));
    session.assert_open("a cancel between pages");
    session.cancel(query);
    assert_eq!(session.next(query), Err(QueryError::QueryClosed));
}

#[test]
fn a_change_is_reported_after_the_last_page() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    let query = session.start("CALL enable_logging(); SELECT i FROM range(1000000) numbers(i)");

    let first = session.next(query).unwrap().unwrap();
    let second = session.next(query).unwrap().unwrap();
    assert_ne!(first, second);
    assert_eq!(session.next(query), Err(QueryError::SettingsChanged));

    session.assert_closed();
}

#[test]
fn a_cancelled_run_with_a_change_closes_the_session() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    let scratch = session.scratch();
    let query = session.start(&format!("CALL enable_logging(); {ENDLESS_ROWS}"));
    assert!(session.next(query).unwrap().is_some());

    session.cancel(query);

    wait_until("the session stayed open", || {
        session.broker.scope(session.id) == Err(QueryError::SessionClosed)
    });
    assert_eq!(session.next(query), Err(QueryError::Cancelled));
    session.assert_closed();
    assert!(!scratch.exists());
}

#[test]
fn a_run_without_a_change_can_be_followed_by_another() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    session
        .run("CREATE TABLE kept AS SELECT 'kept' AS name")
        .unwrap();

    let cancelled = session.start(ENDLESS_ROWS);
    session.cancel(cancelled);

    // The same database is still there, so the helper was not replaced.
    assert_eq!(
        session.run("SELECT name FROM kept"),
        Ok(Some("kept".into()))
    );
    assert_eq!(
        session.run("SELECT name FROM kept"),
        Ok(Some("kept".into()))
    );
}

#[test]
fn a_run_that_fills_the_scratch_folder_returns_the_scratch_limit() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits {
        scratch_bytes: 1024 * 1024,
        ..Limits::default()
    });
    let logged = |rows: u64| {
        let log = session.scratch().join("log");
        let sql = format!(
            "COPY (SELECT md5(i::VARCHAR) FROM range({rows}) numbers(i)) TO {} (FORMAT CSV)",
            quoted(&log)
        );
        (log, session.outcome(session.start(&sql)))
    };

    let (log, small) = logged(1000);
    assert_eq!(small, Ok(()));
    assert!(log.exists());

    // Left alone, this writes 33 GB.
    let (log, large) = logged(1_000_000_000);
    assert_eq!(large, Err(QueryError::ScratchLimit));
    assert!(!log.exists());

    // This one is over before the folder is measured for the first time.
    let (log, quick) = logged(40_000);
    assert_eq!(quick, Err(QueryError::ScratchLimit));
    assert!(!log.exists());
    session.assert_open("a full scratch folder");
}

#[test]
fn a_run_that_writes_a_long_log_to_scratch_returns_the_scratch_limit() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits {
        scratch_bytes: 1024 * 1024,
        ..Limits::default()
    });
    let log = session.scratch().join("log");

    // Left alone, this logs 100 GB.
    let outcome = session.outcome(session.start(&format!(
        "CALL enable_logging(storage = 'file', storage_path = {}); \
         SELECT count(write_log(repeat('x', 1000))) FROM range(100000000)",
        quoted(&log)
    )));

    assert_eq!(outcome, Err(QueryError::ScratchLimit));
    assert!(!log.exists());
    session.assert_open("a long log");
}

#[test]
fn a_query_that_needs_too_much_memory_returns_the_memory_limit() {
    let fixture = Fixture::new();
    let session = fixture.open(memory(64));

    let outcome = session.run("SELECT list(md5(i::VARCHAR)) FROM range(20000000) numbers(i)");

    assert_eq!(outcome, Err(QueryError::MemoryLimit));
    // The words of a limit in a query's own error do not count.
    assert_eq!(
        session.run("SELECT error('Out of Memory Error: max_temp_directory_size')"),
        Err(QueryError::StatementFailed)
    );
}

#[cfg(unix)]
#[test]
fn a_run_whose_helper_passes_its_memory_limit_returns_the_memory_limit() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits {
        helper_memory_bytes: 300 * 1024 * 1024,
        ..memory(64)
    });

    // The first result takes about 1 GiB.
    let outcome = session.run("SELECT repeat('x', 1000) FROM range(1000000); SELECT 1");

    assert_eq!(outcome, Err(QueryError::MemoryLimit));
    assert!(helpers_in(fixture.root.path()).is_empty());
}

#[test]
fn several_small_reads_in_one_run_stay_within_the_limits() {
    let fixture = Fixture::new();
    let file = fixture.publish_parquet(
        "rows.blob",
        "SELECT i, md5(i::VARCHAR) AS label FROM range(200000) numbers(i)",
    );
    let session = fixture.open_with(std::slice::from_ref(&file), Limits::default());
    let read = format!("SELECT * FROM read_parquet({}); ", quoted(&file.path));

    let last = session.run(&format!("{}SELECT 'last'", read.repeat(5)));

    assert_eq!(last, Ok(Some("last".into())));
}

#[test]
fn a_session_needs_a_helper_limit_above_the_memory_of_its_engine() {
    let fixture = Fixture::new();
    let opened = |helper_memory_bytes| {
        let limits = Limits {
            helper_memory_bytes,
            ..Limits::default()
        };
        fixture.broker.open(scope("a"), &[], limits).map(drop)
    };
    let engine_bytes = Limits::default().memory_bytes;

    assert_eq!(opened(engine_bytes), Err(QueryError::InvalidLimits));
    assert_eq!(opened(engine_bytes + 1), Ok(()));
}

#[test]
fn a_run_that_takes_too_long_returns_the_time_limit() {
    let fixture = Fixture::new();
    let session = fixture.open(run_time(Duration::from_millis(500)));

    let started = Instant::now();
    assert_eq!(
        session.outcome(session.start(ENDLESS)),
        Err(QueryError::TimeLimit)
    );
    assert!(started.elapsed() >= Duration::from_millis(500));

    session.assert_open("a time limit");
}

#[test]
fn a_result_that_nobody_reads_does_not_hold_up_the_session_for_ever() {
    let fixture = Fixture::new();
    let session = fixture.open(run_time(Duration::from_secs(1)));

    let unread = session.start(ENDLESS_ROWS);
    session.assert_open("an unread result");

    assert_eq!(session.next(unread), Err(QueryError::TimeLimit));
}

#[test]
fn a_session_lets_only_so_many_queries_wait() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    let current = session.start(ENDLESS);

    let waiting: [QueryId; MAX_WAITING] =
        std::array::from_fn(|number| session.start(&format!("SELECT '{number}'")));
    let refused = session.broker.start(session.id, request("SELECT 1"));
    session.cancel(current);

    assert_eq!(refused, Err(QueryError::TooManyWaiting));
    for (number, query) in waiting.into_iter().enumerate() {
        let page = session.next(query).unwrap().unwrap();
        assert_eq!(common::first_text(batches(page)), Some(number.to_string()));
        assert_eq!(session.next(query), Ok(None));
    }
}

/// Reads one column of a whole result.
fn column(pages: Vec<ArrowPage>) -> ArrayRef {
    let batches: Vec<_> = pages.into_iter().flat_map(batches).collect();
    let all = concat_batches(&batches[0].schema(), &batches).unwrap();
    all.column(0).clone()
}

fn page_sizes(pages: &[ArrowPage]) -> Vec<usize> {
    let sizes = pages.iter().map(|page| page.clone().into_bytes().len());
    sizes.collect()
}

#[test]
fn a_large_result_arrives_whole_and_in_order_in_pages_of_limited_size() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());

    let pages = session.pages("SELECT i FROM range(2000000) numbers(i)");

    let sizes = page_sizes(&pages);
    assert!(
        sizes.iter().all(|size| *size <= MAX_PAGE_BYTES),
        "{sizes:?}"
    );
    // Every page but the last is nearly full.
    assert!(sizes.len() <= 5, "{sizes:?}");
    let rows = column(pages);
    let rows = rows.as_primitive::<Int64Type>().values();
    assert!(rows.iter().copied().eq(0..2_000_000));
}

#[test]
fn rows_too_wide_for_one_page_together_are_divided() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());

    // The engine returns up to 2048 rows at once, which is 60 MiB here.
    let pages = session.pages(
        "SELECT CASE WHEN i % 7 = 0 THEN NULL ELSE [repeat(chr(65 + (i % 26)::INTEGER), 30000)] \
         END FROM range(2048) numbers(i)",
    );

    let sizes = page_sizes(&pages);
    assert!(
        sizes.iter().all(|size| *size <= MAX_PAGE_BYTES),
        "{sizes:?}"
    );
    let rows = column(pages);
    assert_eq!(rows.len(), 2048);
    for (row, value) in rows.as_list::<i32>().iter().enumerate() {
        let expected = (row % 7 != 0).then(|| {
            let letter = char::from(65 + u8::try_from(row % 26).unwrap());
            letter.to_string().repeat(30_000)
        });
        let text = value.map(|items| items.as_string::<i32>().value(0).to_owned());
        assert_eq!(text, expected, "{row}");
    }
}

#[test]
fn a_result_without_rows_still_describes_its_columns() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());

    let mut pages = session.pages("SELECT 1 AS one, 'x' AS two WHERE false");

    assert_eq!(pages.len(), 1);
    let batch = batches(pages.remove(0)).remove(0);
    let schema = batch.schema();
    let names: Vec<_> = schema.fields().iter().map(|field| field.name()).collect();
    assert_eq!(names, ["one", "two"]);
    assert_eq!(batch.num_rows(), 0);
}

#[test]
fn a_result_larger_than_its_limit_ends_with_the_result_limit() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits {
        result_bytes: 10 * 1024 * 1024,
        ..Limits::default()
    });

    let query = session.start(ENDLESS_ROWS);
    assert!(session.next(query).unwrap().is_some());
    assert!(session.next(query).unwrap().is_some());
    assert_eq!(session.next(query), Err(QueryError::ResultLimit));

    session.assert_open("a result limit");
}

#[test]
fn an_error_in_the_middle_of_a_result_follows_its_first_pages() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    let query = session.start(
        "SELECT CASE WHEN i = 3000000 THEN error('late') ELSE i::VARCHAR END \
         FROM range(4000000) numbers(i)",
    );

    assert!(session.next(query).unwrap().is_some());
    assert_eq!(session.outcome(query), Err(QueryError::StatementFailed));
    session.assert_open("a late error");
}

#[test]
fn every_type_of_the_engine_arrives_or_fails_with_a_statement_error() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());

    let all = session.start("SELECT * FROM test_all_types()");
    assert_eq!(session.outcome(all), Ok(()));
    for sql in [
        "SELECT '12:00:00'::TIME_NS",
        "SELECT 1::BIGNUM",
        "SELECT '101'::BIT",
        "SELECT ST_Point(1, 2)",
        "SELECT []",
        "SELECT NULL",
    ] {
        assert_eq!(session.outcome(session.start(sql)), Ok(()), "{sql}");
    }
    for sql in ["", "-- a comment", "SELECT ?", "SELECT 1::VARIANT"] {
        let outcome = session.outcome(session.start(sql));
        assert_eq!(outcome, Err(QueryError::StatementFailed), "{sql}");
    }
    session.assert_open("unusual types");
}

/// The type as text, without the name of a time zone, which depends on the
/// computer.
fn type_shown(data_type: &DataType) -> String {
    match data_type {
        DataType::Timestamp(unit, Some(_)) => format!("Timestamp({unit}, with a zone)"),
        other => other.to_string(),
    }
}

/// The value as text. A decimal is its unscaled whole number, and a time with a
/// zone is its microseconds since 1970.
fn shown(value: &ArrayRef) -> String {
    match value.data_type() {
        _ if value.is_null(0) => "NULL".to_owned(),
        DataType::Decimal128(..) => value.as_primitive::<Decimal128Type>().value(0).to_string(),
        DataType::Timestamp(_, Some(_)) => value
            .as_primitive::<TimestampMicrosecondType>()
            .value(0)
            .to_string(),
        _ => array_value_to_string(value, 0).unwrap(),
    }
}

/// `DuckDB` in the browser returns these Arrow types and values for the same
/// statement. The comparison leaves out the name of a time zone.
#[test]
fn values_and_their_types_match_the_browser() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());

    let mut pages = session.pages(include_str!("fixtures/values.sql"));
    assert_eq!(pages.len(), 1);
    let row = batches(pages.remove(0)).remove(0);
    let schema = row.schema();
    let actual: Vec<_> = schema
        .fields()
        .iter()
        .zip(row.columns())
        .map(|(field, value)| {
            let data_type = type_shown(field.data_type());
            (field.name().clone(), data_type, shown(value))
        })
        .collect();

    let actual: Vec<_> = actual
        .iter()
        .map(|(name, data_type, value)| (name.as_str(), data_type.as_str(), value.as_str()))
        .collect();
    assert_eq!(actual, EXPECTED_VALUES);
}

/// Name, type and value of each column.
const EXPECTED_VALUES: &[(&str, &str, &str)] = &[
    ("nothing", "Int32", "NULL"),
    ("flag", "Boolean", "true"),
    ("negative", "Int64", "-42"),
    ("beyond_32_bits", "UInt64", "4000000000"),
    ("ratio", "Float64", "3.25"),
    ("label", "Utf8", "bundled parquet"),
    ("second_day", "Date32", "1970-01-02"),
    (
        "microseconds",
        "Timestamp(µs)",
        "1970-01-01T00:00:01.234567",
    ),
    ("amount", "Decimal128(10, 2)", "1234567"),
    ("numbers", "List(Int32, field: 'l')", "[-1, 0, 2]"),
    ("bytes", "Binary", "0001feff"),
    ("beyond_a_double", "Int64", "9007199254740993"),
    ("smallest_bigint", "Int64", "-9223372036854775808"),
    ("largest_ubigint", "UInt64", "18446744073709551615"),
    (
        "largest_hugeint",
        "Decimal128(38, 0)",
        "170141183460469231731687303715884105727",
    ),
    ("sum_of_bigint", "Decimal128(38, 0)", "9223372036854775807"),
    ("price", "Decimal128(4, 2)", "225"),
    ("balance", "Decimal128(38, 6)", "-4682896"),
    ("total", "Decimal128(38, 2)", "12345678901234567890123"),
    ("day", "Date32", "2026-01-05"),
    ("first_day", "Date32", "0001-01-01"),
    ("opens_at", "Time64(µs)", "10:00:00.500"),
    ("seen_at", "Timestamp(µs)", "2026-01-05T10:30:00"),
    (
        "seen_with_zone",
        "Timestamp(µs, with a zone)",
        "1767589200000000",
    ),
    ("seen_in_new_york", "Timestamp(µs)", "2026-07-05T06:30:00"),
    (
        "pause",
        "Interval(MonthDayNano)",
        "1 mons 2 days 3.000000000 secs",
    ),
    (
        "period",
        "Struct(\"bucket\": Date32, \"value\": Decimal128(4, 2))",
        "{bucket: 2026-01-05, value: 2.25}",
    ),
    (
        "periods",
        "List(Struct(\"bucket\": Date32, \"value\": Int32), field: 'l')",
        "[{bucket: 2026-01-05, value: 3}, {bucket: , value: }]",
    ),
    (
        "grid",
        "List(List(Int32, field: 'l'), field: 'l')",
        "[[1], [2, ], [], ]",
    ),
    (
        "prices",
        "Map(\"entries\": non-null Struct(\"key\": non-null Utf8, \"value\": Decimal128(4, 2)), unsorted)",
        "{a: 2.25, b: 0.05}",
    ),
    ("tags", "List(Utf8, field: 'l')", "[, blue, ]"),
    ("empty_text", "Utf8", ""),
    ("unicode", "Utf8", "Búsqueda 東京 🧭 e\u{301}"),
    ("status", "Dictionary(UInt8, Utf8)", "pending"),
    ("id", "Utf8", "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"),
];

/// The day on which a moment falls depends on the zone. The comparison of values
/// above leaves out the zone's name.
#[cfg(target_os = "macos")]
#[test]
fn a_session_uses_the_time_zone_of_the_computer() {
    let zone = fs::read_link("/etc/localtime").unwrap();
    let (_, zone) = zone.to_str().unwrap().split_once("zoneinfo/").unwrap();
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());

    assert_eq!(
        session.run("SELECT current_setting('TimeZone')"),
        Ok(Some(zone.to_owned()))
    );
}

#[test]
fn a_stored_file_gives_the_same_pages_after_a_restart() {
    let first = Fixture::new();
    let values = include_str!("fixtures/values.sql");
    let file = first.publish_parquet("values.blob", values);
    let rows = first.publish_parquet(
        "rows.blob",
        "SELECT i, md5(i::VARCHAR) FROM range(200000) t(i)",
    );
    let files = [file, rows];
    let read = |broker: &Fixture| {
        let session = broker.open_with(&files, Limits::default());
        files.each_ref().map(|file| {
            session.pages(&format!(
                "SELECT * FROM read_parquet({})",
                quoted(&file.path)
            ))
        })
    };
    let before = read(&first);
    assert!(before[1].len() > 1);

    let Fixture { broker, root } = first;
    drop(broker);
    #[cfg(unix)]
    assert!(helpers_in(root.path()).is_empty());
    let second = Fixture::with_helper(root, HELPER.as_ref());

    assert_eq!(read(&second), before);
}

/// What a helper used while it worked on one query.
#[cfg(target_os = "macos")]
struct Usage {
    peak_footprint_mebibytes: u64,
    peak_resident_mebibytes: u64,
    peak_scratch_mebibytes: u64,
    time: Duration,
}

/// Runs a query and measures its helper every few milliseconds.
#[cfg(target_os = "macos")]
fn measured(fixture: &Fixture, session: Session<'_>, sql: &str) -> (Option<String>, Usage) {
    let scratch = session.scratch();
    let helper = helpers_in(fixture.root.path()).remove(0);
    let helper = helper.parse().unwrap();
    let is_done = AtomicBool::new(false);
    thread::scope(|threads| {
        let watcher = threads.spawn(|| {
            let mut peaks = (0, 0, 0);
            while !is_done.load(Ordering::Relaxed) {
                let memory: RUsageInfoV0 = pidrusage(helper).unwrap();
                let files = fs::read_dir(&scratch).into_iter().flatten().flatten();
                let spilled: u64 = files
                    .filter_map(|file| file.metadata().ok())
                    .map(|metadata| metadata.len())
                    .sum();
                peaks = (
                    peaks.0.max(memory.ri_phys_footprint),
                    peaks.1.max(memory.ri_resident_size),
                    peaks.2.max(spilled),
                );
                thread::sleep(Duration::from_millis(10));
            }
            peaks
        });
        let started = Instant::now();
        let answer = session.run(sql);
        let time = started.elapsed();
        is_done.store(true, Ordering::Relaxed);
        let (footprint, resident, scratch) = watcher.join().unwrap();
        let usage = Usage {
            peak_footprint_mebibytes: footprint / 1024 / 1024,
            peak_resident_mebibytes: resident / 1024 / 1024,
            peak_scratch_mebibytes: scratch / 1024 / 1024,
            time,
        };
        (answer.unwrap(), usage)
    })
}

#[cfg(target_os = "macos")]
#[test]
fn a_file_larger_than_memory_is_sorted_and_grouped_in_bounded_memory() {
    const ROWS: u64 = 12_000_000;
    let fixture = Fixture::new();
    let file = fixture.publish_parquet(
        "large.blob",
        &format!("SELECT md5(i::VARCHAR) AS label, i FROM range({ROWS}) numbers(i)"),
    );
    // With one thread, every run takes the same steps in the same order.
    let limits = Limits {
        threads: 1,
        ..memory(256)
    };
    assert!(file.length > limits.memory_bytes, "{}", file.length);
    let rows = format!("read_parquet({})", quoted(&file.path));
    let sort = format!(
        "SELECT label FROM {rows} ORDER BY label LIMIT 1 OFFSET {}",
        ROWS / 2
    );
    let group = format!(
        "SELECT count(*) || ' ' || sum(size) FROM \
         (SELECT count(*) AS size FROM {rows} GROUP BY label)"
    );

    let roomy = fixture.open_with(
        std::slice::from_ref(&file),
        Limits {
            memory_bytes: 4 * 1024 * 1024 * 1024,
            helper_memory_bytes: 8 * 1024 * 1024 * 1024,
            ..Limits::default()
        },
    );
    let middle = roomy.run(&sort).unwrap();
    roomy.broker.close(roomy.id);
    assert!(middle.is_some());

    for (name, sql, expected) in [
        ("sort", &sort, middle),
        ("group", &group, Some(format!("{ROWS} {ROWS}"))),
    ] {
        let session = fixture.open_with(std::slice::from_ref(&file), limits);
        let (answer, usage) = measured(&fixture, session, sql);
        println!(
            "{name}: file {} MiB, engine memory {} MiB, helper {} MiB footprint and {} MiB resident, \
             {} MiB scratch, {:?}",
            file.length / 1024 / 1024,
            limits.memory_bytes / 1024 / 1024,
            usage.peak_footprint_mebibytes,
            usage.peak_resident_mebibytes,
            usage.peak_scratch_mebibytes,
            usage.time
        );
        assert_eq!(answer, expected, "{name}");
        assert!(usage.peak_scratch_mebibytes > 0, "{name}");
        assert!(usage.peak_footprint_mebibytes < 1024, "{name}");
        session.broker.close(session.id);
    }
}

/// Talks to a helper directly, as a broker that never ends an overdue run.
#[test]
fn a_helper_ends_itself_when_its_broker_lets_a_run_go_on() {
    let folder = tempfile::tempdir().unwrap();
    let access = Access {
        files: Vec::new(),
        scratch: fs::canonicalize(folder.path()).unwrap(),
    };
    let helper = HelperProgram::new(HELPER).unwrap();
    let limits = run_time(Duration::from_millis(100));
    let mut helper = sandbox::launch(&helper, &[], &access, limits.helper_memory_bytes).unwrap();
    let pipes = &mut helper.pipes;
    let open = Request::Open {
        files: access.files,
        scratch: access.scratch,
        limits,
        time_zone: None,
    };
    send(&mut pipes.input, &open).unwrap();
    assert!(matches!(receive_reply(&mut pipes.output), Ok(Reply::Ready)));
    let start = Request::Start {
        run: 1,
        sql: ENDLESS.to_owned(),
    };
    send(&mut pipes.input, &start).unwrap();

    let started = Instant::now();
    assert!(receive_reply(&mut pipes.output).is_err());
    assert!(started.elapsed() < Duration::from_secs(30));
}

/// An app that crashes cannot end its helpers itself.
#[cfg(unix)]
#[test]
fn a_helper_ends_when_its_broker_is_killed_during_a_query() {
    let root = tempfile::tempdir().unwrap();
    let mut app = Command::new(std::env::current_exe().unwrap())
        .args(["--exact", "run_until_killed", "--ignored"])
        .env(APP_FOLDER, root.path())
        .stdout(Stdio::null())
        .spawn()
        .unwrap();
    wait_until("the query never started", || {
        root.path().join("running").exists()
    });
    assert_eq!(helpers_in(root.path()).len(), 1);

    app.kill().unwrap();
    app.wait().unwrap();

    wait_until("the helper outlived its broker", || {
        helpers_in(root.path()).is_empty()
    });
}

const APP_FOLDER: &str = "APP_FOLDER";

/// Not a test of its own. The test above runs it in a separate process.
#[test]
#[ignore = "runs only inside the process that the test above kills"]
fn run_until_killed() {
    let folder = PathBuf::from(std::env::var_os(APP_FOLDER).unwrap());
    let helper = HelperProgram::new(HELPER).unwrap();
    let broker = Broker::new(helper, &folder.join("scratch")).unwrap();
    let id = broker.open(scope("a"), &[], memory(64)).unwrap();
    let session = Session {
        broker: &broker,
        id,
    };
    let started = session.scratch().join("started");
    let sql = format!("COPY (SELECT 1) TO {}; {ENDLESS}", quoted(&started));
    let query = session.start(&sql);
    wait_until("the query never started", || started.exists());
    fs::write(folder.join("running"), "").unwrap();
    let _ = session.next(query);
}

/// Proves how the broker treats a helper that does not follow the rules.
#[cfg(target_os = "macos")]
mod misbehaving_helper {
    use avandar_query::{
        MAX_TEXT_BYTES,
        wire::{MAX_MESSAGE_BYTES, send_reply},
    };

    use super::*;

    /// What a program that is not the real helper does, in order. It then ends.
    enum Step {
        /// Reads one request and ends early if the broker has gone.
        Receive,
        Send(Vec<u8>),
        /// Waits a moment and ends early if a request arrives.
        ExpectNoRequest,
        Hang,
    }

    impl Fixture {
        /// A broker whose helper takes `steps`, and takes them again whenever the
        /// broker starts it again.
        fn with_steps(steps: &[Step]) -> Self {
            let root = tempfile::tempdir().unwrap();
            let helper = build_helper(root.path(), steps);
            Self::with_helper(root, &helper)
        }

        /// Like `with_steps`, but the helper first opens a session and receives one
        /// query.
        fn after_start(steps: impl IntoIterator<Item = Step>) -> Self {
            let opened = [Step::Receive, sent(&Reply::Ready), Step::Receive];
            let steps: Vec<_> = opened.into_iter().chain(steps).collect();
            Self::with_steps(&steps)
        }
    }

    /// Builds a program that takes `steps` in place of the helper in `folder`. A
    /// helper that already runs goes on as it was.
    fn build_helper(folder: &Path, steps: &[Step]) -> PathBuf {
        let steps: String = steps
            .iter()
            .map(|step| match step {
                Step::Receive => "receive();".to_owned(),
                Step::Send(bytes) => {
                    let list: Vec<_> = bytes.iter().map(u8::to_string).collect();
                    let list = list.join(",");
                    let length = bytes.len();
                    format!("{{ unsigned char b[] = {{{list}}}; write(1, b, {length}); }}")
                }
                Step::ExpectNoRequest => "expect_no_request();".to_owned(),
                Step::Hang => "for (;;) pause();".to_owned(),
            })
            .collect();
        let source = folder.join("helper.c");
        fs::write(
            &source,
            format!(
                "#include <poll.h>\n#include <stdlib.h>\n#include <unistd.h>\n\
             static void take(unsigned char *b, unsigned n) {{\
               while (n) {{ long c = read(0, b, n); if (c <= 0) exit(1); b += c; n -= c; }} }}\
             static void receive(void) {{\
               unsigned char l[4]; take(l, 4);\
               unsigned n = l[0] | l[1] << 8 | l[2] << 16; unsigned char *b = malloc(n);\
               take(b, n); free(b); }}\
             static void expect_no_request(void) {{\
               struct pollfd p = {{0, POLLIN, 0}}; if (poll(&p, 1, 1000)) exit(1); }}\
             int main(void) {{ {steps} return 0; }}"
            ),
        )
        .unwrap();
        let architecture = if cfg!(target_arch = "aarch64") {
            "arm64"
        } else {
            "x86_64"
        };
        let built_helper = folder.join("built-helper");
        let built = Command::new("cc")
            .args(["-w", "-arch", architecture, "-o"])
            .args([&built_helper, &source])
            .status()
            .unwrap();
        assert!(built.success());
        let helper = folder.join("helper");
        fs::rename(built_helper, &helper).unwrap();
        helper
    }

    fn bytes_of(reply: &Reply) -> Vec<u8> {
        let mut bytes = Vec::new();
        send_reply(&mut bytes, reply).unwrap();
        bytes
    }

    fn sent(reply: &Reply) -> Step {
        Step::Send(bytes_of(reply))
    }

    fn page_of(run: u64, text: &str) -> Reply {
        Reply::Page {
            run,
            page: text.into(),
        }
    }

    fn text_of(page: Result<Option<ArrowPage>, QueryError>) -> Vec<u8> {
        page.unwrap().unwrap().into_bytes()
    }

    /// The start of a frame that announces `length` bytes.
    fn frame_of(length: usize) -> [u8; 4] {
        u32::try_from(length).unwrap().to_le_bytes()
    }

    #[test]
    fn the_next_query_starts_only_after_the_helper_has_cleaned_up() {
        let fixture = Fixture::after_start([
            Step::Receive,
            Step::ExpectNoRequest,
            sent(&Reply::Done {
                run: 1,
                result: Err(QueryError::Cancelled),
            }),
            Step::Receive,
            sent(&page_of(2, "second")),
            Step::Hang,
        ]);
        let session = fixture.open(Limits::default());

        let first = session.start("first");
        session.cancel(first);
        let second = session.start("second");
        let cancelled = Instant::now();
        assert_eq!(session.next(first), Err(QueryError::Cancelled));
        // The helper is still cleaning up at this point.
        assert!(cancelled.elapsed() < Duration::from_millis(900));

        assert_eq!(text_of(session.next(second)), b"second");
    }

    #[test]
    fn a_message_longer_than_its_limit_closes_the_session() {
        let page_message = {
            let mut bytes = bytes_of(&page_of(1, ""));
            // Without the empty page's own frame.
            bytes.truncate(bytes.len() - 4);
            bytes
        };
        let message = frame_of(MAX_MESSAGE_BYTES + 1).to_vec();
        let page = [page_message.as_slice(), &frame_of(MAX_PAGE_BYTES + 1)].concat();
        for announced in [message, page] {
            let fixture = Fixture::after_start([Step::Send(announced), Step::Hang]);
            let session = fixture.open(Limits::default());

            let outcome = session.outcome(session.start("query"));

            assert_eq!(outcome, Err(QueryError::HelperStopped));
            session.assert_closed();
            assert!(helpers_in(fixture.root.path()).is_empty());
        }
    }

    #[test]
    fn a_reply_that_is_out_of_order_closes_the_session() {
        let done = |run| Reply::Done {
            run,
            result: Ok(()),
        };
        for reply in [
            Reply::Ready,
            Reply::Refused(QueryError::EngineUnavailable),
            page_of(2, "of another run"),
            done(0),
            Reply::Ended {
                run: 2,
                error: QueryError::SettingsChanged,
            },
        ] {
            let fixture = Fixture::after_start([sent(&reply), Step::Hang]);
            let session = fixture.open(Limits::default());

            let outcome = session.outcome(session.start("query"));

            assert_eq!(outcome, Err(QueryError::HelperStopped));
            session.assert_closed();
        }
    }

    #[test]
    fn a_reply_that_nobody_asked_for_closes_the_session() {
        // Between two queries.
        let fixture = Fixture::with_steps(&[
            Step::Receive,
            sent(&Reply::Ready),
            Step::ExpectNoRequest,
            sent(&Reply::Ready),
            Step::Hang,
        ]);
        let session = fixture.open(Limits::default());
        wait_until("the session stayed open", || {
            session.broker.scope(session.id) == Err(QueryError::SessionClosed)
        });
        session.assert_closed();

        // A second page before anyone asks for it.
        let fixture = Fixture::after_start([
            sent(&page_of(1, "first")),
            sent(&page_of(1, "second")),
            Step::Hang,
        ]);
        let session = fixture.open(Limits::default());
        let query = session.start("query");
        wait_until("the session stayed open", || {
            session.broker.scope(session.id) == Err(QueryError::SessionClosed)
        });
        assert_eq!(session.next(query), Err(QueryError::HelperStopped));
    }

    #[test]
    fn a_reply_that_arrives_in_pieces_is_put_together() {
        let page = "a page".repeat(1000);
        let bytes = bytes_of(&page_of(1, &page));
        let (start, rest) = bytes.split_at(2);
        let (middle, end) = rest.split_at(500);
        let pieces = [start, middle, end].map(|piece| Step::Send(piece.to_vec()));
        let [start, middle, end] = pieces;
        let fixture = Fixture::after_start([
            start,
            Step::ExpectNoRequest,
            middle,
            Step::ExpectNoRequest,
            end,
            Step::Hang,
        ]);
        let session = fixture.open(Limits::default());

        let received = text_of(session.next(session.start("query")));

        assert_eq!(received, page.as_bytes());
    }

    #[test]
    fn a_helper_that_ends_in_the_middle_of_a_reply_is_replaced() {
        let bytes = bytes_of(&page_of(1, "a page"));
        let fixture = Fixture::after_start([Step::Send(bytes[..bytes.len() - 1].to_vec())]);
        let session = fixture.open(Limits::default());

        for _ in 0..2 {
            let outcome = session.outcome(session.start("query"));
            assert_eq!(outcome, Err(QueryError::HelperStopped));
        }
        assert_eq!(session.broker.scope(session.id), Ok(scope("a")));
    }

    #[test]
    fn a_replacement_that_refuses_to_start_closes_the_session() {
        // Ends a moment after it received its first query.
        let fixture = Fixture::after_start([Step::ExpectNoRequest]);
        let session = fixture.open(Limits::default());
        let refused = sent(&Reply::Refused(QueryError::EngineUnavailable));
        build_helper(fixture.root.path(), &[Step::Receive, refused, Step::Hang]);

        let [first, second, third] = ["first", "second", "third"].map(|sql| session.start(sql));

        assert_eq!(session.outcome(first), Err(QueryError::HelperStopped));
        assert_eq!(session.outcome(second), Err(QueryError::EngineUnavailable));
        assert_eq!(session.outcome(third), Err(QueryError::SessionClosed));
        session.assert_closed();
        assert!(helpers_in(fixture.root.path()).is_empty());
    }

    #[test]
    fn a_helper_that_sends_more_than_the_result_limit_is_ended() {
        let fixture = Fixture::after_start([sent(&page_of(1, "a page")), Step::Hang]);
        let session = fixture.open(Limits {
            result_bytes: 5,
            ..Limits::default()
        });

        let outcome = session.outcome(session.start("query"));

        assert_eq!(outcome, Err(QueryError::ResultLimit));
        assert!(helpers_in(fixture.root.path()).is_empty());
    }

    /// This helper reads nothing either, so a long statement never fits its pipe.
    #[test]
    fn a_helper_that_stops_responding_is_gone_before_its_query_ends() {
        let fixture = Fixture::with_steps(&[Step::Receive, sent(&Reply::Ready), Step::Hang]);
        let session = fixture.open(run_time(Duration::from_millis(500)));
        let long = " ".repeat(MAX_TEXT_BYTES);

        for _ in 0..2 {
            let query = session.start(&long);
            assert_eq!(session.next(query), Err(QueryError::TimeLimit));
            assert!(helpers_in(fixture.root.path()).is_empty());
        }
    }

    #[test]
    fn a_helper_that_ignores_a_cancel_is_replaced_before_the_next_query() {
        let fixture = Fixture::after_start([Step::Receive, Step::ExpectNoRequest, Step::Hang]);
        let session = fixture.open(run_time(Duration::from_secs(20)));
        let first_helper = helpers_in(fixture.root.path());
        let query = session.start("first");
        let started = Instant::now();
        session.cancel(query);
        let next = session.start("second");
        assert_eq!(session.next(query), Err(QueryError::Cancelled));

        wait_until("the helper was not replaced", || {
            let helpers = helpers_in(fixture.root.path());
            helpers.len() == 1 && helpers != first_helper
        });

        // Well before the first query's own time limit.
        assert!(started.elapsed() < Duration::from_secs(12));
        session.cancel(next);
    }
}

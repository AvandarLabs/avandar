//! A cancelled helper stops by itself in every step over a workbook, and one
//! that is done has nothing left of the rows but its result.

use std::{
    io::Cursor,
    time::{Duration, Instant},
};

use avandar_query::wire::STAGED_FILE;

use super::{
    workbook_files::{Archive, SHEET_END, Sheet, archive, long_texts, numbers, parts, workbook},
    *,
};

const MEBIBYTE: u64 = 1024 * 1024;

/// The rows of a sheet are written in parts, which are put together in the end.
/// A part of a table with one column has this many rows.
const PART_ROWS: u64 = 20_480;

/// How many rows the sheets with several parts have. These are more than ten
/// parts, so their names are in another order when they are sorted as text.
const NUM_ROWS: u64 = 300_000;

fn helper_with(folder: &TempDir, bytes: &[u8], limits: Limits) -> Helper {
    let path = folder.path().join("book.xlsx");
    fs::write(&path, bytes).unwrap();
    Helper::open(&path, limits)
}

fn num_parts(helper: &Helper) -> u64 {
    let files = helper.scratch_files();
    let parts = files.iter().filter(|name| name.starts_with("part"));
    parts.count() as u64
}

fn has_result(helper: &Helper) -> bool {
    helper.scratch_files().contains(&STAGED_FILE.to_owned())
}

/// Converts a file that the reader finds broken in the end, and then cancels
/// another run after half of that time. Reports whether that stopped the reader
/// before it got there. Measures again when it was done too early, because
/// other programs can slow down one run and not the next.
fn stops_halfway(helper: &mut Helper) -> bool {
    (0..10).any(|_| {
        let started = Instant::now();
        helper.start_import();
        assert_eq!(helper.outcome().0.err(), Some(ImportError::BrokenFile));
        let whole_time = started.elapsed();
        helper.start_import();
        thread::sleep(whole_time / 2);
        helper.cancel();
        match helper.outcome().0.err() {
            Some(ImportError::Engine(QueryError::Cancelled)) => true,
            Some(ImportError::BrokenFile) => false,
            other => panic!("{other:?}"),
        }
    })
}

/// This archive has no parts of a workbook, which shows only after all of it is
/// unpacked.
#[test]
fn a_cancelled_helper_stops_unpacking() {
    let folder = tempfile::tempdir().unwrap();
    let mut archive = Archive::new(Cursor::new(Vec::new()));
    archive.start("zeros");
    archive.write_zeros(512 * MEBIBYTE);
    let bytes = archive.finish().into_inner();
    let mut helper = helper_with(&folder, &bytes, Limits::for_import());

    assert!(stops_halfway(&mut helper));
}

/// This sheet breaks off at its end, and all of it is read before a row is
/// kept. Unpacking comes first and takes far less than half of the time.
#[test]
fn a_cancelled_helper_stops_looking_for_the_table() {
    let folder = tempfile::tempdir().unwrap();
    let mut parts = parts(&[numbers(60_000, 5)]);
    let sheet = &mut parts.last_mut().unwrap().1;
    sheet.truncate(sheet.len() - SHEET_END.len());
    let mut helper = helper_with(&folder, &archive(&parts), Limits::for_import());

    assert!(stops_halfway(&mut helper));
}

/// Cancels when `is_time` says so, and checks that the reader did not finish
/// and that `is_early` finds so from its error. Waits `delay` before the
/// cancel, and twice as long each time when that was the wrong moment. So it
/// finds the right one on a slow computer too.
fn assert_stops_when(
    sheet: Sheet,
    is_time: impl Fn(&Helper) -> bool,
    delay: Duration,
    is_early: impl Fn(&Helper, ImportError) -> bool,
) {
    let folder = tempfile::tempdir().unwrap();
    let bytes = workbook(&[sheet]);
    let has_stopped = (0..10).any(|attempt| {
        let mut helper = helper_with(&folder, &bytes, Limits::for_import());
        helper.start_import();
        wait_until("the import never came that far", || is_time(&helper));
        thread::sleep(delay * 2_u32.pow(attempt));
        helper.cancel();
        let (outcome, is_cancelled) = helper.outcome();
        is_cancelled && outcome.is_err_and(|error| is_early(&helper, error))
    });
    assert!(has_stopped, "no cancel stopped the reader");
}

/// The engine stops by itself while it writes a part, and says so in its own
/// way. The error here comes only from the reader, and the parts that were
/// written show how far it got.
#[test]
fn a_cancelled_helper_stops_keeping_rows() {
    assert_stops_when(
        long_texts(NUM_ROWS, 256),
        |helper| num_parts(helper) > 0,
        Duration::from_millis(5),
        |helper, error| {
            error == ImportError::Engine(QueryError::Cancelled)
                && num_parts(helper) < NUM_ROWS.div_ceil(PART_ROWS)
        },
    );
}

/// The rows of one part take more memory than the engine has here, so it has to
/// spill them. The helper itself names the limit, because no broker watches its
/// folder.
#[test]
fn rows_that_need_too_much_scratch_space_name_the_limit() {
    let folder = tempfile::tempdir().unwrap();
    let limits = Limits {
        memory_bytes: 64 * MEBIBYTE,
        threads: 1,
        scratch_bytes: 2 * MEBIBYTE,
        ..Limits::for_import()
    };
    let bytes = workbook(&[long_texts(PART_ROWS, 8 * 1024)]);
    let mut helper = helper_with(&folder, &bytes, limits);

    helper.start_import();

    assert_eq!(helper.outcome().0.err(), Some(ImportError::ScratchLimit));
}

#[test]
fn a_cancelled_helper_stops_writing_the_result() {
    let sheet = long_texts(NUM_ROWS, 256);
    assert_stops_when(sheet, has_result, Duration::from_millis(1), |_, _| true);
}

#[test]
fn a_finished_import_leaves_only_its_result() {
    let folder = tempfile::tempdir().unwrap();
    let bytes = workbook(&[long_texts(NUM_ROWS, 256)]);
    let mut helper = helper_with(&folder, &bytes, Limits::for_import());

    helper.start_import();
    wait_until("no part was written", || num_parts(&helper) > 0);

    let (outcome, _) = helper.outcome();
    assert_eq!(outcome.map(|imported| imported.rows), Ok(NUM_ROWS));
    // Each text starts with the number of its row.
    let in_place = helper.query(&format!(
        "SELECT count(*) FILTER (split_part(text, ' ', 1) = place::VARCHAR)::VARCHAR \
         FROM (SELECT text, row_number() OVER () - 1 AS place FROM read_parquet({}))",
        sql_literal_from_path(&helper.staged_file())
    ));
    assert_eq!(in_place, NUM_ROWS.to_string());
    assert_eq!(
        helper.query("SELECT count(*)::VARCHAR FROM duckdb_tables()"),
        "0"
    );
    assert_eq!(helper.scratch_files(), [STAGED_FILE]);
}

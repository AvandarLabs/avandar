//! A cancelled helper stops by itself in every step over a workbook, and one
//! that is done has nothing left of the rows but its result.

use std::{
    io::Cursor,
    time::{Duration, Instant},
};

use avandar_query::wire::STAGED_FILE;

use super::{
    workbook_files::{Archive, SHEET_END, archive, long_texts, numbers, parts, workbook},
    *,
};

const MEBIBYTE: u64 = 1024 * 1024;

/// So little that the engine has to spill the rows of these tests, and just
/// enough to write them.
fn small_engine() -> Limits {
    Limits {
        memory_bytes: 128 * MEBIBYTE,
        threads: 1,
        ..Limits::for_import()
    }
}

fn helper_with(folder: &TempDir, bytes: &[u8], limits: Limits) -> Helper {
    let path = folder.path().join("book.xlsx");
    fs::write(&path, bytes).unwrap();
    Helper::open(&path, limits)
}

fn has_spilled(helper: &Helper) -> bool {
    let files = helper.scratch_files();
    files.iter().any(|name| name.starts_with("duckdb_temp"))
}

fn has_result(helper: &Helper) -> bool {
    helper.scratch_files().contains(&STAGED_FILE.to_owned())
}

/// Converts a file that the reader finds broken in the end, and cancels after
/// `wait`. Reports whether that stopped the reader before it got there. Tries
/// again when it was done too early.
fn stops_early(helper: &mut Helper, wait: Duration) -> bool {
    (0..10).any(|_| {
        helper.start_import();
        thread::sleep(wait);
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

    assert!(stops_early(&mut helper, Duration::from_millis(20)));
}

/// This sheet breaks off at its end, and all of it is read before a row is
/// kept.
#[test]
fn a_cancelled_helper_stops_looking_for_the_table() {
    let folder = tempfile::tempdir().unwrap();
    let mut parts = parts(&[numbers(60_000, 5)]);
    let sheet = &mut parts.last_mut().unwrap().1;
    sheet.truncate(sheet.len() - SHEET_END.len());
    let mut helper = helper_with(&folder, &archive(&parts), Limits::for_import());
    let started = Instant::now();
    helper.start_import();
    assert_eq!(helper.outcome().0.err(), Some(ImportError::BrokenFile));

    // Unpacking comes first and takes far less than half of the time.
    assert!(stops_early(&mut helper, started.elapsed() / 2));
}

/// Cancels as soon as `is_time` says so, and checks that the reader did not
/// finish. Tries again when it was done before the cancel arrived.
fn assert_stops_when(limits: Limits, is_time: impl Fn(&Helper) -> bool) -> Helper {
    let folder = tempfile::tempdir().unwrap();
    let bytes = workbook(&[long_texts(250_000)]);
    let mut stopped = (0..10).filter_map(|_| {
        let mut helper = helper_with(&folder, &bytes, limits);
        helper.start_import();
        wait_until("the import never came that far", || is_time(&helper));
        helper.cancel();
        let (outcome, is_cancelled) = helper.outcome();
        (outcome.is_err() && is_cancelled).then_some(helper)
    });
    stopped.next().expect("no cancel stopped the reader")
}

#[test]
fn a_cancelled_helper_stops_keeping_rows() {
    let helper = assert_stops_when(small_engine(), has_spilled);
    assert!(!has_result(&helper), "the rows were all kept");
}

#[test]
fn a_cancelled_helper_stops_writing_the_result() {
    assert_stops_when(Limits::for_import(), has_result);
}

#[test]
fn a_finished_import_leaves_only_its_result() {
    let folder = tempfile::tempdir().unwrap();
    let bytes = workbook(&[long_texts(250_000)]);
    let mut helper = helper_with(&folder, &bytes, small_engine());

    helper.start_import();
    wait_until("no row was spilled", || has_spilled(&helper));

    let (outcome, _) = helper.outcome();
    assert_eq!(outcome.map(|imported| imported.rows), Ok(250_000));
    assert_eq!(
        helper.query("SELECT count(*)::VARCHAR FROM duckdb_tables()"),
        "0"
    );
    assert_eq!(helper.scratch_files(), [STAGED_FILE]);
}

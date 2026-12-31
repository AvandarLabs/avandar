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

/// How many rows [`rows_that_spill`] has.
const LONG_ROWS: u64 = 300_000;
const SHORT_ROWS: u64 = 500_000;

/// So little that the engine has to spill the long rows of [`rows_that_spill`].
fn small_engine() -> Limits {
    Limits {
        memory_bytes: 64 * MEBIBYTE,
        threads: 1,
        ..Limits::for_import()
    }
}

/// The engine gets the rows in large batches, and spills once it has all the
/// long ones. Most of the short ones are still to be read then.
fn rows_that_spill() -> Sheet {
    let mut sheet = long_texts(LONG_ROWS);
    for _ in 0..SHORT_ROWS {
        sheet.raw("<row><c><v>1</v></c></row>");
    }
    sheet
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

/// Converts a file that the reader finds broken in the end, and then cancels
/// another run after half of that time. Reports whether that stopped the reader
/// before it got there. Measures again when it was done too early, because other
/// programs can slow down one run and not the next.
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

/// Cancels when `is_time` says so, and checks that the reader did not finish and
/// that `is_early` finds so from its error. Waits `delay` before the cancel,
/// and twice as long each time when that was the wrong moment. So it finds the
/// right one on a slow computer too.
fn assert_stops_when(
    sheet: Sheet,
    limits: Limits,
    is_time: impl Fn(&Helper) -> bool,
    delay: Duration,
    is_early: impl Fn(&mut Helper, ImportError) -> bool,
) {
    let folder = tempfile::tempdir().unwrap();
    let bytes = workbook(&[sheet]);
    let has_stopped = (0..10).any(|attempt| {
        let mut helper = helper_with(&folder, &bytes, limits);
        helper.start_import();
        wait_until("the import never came that far", || is_time(&helper));
        thread::sleep(delay * 2_u32.pow(attempt));
        helper.cancel();
        let (outcome, is_cancelled) = helper.outcome();
        is_cancelled && outcome.is_err_and(|error| is_early(&mut helper, error))
    });
    assert!(has_stopped, "no cancel stopped the reader");
}

/// The engine stops by itself while it spills, and says so in its own way. The
/// error here comes only from the reader, and the rows that were kept show how
/// far it got.
#[test]
fn a_cancelled_helper_stops_keeping_rows() {
    assert_stops_when(
        rows_that_spill(),
        small_engine(),
        has_spilled,
        Duration::from_millis(40),
        |helper, error| {
            let kept = helper.query("SELECT count(*)::VARCHAR FROM temp.main.import_rows");
            error == ImportError::Engine(QueryError::Cancelled)
                && kept.parse::<u64>().unwrap() < LONG_ROWS + SHORT_ROWS
        },
    );
}

/// The helper itself says so here, because no broker watches its folder.
#[test]
fn rows_that_need_too_much_scratch_space_name_the_limit() {
    let folder = tempfile::tempdir().unwrap();
    let limits = Limits {
        scratch_bytes: 2 * MEBIBYTE,
        ..small_engine()
    };
    let mut helper = helper_with(&folder, &workbook(&[long_texts(LONG_ROWS)]), limits);

    helper.start_import();

    assert_eq!(helper.outcome().0.err(), Some(ImportError::ScratchLimit));
}

#[test]
fn a_cancelled_helper_stops_writing_the_result() {
    let sheet = long_texts(250_000);
    let delay = Duration::ZERO;
    assert_stops_when(sheet, Limits::for_import(), has_result, delay, |_, _| true);
}

#[test]
fn a_finished_import_leaves_only_its_result() {
    let folder = tempfile::tempdir().unwrap();
    let bytes = workbook(&[rows_that_spill()]);
    let mut helper = helper_with(&folder, &bytes, small_engine());

    helper.start_import();
    wait_until("no row was spilled", || has_spilled(&helper));

    let (outcome, _) = helper.outcome();
    assert_eq!(
        outcome.map(|imported| imported.rows),
        Ok(LONG_ROWS + SHORT_ROWS)
    );
    assert_eq!(
        helper.query("SELECT count(*)::VARCHAR FROM duckdb_tables()"),
        "0"
    );
    assert_eq!(helper.scratch_files(), [STAGED_FILE]);
}

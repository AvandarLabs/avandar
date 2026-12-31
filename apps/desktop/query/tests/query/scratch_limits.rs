//! What a session's scratch folder may hold.

use super::*;

/// Default limits, except for one mebibyte of scratch.
fn little_scratch() -> Limits {
    Limits {
        scratch_bytes: 1024 * 1024,
        ..Limits::default()
    }
}

/// Writes `rows` lines of 33 bytes to `file`.
fn copy_lines(rows: u64, file: &Path) -> String {
    format!(
        "COPY (SELECT md5(i::VARCHAR) FROM range({rows}) numbers(i)) TO {} (FORMAT CSV)",
        sql_literal_from_path(file)
    )
}

#[test]
fn a_run_that_fills_the_scratch_folder_ends_the_session_with_the_scratch_limit() {
    let fixture = Fixture::new();
    let file = fixture.store_text();
    let session = fixture.open_with(std::slice::from_ref(&file), little_scratch());
    let written = session.scratch().join("written");
    assert_eq!(session.run(&copy_lines(1000, &written)), Ok(None));
    assert!(written.exists());

    // Left alone, this writes 33 GB.
    let endless = copy_lines(1_000_000_000, &written);
    assert_only_this_session_ends(
        &fixture,
        session,
        &file,
        &endless,
        QueryError::ScratchLimit,
        |_| {},
    );
    wait_until_deleted(&written);

    // This one is over before the folder is measured for the first time.
    let session = fixture.open(little_scratch());
    let written = session.scratch().join("written");
    let outcome = session.run(&copy_lines(40_000, &written));
    assert_eq!(outcome, Err(QueryError::ScratchLimit));
    wait_until_deleted(&written);
    session.assert_closed();
}

#[test]
fn a_run_that_writes_a_long_log_to_scratch_returns_the_scratch_limit() {
    let fixture = Fixture::new();
    let session = fixture.open(little_scratch());
    let log = session.scratch().join("log");

    // Left alone, this writes far more than the limit.
    let outcome = session.outcome(session.start(&format!(
        "CALL enable_logging(storage = 'file', storage_path = {}); \
         SELECT count(write_log(repeat('x', 1000))) FROM range(100000000)",
        sql_literal_from_path(&log)
    )));

    assert_eq!(outcome, Err(QueryError::ScratchLimit));
    wait_until_deleted(&log);
    session.assert_closed();
}

/// Default limits, except for 16 MiB of scratch in at most 100 files and
/// folders.
fn few_entries() -> Limits {
    Limits {
        scratch_bytes: 16 * 1024 * 1024,
        scratch_entries: 100,
        ..Limits::default()
    }
}

/// Writes one small file for each of `num_partitions` rows, each in a folder of
/// its own inside `folder`.
fn copy_partitions(num_partitions: u64, folder: &Path) -> String {
    format!(
        "COPY (SELECT i AS part, i AS value FROM range({num_partitions}) numbers(i)) TO {} \
         (FORMAT CSV, PARTITION_BY (part))",
        sql_literal_from_path(folder)
    )
}

#[test]
fn a_run_that_writes_too_many_files_ends_the_session_with_the_scratch_limit() {
    let fixture = Fixture::new();
    let file = fixture.store_text();
    let session = fixture.open_with(std::slice::from_ref(&file), few_entries());
    let scratch = session.scratch();

    assert_only_this_session_ends(
        &fixture,
        session,
        &file,
        &copy_partitions(1000, &scratch.join("written")),
        QueryError::ScratchLimit,
        |_| {},
    );

    wait_until_deleted(&scratch);
}

#[test]
fn the_files_of_all_runs_count_towards_the_scratch_limit() {
    let fixture = Fixture::new();
    let session = fixture.open(few_entries());
    let scratch = session.scratch();

    let first = session.run(&copy_partitions(30, &scratch.join("first")));
    let second = session.run(&copy_partitions(30, &scratch.join("second")));

    assert_eq!(first, Ok(None));
    assert_eq!(second, Err(QueryError::ScratchLimit));
    session.assert_closed();
    fixture.broker.close(session.id);
    assert!(!scratch.exists());
}

/// The engine writes each of these values to a file of its own.
#[test]
fn a_table_of_large_values_can_use_a_file_for_each_of_them() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits {
        scratch_bytes: 256 * 1024 * 1024,
        scratch_entries: 1100,
        ..memory(64)
    });
    let scratch = session.scratch();
    session
        .run("CREATE TEMPORARY TABLE large (value VARCHAR)")
        .unwrap();

    // Together, all of them do not fit the engine's memory.
    for _ in 0..45 {
        session
            .run("INSERT INTO large SELECT repeat('x', 260 * 1024) FROM range(20)")
            .unwrap();
    }

    assert_eq!(
        session.run("SELECT count(*)::VARCHAR FROM large"),
        Ok(Some("900".into()))
    );
    let files = fs::read_dir(scratch).unwrap().count();
    assert!(files > 500, "{files}");
}

#[cfg(unix)]
#[test]
fn a_file_counts_towards_the_scratch_limit_with_the_space_it_takes() {
    let fixture = Fixture::new();
    let session = fixture.open(little_scratch());
    let written = session.scratch().join("written");

    let outcome = session.run(&copy_partitions(1000, &written));

    assert_eq!(outcome, Err(QueryError::ScratchLimit));
}

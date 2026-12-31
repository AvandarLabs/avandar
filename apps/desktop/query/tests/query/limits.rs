//! The limits of a session on memory, time and waiting queries.

use super::*;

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
fn a_helper_that_passes_its_memory_limit_ends_the_session_with_the_memory_limit() {
    let fixture = Fixture::new();
    let file = fixture.store_text();
    let limits = Limits {
        helper_memory_bytes: 300 * 1024 * 1024,
        ..memory(64)
    };
    let session = fixture.open_with(std::slice::from_ref(&file), limits);

    // The first result takes about 1 GiB.
    let sql = "SELECT repeat('x', 1000) FROM range(1000000); SELECT 1";
    assert_only_this_session_ends(
        &fixture,
        session,
        &file,
        sql,
        QueryError::MemoryLimit,
        |_| {},
    );
}

#[test]
fn several_small_reads_in_one_run_stay_within_the_limits() {
    let fixture = Fixture::new();
    let file = fixture.publish_parquet(
        "rows.blob",
        "SELECT i, md5(i::VARCHAR) AS label FROM range(200000) numbers(i)",
    );
    let session = fixture.open_with(std::slice::from_ref(&file), Limits::default());
    let read = format!(
        "SELECT * FROM read_parquet({}); ",
        sql_literal_from_path(&file.path)
    );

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
fn a_session_needs_as_many_scratch_files_as_its_engine_can_write() {
    let fixture = Fixture::new();
    let opened = |scratch_entries| {
        let limits = Limits {
            scratch_bytes: 256 * 1024 * 1024,
            scratch_entries,
            ..Limits::default()
        };
        fixture.broker.open(scope("a"), &[], limits).map(drop)
    };

    assert_eq!(opened(1000), Err(QueryError::InvalidLimits));
    assert_eq!(opened(1023), Err(QueryError::InvalidLimits));
    assert_eq!(opened(1024), Ok(()));
}

#[test]
fn a_run_that_takes_too_long_ends_the_session_with_the_time_limit() {
    let fixture = Fixture::new();
    let file = fixture.store_text();
    let limit = Duration::from_millis(500);
    let session = fixture.open_with(std::slice::from_ref(&file), run_time(limit));

    let started = Instant::now();
    assert_only_this_session_ends(
        &fixture,
        session,
        &file,
        ENDLESS,
        QueryError::TimeLimit,
        |_| {},
    );
    assert!(started.elapsed() >= limit);
}

#[test]
fn a_result_that_nobody_reads_does_not_hold_up_the_session_for_ever() {
    let fixture = Fixture::new();
    let session = fixture.open(run_time(Duration::from_secs(1)));

    let unread = session.start(ENDLESS_ROWS);
    let waiting = session.start("SELECT 'waiting'");

    assert_eq!(session.next(waiting), Err(QueryError::SessionClosed));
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
    waiting.into_iter().enumerate().for_each(|(number, query)| {
        let page = session.next(query).unwrap().unwrap();
        assert_eq!(common::first_text(batches(page)), Some(number.to_string()));
        assert_eq!(session.next(query), Ok(None));
    });
}

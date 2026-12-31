//! A session goes on after a run that fails or is cancelled, and ends with its
//! helper.

use super::*;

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
fn helper_death_ends_only_its_own_session() {
    let fixture = Fixture::new();
    let file = fixture.store_text();
    let session = fixture.open_with(std::slice::from_ref(&file), memory(64));
    let scratch = session.scratch();

    assert_only_this_session_ends(
        &fixture,
        session,
        &file,
        LONG_SORT,
        QueryError::HelperStopped,
        |_| {
            wait_until("the sort never used its scratch folder", || {
                holds_spilled_data(&scratch)
            });
            crash_helper_in(&scratch);
        },
    );

    wait_until_deleted(&scratch);
}

#[test]
fn a_limit_of_the_engine_and_a_cancel_keep_the_session_and_its_tables() {
    let fixture = Fixture::new();
    let session = fixture.open(memory(64));
    session
        .run("CREATE TEMPORARY TABLE kept AS SELECT 'kept' AS name")
        .unwrap();

    let outcome = session.run("SELECT list(md5(i::VARCHAR)) FROM range(20000000) numbers(i)");
    assert_eq!(outcome, Err(QueryError::MemoryLimit));
    assert_eq!(
        session.run("SELECT name FROM kept"),
        Ok(Some("kept".into()))
    );

    let query = session.start(ENDLESS);
    session.cancel(query);
    assert_eq!(session.outcome(query), Err(QueryError::Cancelled));
    assert_eq!(
        session.run("SELECT name FROM kept"),
        Ok(Some("kept".into()))
    );
}

#[test]
fn a_query_that_was_cancelled_while_it_waited_never_runs() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    let written = session.scratch().join("written");

    let current = session.start(ENDLESS);
    let waiting = session.start(&format!(
        "COPY (SELECT 1) TO {}",
        sql_literal_from_path(&written)
    ));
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
        // A helper that does not stop the query in time ends the session.
        let kept = session.run("SELECT name FROM kept");
        assert_eq!(kept, Ok(Some("kept".into())), "{delay}");
    }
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

    session.wait_until_closed();
    assert_eq!(session.next(query), Err(QueryError::Cancelled));
    session.assert_closed();
    wait_until_deleted(&scratch);
}

#[test]
fn a_cancelled_run_without_a_change_keeps_the_session_and_its_tables() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());
    session
        .run("CREATE TABLE kept AS SELECT 'kept' AS name")
        .unwrap();

    let cancelled = session.start(ENDLESS_ROWS);
    assert!(session.next(cancelled).unwrap().is_some());
    session.cancel(cancelled);
    assert_eq!(session.next(cancelled), Err(QueryError::Cancelled));

    // The same database is still there.
    assert_eq!(
        session.run("SELECT name FROM kept"),
        Ok(Some("kept".into()))
    );
}

//! Which settings a statement can change, and what a change does.

use super::*;

#[test]
fn locked_settings_prohibit_adding_extensions() {
    let fixture = Fixture::new();
    let locked = fixture.open("a", &[]);

    for (setting, value) in [
        ("enable_external_access", "false"),
        ("autoinstall_known_extensions", "false"),
        ("autoload_known_extensions", "false"),
        ("allow_community_extensions", "false"),
        ("allow_unsigned_extensions", "false"),
        ("allow_persistent_secrets", "false"),
        ("lock_configuration", "true"),
    ] {
        let sql = format!("SELECT current_setting('{setting}')::VARCHAR");
        assert_eq!(locked.text(&sql), value, "{setting}");
    }
    for sql in [
        "SET autoinstall_known_extensions = true",
        "SET autoload_known_extensions = true",
        "SET allow_community_extensions = true",
        "SET allow_unsigned_extensions = true",
        "SET custom_extension_repository = 'http://127.0.0.1'",
        "SET extension_directory = '/tmp'",
        "INSTALL httpfs",
        "FORCE INSTALL httpfs FROM community",
        "LOAD httpfs",
        "LOAD '/tmp/httpfs.duckdb_extension'",
    ] {
        assert_eq!(locked.run(sql), Err(QueryError::StatementFailed), "{sql}");
    }
    assert_eq!(locked.text("SELECT 'open'"), "open");
}

#[test]
fn a_statement_cannot_change_a_locked_setting() {
    let fixture = Fixture::new();
    let file = &fixture.publish_dataset("a", "first");
    let other = fixture.publish_dataset("b", "second");
    let session = fixture.open("a", &[file]);
    let settings = "SELECT string_agg(name || '=' || coalesce(value, ''), chr(10) ORDER BY name) \
                    FROM duckdb_settings()";
    let before = session.text(settings);

    for sql in [
        "SET enable_external_access = true".to_owned(),
        "SET lock_configuration = false".to_owned(),
        "RESET lock_configuration".to_owned(),
        format!(
            "SET allowed_paths = [{}]",
            sql_literal_from_path(&other.path)
        ),
        "SET allowed_directories = ['/']".to_owned(),
        "SET temp_directory = '/tmp'".to_owned(),
        "SET memory_limit = '64GB'".to_owned(),
        "RESET memory_limit".to_owned(),
        "SET max_temp_directory_size = '1TB'".to_owned(),
        "SET threads = 64".to_owned(),
        "PRAGMA threads = 64".to_owned(),
        "SET GLOBAL enable_logging = true".to_owned(),
        "SET SESSION TimeZone = 'UTC'".to_owned(),
        "SET allow_persistent_secrets = true".to_owned(),
        "SET secret_directory = '/tmp'".to_owned(),
        "SET log_query_path = '/tmp/log.sql'".to_owned(),
        "SET profiling_output = '/tmp/profile.json'".to_owned(),
    ] {
        assert_eq!(session.run(&sql), Err(QueryError::StatementFailed), "{sql}");
    }

    assert_eq!(session.text(settings), before);
}

#[test]
fn a_changed_setting_ends_the_session() {
    let fixture = Fixture::new();
    for sql in [
        "CALL enable_logging()",
        "SELECT * FROM enable_logging()",
        "CALL enable_profiling()",
        "PRAGMA enable_profiling",
        "PRAGMA enable_progress_bar",
        "SET search_path = 'main'",
        "USE memory",
        "CREATE MACRO duckdb_settings() AS TABLE SELECT 'name' AS name, 'value' AS value;
         CALL enable_logging()",
    ] {
        fixture.assert_ends_session(sql, QueryError::SettingsChanged);
    }
}

#[test]
fn a_change_before_a_failed_statement_ends_the_session() {
    Fixture::new().assert_ends_session(
        "CALL enable_logging(); SELECT * FROM missing",
        QueryError::StatementFailed,
    );
}

/// The failed statement aborts its transaction, which then refuses to list the
/// settings.
#[test]
fn an_unreadable_settings_list_ends_the_session() {
    Fixture::new().assert_ends_session("BEGIN; SELECT error('x')", QueryError::StatementFailed);
}

#[test]
fn ordinary_queries_keep_the_session_open() {
    let fixture = Fixture::new();
    let file = fixture.publish_dataset("a", "first");
    let session = fixture.open_with(&[&file], limits(64, 1024));
    let read = format!(
        "SELECT name FROM read_parquet({})",
        sql_literal_from_path(&file.path)
    );

    assert_eq!(session.text(&format!("{read}; {read}; {read}")), "first");
    for sql in [
        "PIVOT (VALUES ('a', 1), ('b', 2)) pairs(name, amount) ON name USING sum(amount)",
        "EXPLAIN SELECT 1",
        "CREATE TEMPORARY TABLE kept AS SELECT 'kept' AS name",
        "CREATE MACRO duckdb_settings() AS TABLE SELECT 'name' AS name, 'value' AS value",
        "SELECT '12:00:00'::TIME_NS",
        SORT_LARGER_THAN_MEMORY,
    ] {
        assert!(session.run(sql).is_ok(), "{sql}");
    }
    assert_eq!(
        session.run("SELECT * FROM missing"),
        Err(QueryError::StatementFailed)
    );
    assert_eq!(session.text("SELECT name FROM kept"), "kept");
}

#[test]
fn a_session_runs_within_its_limits() {
    let fixture = Fixture::new();
    let roomy = fixture.open_with(&[], limits(256, 1024));
    let tight = fixture.open_with(&[], limits(64, 16));

    assert_eq!(
        roomy.text(
            "SELECT concat_ws(' ', current_setting('memory_limit'), current_setting('threads'), \
             current_setting('max_temp_directory_size'))"
        ),
        "256.0 MiB 1 1.0 GiB"
    );
    assert!(roomy.run(SORT_LARGER_THAN_MEMORY).is_ok());
    assert_eq!(
        tight.run(SORT_LARGER_THAN_MEMORY),
        Err(QueryError::ScratchLimit)
    );
    assert_eq!(tight.text("SELECT 'open'"), "open");
}

/// A sort too large for 64 MiB of engine memory. It needs more than 16 MiB of
/// scratch.
const SORT_LARGER_THAN_MEMORY: &str = "SELECT i::VARCHAR FROM range(6000000) numbers(i) \
     ORDER BY hash(i) LIMIT 1 OFFSET 3000000";

/// Limits in mebibytes, with one thread.
fn limits(memory: u64, scratch: u64) -> Limits {
    Limits {
        memory_bytes: memory * 1024 * 1024,
        threads: 1,
        scratch_bytes: scratch * 1024 * 1024,
        ..Limits::default()
    }
}

#[test]
fn an_engine_that_fails_its_first_query_is_unavailable() {
    let limits = Limits {
        memory_bytes: 1,
        ..Limits::default()
    };

    let opened = Fixture::new().broker.open(scope("a"), &[], limits);

    assert_eq!(opened, Err(QueryError::EngineUnavailable));
}

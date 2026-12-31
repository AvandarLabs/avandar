//! How much memory a helper uses while it works.

use super::*;

use common::{Usage, report};

/// Runs a query and measures its helper until the query or the helper ends.
#[cfg(target_os = "macos")]
fn measured(
    fixture: &Fixture,
    session: Session<'_>,
    sql: &str,
) -> (Result<Option<String>, QueryError>, Usage) {
    let helper = helpers_in(fixture.root.path()).remove(0);
    let place = (helper.parse().unwrap(), session.scratch());
    common::measured(|| Some(place.clone()), || session.run(sql))
}

/// Takes the middle row of a file of `num_rows` rows in order of its labels, and
/// counts the rows of each label.
#[cfg(target_os = "macos")]
fn sort_and_group(file: &ApprovedFile, num_rows: u64) -> [String; 2] {
    let rows = format!("read_parquet({})", sql_literal_from_path(&file.path));
    let sort = format!(
        "SELECT label FROM {rows} ORDER BY label LIMIT 1 OFFSET {}",
        num_rows / 2
    );
    let group = format!(
        "SELECT count(*) || ' ' || sum(size) FROM \
         (SELECT count(*) AS size FROM {rows} GROUP BY label)"
    );
    [sort, group]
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
    let [sort, group] = sort_and_group(&file, ROWS);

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
        report(name, file.length, limits, &usage);
        assert_eq!(answer, Ok(expected), "{name}");
        assert!(usage.peak_scratch_mebibytes > 0, "{name}");
        assert!(usage.peak_footprint_mebibytes < 1024, "{name}");
        session.broker.close(session.id);
    }
}

/// Publishes the payments file that [`ordinary_queries`] read.
#[cfg(target_os = "macos")]
fn publish_payments(fixture: &Fixture) -> ApprovedFile {
    fixture.publish_parquet(
        "payments.blob",
        "SELECT md5(i::VARCHAR) AS label, i % 5000 AS city, hash(i) % 1000 / 7.0 AS amount, \
         DATE '2020-01-01' + (i % 2000)::INTEGER AS day, i FROM range(5400000) numbers(i)",
    )
}

/// A join, a distinct count, a sort, a group and a window, with their names.
#[cfg(target_os = "macos")]
fn ordinary_queries(payments: &ApprovedFile) -> [(&'static str, String); 5] {
    let rows = format!("read_parquet({})", sql_literal_from_path(&payments.path));
    let join = format!(
        "SELECT count(*)::VARCHAR FROM {rows} a JOIN {rows} b ON a.label = b.label \
         WHERE b.city < 1000"
    );
    let distinct = format!("SELECT count(DISTINCT i)::VARCHAR FROM {rows}");
    let sort = format!("SELECT label FROM {rows} ORDER BY label LIMIT 1 OFFSET 2700000");
    let group = format!(
        "SELECT count(*) || ' ' || sum(size) FROM \
         (SELECT count(*) AS size, max(label) FROM {rows} GROUP BY city, day)"
    );
    let window = format!(
        "SELECT max(place) || ' ' || max(total) FROM \
         (SELECT row_number() OVER by_day AS place, sum(amount) OVER by_day AS total \
         FROM {rows} WINDOW by_day AS (PARTITION BY city ORDER BY day, label))"
    );
    [
        ("join", join),
        ("distinct count", distinct),
        ("sort", sort),
        ("group", group),
        ("window", window),
    ]
}

#[cfg(all(target_os = "macos", target_arch = "x86_64"))]
#[test]
fn a_long_session_keeps_room_for_new_queries() {
    let fixture = Fixture::new();
    let payments = publish_payments(&fixture);
    let limits = Limits {
        helper_memory_bytes: 1024 * 1024 * 1024,
        ..Limits::default()
    };
    let session = fixture.open_with(std::slice::from_ref(&payments), limits);

    for round in 1..=2 {
        for (name, sql) in ordinary_queries(&payments) {
            assert_eq!(session.run(&sql).map(drop), Ok(()), "{name} {round}");
        }
    }
}

#[cfg(target_os = "macos")]
#[test]
fn a_used_session_still_ends_above_its_memory_limit() {
    const IS_INTEL: bool = cfg!(target_arch = "x86_64");
    const MOST_RESIDENT_MEBIBYTES: u64 = 1280;
    let fixture = Fixture::new();
    let payments = publish_payments(&fixture);
    let mut limits = Limits::default();
    if IS_INTEL {
        limits.helper_memory_bytes = 1024 * 1024 * 1024;
    }
    let session = fixture.open_with(std::slice::from_ref(&payments), limits);
    let mut footprint = 0;
    let mut resident = 0;
    let mut run = |sql: &str| {
        let (answer, usage) = measured(&fixture, session, sql);
        footprint = footprint.max(usage.peak_footprint_mebibytes);
        resident = resident.max(usage.peak_resident_mebibytes);
        answer.map(drop)
    };

    for (name, sql) in ordinary_queries(&payments) {
        assert_eq!(run(&sql), Ok(()), "{name}");
    }
    // The first result takes several GiB.
    let outcome = run("SELECT md5(i::VARCHAR) FROM range(100000000) numbers(i); SELECT 1");

    println!("at most {footprint} MiB footprint and {resident} MiB resident");
    assert_eq!(outcome, Err(QueryError::MemoryLimit));
    session.assert_closed();
    assert!(helpers_in(fixture.root.path()).is_empty());
    if IS_INTEL {
        assert!(resident < MOST_RESIDENT_MEBIBYTES, "{resident} MiB");
    }
}

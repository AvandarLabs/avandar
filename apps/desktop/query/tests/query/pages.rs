//! How a result arrives in pages.

use super::*;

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

    // The engine returns up to 2048 rows at once, far more than a page holds here.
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
    rows.as_list::<i32>()
        .iter()
        .enumerate()
        .for_each(|(row, value)| {
            let expected = (row % 7 != 0).then(|| {
                let letter = char::from(65 + u8::try_from(row % 26).unwrap());
                letter.to_string().repeat(30_000)
            });
            let text = value.map(|items| items.as_string::<i32>().value(0).to_owned());
            assert_eq!(text, expected, "{row}");
        });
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

#[test]
fn a_stored_file_gives_the_same_pages_after_a_restart() {
    let first = Fixture::new();
    let values = include_str!("../fixtures/values.sql");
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
                sql_literal_from_path(&file.path)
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

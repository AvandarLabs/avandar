//! What a Parquet file becomes.

mod chosen_files;

use avandar_query::wire::STAGED_FILE;

use super::{samples::cells, *};

/// Selects `num_rows` rows that start and end with the number of the row, and
/// have `num_columns` columns of numbers between them, all different.
fn wide_select(num_columns: usize, num_rows: usize) -> String {
    let numbers: Vec<_> = (0..num_columns)
        .map(|column| format!("hash(i, {column})::DOUBLE AS n{column}"))
        .collect();
    format!(
        "SELECT i AS first, {}, i AS last FROM range({num_rows}) numbers(i)",
        numbers.join(", ")
    )
}

/// Selects `num_rows` rows of texts with more than `text_bytes` bytes each,
/// which start with the number of the row and a space. They are all different.
pub fn select_texts(num_columns: usize, num_rows: u64, text_bytes: usize) -> String {
    let texts: Vec<_> = (0..num_columns)
        .map(|column| {
            format!(
                "i || ' ' || substr(digits, 1 + (hash(i, {column}) % 16000)::BIGINT, {text_bytes}) \
                 AS text_{column}"
            )
        })
        .collect();
    format!(
        "SELECT {} FROM range({num_rows}) numbers(i), \
         (SELECT string_agg(md5(part::VARCHAR), '') AS digits FROM range(1000) parts(part))",
        texts.join(", ")
    )
}

#[test]
fn a_preview_has_the_columns_and_the_first_rows_in_order() {
    let importer = importer();
    let file = importer.admit(&importer.store_parquet(
        "ordered.parquet",
        "SELECT i AS id, (i / 2.0)::DECIMAL(9, 1) AS half, DATE '2026-01-01' AS day, \
         'é' || i AS label FROM range(100000) numbers(i)",
        ", ROW_GROUP_SIZE 2048",
    ));

    let preview = inspect(&importer, file.unwrap()).unwrap();

    assert_eq!(
        columns(&preview.columns),
        [
            ("id", "BIGINT"),
            ("half", "DECIMAL(9,1)"),
            ("day", "DATE"),
            ("label", "VARCHAR")
        ]
    );
    assert!(matches!(preview.details, Details::Parquet));
    let ids: Vec<_> = preview_batches(preview)
        .iter()
        .flat_map(|batch| {
            batch
                .column(0)
                .as_primitive::<Int64Type>()
                .values()
                .to_vec()
        })
        .collect();
    assert_eq!(ids, (0..200).collect::<Vec<_>>());
}

/// Proves something only where the computer's zone is not UTC.
#[test]
fn a_moment_is_shown_in_utc() {
    let importer = importer();
    let file = importer.admit_parquet(
        "moments.parquet",
        "SELECT TIMESTAMPTZ '2026-07-05 04:30:00+00' AS moment",
    );

    let batches = preview_batches(inspect(&importer, file).unwrap());

    let schema = batches[0].schema();
    assert_eq!(
        schema.field(0).data_type(),
        &DataType::Timestamp(TimeUnit::Microsecond, Some("UTC".into()))
    );
}

#[test]
fn the_rows_of_several_row_groups_keep_their_order() {
    let importer = importer();
    let path = importer.store_parquet(
        "groups.parquet",
        "SELECT i, hash(i)::VARCHAR AS label FROM range(1000000) numbers(i)",
        ", ROW_GROUP_SIZE 10000",
    );

    let staged = convert(&importer, importer.admit(&path).unwrap()).unwrap();

    assert_eq!(staged.rows(), 1_000_000);
    let in_place = query_staged(
        &importer,
        &staged,
        "SELECT count(*) FILTER (i = place AND label = hash(i)::VARCHAR)::VARCHAR \
         FROM (SELECT i, label, row_number() OVER () - 1 AS place FROM staged)",
    );
    assert_eq!(in_place, Some("1000000".into()));
}

/// The engine keeps the rows that it writes together in memory. Here all of
/// them take 100 MB.
#[test]
fn rows_with_long_texts_do_not_fill_the_memory() {
    let importer = importer_with(Limits {
        memory_bytes: 128 * 1024 * 1024,
        ..Limits::for_import()
    });
    let path = importer.store_parquet(
        "long.parquet",
        "SELECT repeat(lpad(hash(i)::VARCHAR, 20, '0'), 100) AS note FROM range(50000) numbers(i)",
        ", ROW_GROUP_SIZE 2048",
    );

    let staged = convert(&importer, importer.admit(&path).unwrap());

    assert_eq!(staged.map(|staged| staged.rows()), Ok(50_000));
}

/// Rows of which the engine has no room for a whole group.
#[test]
fn different_long_texts_fit_a_small_budget() {
    let importer = importer_with(limits_for_long_texts());
    let path = importer.store_parquet(
        "different.parquet",
        &select_texts(1, LONG_TEXTS, LONG_TEXT_BYTES),
        ", ROW_GROUP_SIZE 2048",
    );

    let staged = convert(&importer, importer.admit(&path).unwrap()).unwrap();

    assert_eq!(num_in_place(&importer, &staged, "text_0"), LONG_TEXTS);
}

#[test]
fn long_texts_in_many_columns_fit_a_small_budget() {
    const NUM_ROWS: u64 = 5_000;
    let importer = importer_with(limits_for_long_texts());
    let select = select_texts(200, NUM_ROWS, 100);
    let path = importer.store_parquet("texts.parquet", &select, "");

    let staged = convert(&importer, importer.admit(&path).unwrap()).unwrap();

    assert_eq!(staged.columns().len(), 200);
    assert_eq!(num_in_place(&importer, &staged, "text_199"), NUM_ROWS);
}

/// The engine reads a whole row group of every column that a statement names.
/// Here all of them take 80 MB.
#[test]
fn a_file_with_many_columns_fits_a_small_budget() {
    const NUM_ROWS: usize = 40_000;
    let importer = importer_with(Limits {
        memory_bytes: 128 * 1024 * 1024,
        ..Limits::for_import()
    });
    let select = wide_select(250, NUM_ROWS);
    let path = importer.store_parquet("wide.parquet", &select, ", ROW_GROUP_SIZE 40960");
    let file = importer.admit(&path).unwrap();

    let preview = inspect(&importer, file).unwrap();
    let staged = convert(&importer, file).unwrap();

    let numbers = (0..250).map(|column| (format!("n{column}"), "DOUBLE"));
    let expected: Vec<_> = iter::once(("first".to_owned(), "BIGINT"))
        .chain(numbers)
        .chain([("last".to_owned(), "BIGINT")])
        .collect();
    for found in [&preview.columns[..], staged.columns()] {
        let found = columns(found).into_iter();
        let found: Vec<_> = found.map(|(name, kind)| (name.to_owned(), kind)).collect();
        assert_eq!(found, expected);
    }
    let shown = cells(&preview_batches(preview));
    assert_eq!(shown.len(), 200);
    for (place, row) in shown.iter().enumerate() {
        let place = Some(place.to_string());
        assert_eq!((&row[0], &row[251]), (&place, &place));
    }
    let in_place = query_staged(
        &importer,
        &staged,
        "SELECT count(*) FILTER (first = place AND last = place \
         AND n0 = hash(place, 0)::DOUBLE AND n150 = hash(place, 150)::DOUBLE \
         AND n249 = hash(place, 249)::DOUBLE)::VARCHAR \
         FROM (SELECT *, row_number() OVER () - 1 AS place FROM staged)",
    );
    assert_eq!(in_place, Some(NUM_ROWS.to_string()));
}

#[test]
fn an_import_of_many_columns_leaves_only_its_result() {
    let importer = importer();
    let path = importer.store_parquet("wide.parquet", &wide_select(250, 3), "");
    let mut helper = Helper::open(&path, Limits::for_import());

    for (action, tables) in [
        (ImportAction::Convert, None),
        (ImportAction::Inspect, Some("import_preview")),
    ] {
        helper.start(action);

        assert_eq!(helper.outcome().0.map(|imported| imported.rows), Ok(3));
        let found =
            helper.query("SELECT coalesce(string_agg(table_name, ', '), '') FROM duckdb_tables()");
        assert_eq!(found, tables.unwrap_or_default());
        assert_eq!(helper.scratch_files(), [STAGED_FILE]);
    }
}

/// The engine gives every Parquet file hidden columns with these names.
#[test]
fn columns_may_have_the_names_of_hidden_ones() {
    let importer = importer();
    // A file with many columns is read in another way.
    for num_others in [0, 150] {
        let others: Vec<_> = (0..num_others)
            .map(|column| format!("i + {column} AS n{column}, "))
            .collect();
        let file = importer.admit_parquet(
            "hidden.parquet",
            &format!(
                "SELECT 'name ' || i AS filename, {}i + 1000 AS \"File_Index\", \
                 i + 2000 AS \"FILE_ROW_NUMBER\" FROM range(3) numbers(i)",
                others.concat()
            ),
        );

        let preview = inspect(&importer, file).unwrap();
        let staged = convert(&importer, file).unwrap();

        let others = (0..num_others).map(|column| format!("n{column}"));
        let expected: Vec<_> = iter::once("filename".to_owned())
            .chain(others)
            .chain(["File_Index", "FILE_ROW_NUMBER"].map(str::to_owned))
            .collect();
        for found in [&preview.columns[..], staged.columns()] {
            let found: Vec<_> = found.iter().map(|column| &column.name).collect();
            assert_eq!(found, expected.iter().collect::<Vec<_>>());
        }
        let expected: Vec<Vec<_>> = (0..3)
            .map(|row| {
                let others = (0..num_others).map(|column| row + column);
                iter::once(format!("name {row}"))
                    .chain(
                        others
                            .chain([row + 1000, row + 2000])
                            .map(|n| n.to_string()),
                    )
                    .map(Some)
                    .collect()
            })
            .collect();
        assert_eq!(cells(&preview_batches(preview)), expected);
        let rows = read_staged(&importer, &staged, "SELECT * FROM staged");
        assert_eq!(cells(&rows), expected);
    }
}

#[test]
fn a_file_may_have_as_many_columns_as_the_limit_and_no_more() {
    let importer = importer_with(Limits {
        import_columns: 5,
        ..Limits::for_import()
    });
    for (num_columns, expected) in [
        (5, Ok(())),
        (6, Err(ImportError::ColumnLimit { columns: 6 })),
    ] {
        // Two more columns have the number of the row.
        let file = importer.admit_parquet("wide.parquet", &wide_select(num_columns - 2, 3));

        assert_eq!(both(&importer, file), [expected; 2]);
        importer.assert_nothing_left();
    }
}

//! The memory of imports of Parquet files.

use super::*;

/// Imports a Parquet file that holds the rows of `select`.
fn import_parquet(name: &str, select: &str, num_rows: u64) {
    let importer = importer();
    let path = store_large_parquet(&importer, select, "");

    import_and_report(name, &importer, &path, num_rows);
}

#[ignore = "run it alone, in a release build"]
#[test]
fn a_parquet_file_of_long_texts_is_imported_in_bounded_memory() {
    const NUM_ROWS: u64 = 50_000;

    import_parquet(
        "Parquet of long texts",
        &select_texts(1, NUM_ROWS, 8_000),
        NUM_ROWS,
    );
}

#[ignore = "run it alone, in a release build"]
#[test]
fn a_parquet_file_with_long_texts_after_short_ones_is_imported_in_bounded_memory() {
    const NUM_ROWS: u64 = 80_000;
    let half = NUM_ROWS / 2;
    let long = select_texts(1, NUM_ROWS, 8_000);
    let select = format!(
        "SELECT CASE WHEN split_part(text_0, ' ', 1)::BIGINT < {half} THEN 'short' \
         ELSE text_0 END AS text FROM ({long})"
    );

    import_parquet("Parquet of short, then long texts", &select, NUM_ROWS);
}

#[ignore = "run it alone, in a release build"]
#[test]
fn a_parquet_file_of_texts_in_500_columns_is_imported_in_bounded_memory() {
    const NUM_ROWS: u64 = 5_000;

    import_parquet(
        "Parquet of 500 columns",
        &select_texts(500, NUM_ROWS, 100),
        NUM_ROWS,
    );
}

#[ignore = "run it alone, in a release build"]
#[test]
fn a_parquet_file_of_texts_in_91_columns_is_imported_in_bounded_memory() {
    const NUM_ROWS: u64 = 20_000;

    import_parquet(
        "Parquet of 91 columns",
        &select_texts(91, NUM_ROWS, 400),
        NUM_ROWS,
    );
}

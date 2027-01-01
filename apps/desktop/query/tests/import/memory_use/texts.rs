//! The memory of imports of long and repeated texts.

use super::*;

/// Imports a CSV of 5,000 rows and 500 columns whose cells hold `texts` in
/// turn.
fn import_repeated_texts(name: &str, texts: &[String]) {
    const NUM_ROWS: u64 = 5_000;
    const NUM_COLUMNS: u64 = 500;
    let importer = importer();
    let path = importer.files().join("repeated.csv");
    let num_texts = texts.len() as u64;
    write_csv(&path, NUM_COLUMNS, NUM_ROWS, |row| {
        let cells: Vec<_> = (0..NUM_COLUMNS)
            .map(|column| {
                let number = (row * 7 + column) % num_texts;
                texts[usize::try_from(number).unwrap()].as_str()
            })
            .collect();
        cells.join(",")
    });

    import_and_report(name, &importer, &path, NUM_ROWS);
}

#[ignore = "run it alone, in a release build"]
#[test]
fn a_csv_of_repeated_short_texts_is_imported_in_bounded_memory() {
    let texts: Vec<_> = (0..100).map(|number| format!("text {number}")).collect();

    import_repeated_texts("CSV of 100 short texts", &texts);
}

#[ignore = "run it alone, in a release build"]
#[test]
fn a_csv_of_repeated_long_texts_is_imported_in_bounded_memory() {
    let texts: Vec<_> = different_texts(50, 200).collect();

    import_repeated_texts("CSV of 50 texts of 200 bytes", &texts);
}

/// Takes 1 GB of disk space.
#[ignore = "run it alone, in a release build"]
#[test]
fn a_csv_of_long_rows_is_imported_in_bounded_memory() {
    const NUM_ROWS: u64 = 20_000;
    let importer = importer();
    let path = importer.files().join("long.csv");
    let mut texts = different_texts(NUM_ROWS, 50_000);
    write_csv(&path, 1, NUM_ROWS, |_| texts.next().unwrap());

    import_and_report("CSV of long rows", &importer, &path, NUM_ROWS);
}

#[ignore = "run it alone, in a release build"]
#[test]
fn a_workbook_of_long_texts_is_imported_in_bounded_memory() {
    const SIZE: Size = Size {
        rows: 50_000,
        columns: 1,
    };
    let importer = importer();
    let path = importer.files().join("long.xlsx");
    let texts = different_texts(SIZE.rows, 8_000);
    write_large_workbook(&path, SIZE, texts, |row, number| {
        write!(row, "<c t=\"s\"><v>{number}</v></c>").unwrap();
    });

    import_and_report("Workbook of long texts", &importer, &path, SIZE.rows);
}

//! Files that need much memory, and the limit of columns.

use super::*;

#[test]
fn a_file_with_many_columns_of_texts_fits_the_memory() {
    let importer = importer();
    // The first row has the headers.
    let lines: Vec<_> = (0..=WIDE_ROWS)
        .map(|row| wide_row(row).collect::<Vec<_>>().join(","))
        .collect();
    let file = admit_csv(&importer, lines.join("\n"));

    let staged = convert(&importer, file).unwrap();

    assert_eq!(staged.rows(), WIDE_ROWS as u64);
    assert_eq!(staged.columns().len(), WIDE_COLUMNS);
}

/// The engine collects the different texts of each column before it writes
/// them.
#[test]
fn repeated_texts_in_many_columns_fit_a_small_budget() {
    const NUM_ROWS: usize = 5_000;
    let importer = importer_with(Limits {
        memory_bytes: 128 * 1024 * 1024,
        ..Limits::for_import()
    });
    let names = (1..250).map(|column| format!("c{column}"));
    let mut lines = vec![iter::once("id".to_owned()).chain(names).collect::<Vec<_>>()];
    lines.extend((0..NUM_ROWS).map(|row| {
        let texts = (1..250).map(|column| format!("text {}", (row * 7 + column) % 100));
        iter::once(row.to_string()).chain(texts).collect()
    }));
    let lines: Vec<_> = lines.iter().map(|cells| cells.join(",")).collect();
    let file = admit_csv(&importer, lines.join("\n"));

    let staged = convert(&importer, file).unwrap();

    assert_eq!(staged.columns().len(), 250);
    assert_eq!(num_in_place(&importer, &staged, "id"), NUM_ROWS as u64);
}

#[test]
fn long_texts_fit_a_small_budget() {
    let importer = importer_with(limits_for_long_texts());
    let texts = different_texts(LONG_TEXTS, LONG_TEXT_BYTES);
    let lines: Vec<_> = iter::once("text".to_owned()).chain(texts).collect();
    let file = admit_csv(&importer, lines.join("\n"));

    let staged = convert(&importer, file).unwrap();

    assert_eq!(num_in_place(&importer, &staged, "text"), LONG_TEXTS);
}

#[test]
fn a_file_may_have_as_many_columns_as_the_limit_and_no_more() {
    let importer = importer_with(Limits {
        import_columns: 5,
        ..Limits::for_import()
    });
    for (contents, expected) in [
        ("a,b,c,d,e\n1,2,3,4,5\n", Ok(())),
        (
            "a,b,c,d,e,f\n1,2,3,4,5,6\n",
            Err(ImportError::ColumnLimit { columns: 6 }),
        ),
        // The engine detects nothing before the note is left out.
        (
            "a,b,c,d,e,f\n1,2,3,4,5,6\n1,2,3,4,5,6\n# note\n",
            Err(ImportError::ColumnLimit { columns: 6 }),
        ),
    ] {
        let file = admit_csv(&importer, contents);

        assert_eq!(both(&importer, file), [expected; 2]);
    }
}

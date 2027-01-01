//! Sheets with many columns or long texts, and the limits of an import.

use super::*;

/// The first 200 rows have more text than is written together in an import.
#[test]
fn a_preview_has_as_many_rows_when_they_are_long() {
    let importer = importer();
    let long = "x".repeat(200_000);
    let mut sheet = Sheet::new("Long");
    sheet.row(&[HEADER, "<c t=\"str\"><v>body</v></c>"]);
    for row in 0..201 {
        let id = format!("<c><v>{row}</v></c>");
        sheet.row(&[&id, &format!("<c t=\"str\"><v>{long}</v></c>")]);
    }
    let file = admit_workbook(&importer, &workbook(&[sheet]));

    let preview = inspect(&importer, file).unwrap();

    let shown = cells(&preview_batches(preview));
    let expected: Vec<_> = (0..200).map(|row: u32| row.to_string()).collect();
    assert_eq!(column(&shown, 0), expected);
}

#[test]
fn a_sheet_with_many_columns_of_texts_fits_the_memory() {
    let importer = importer();
    let mut sheet = Sheet::new("Wide");
    // The first row has the headers.
    for row in 0..=WIDE_ROWS {
        let cells = wide_row(row).map(|text| format!("<c t=\"str\"><v>{text}</v></c>"));
        sheet.row(&[&cells.collect::<String>()]);
    }
    let file = admit_workbook(&importer, &workbook(&[sheet]));

    let staged = convert(&importer, file).unwrap();

    assert_eq!(staged.rows(), WIDE_ROWS as u64);
    assert_eq!(staged.columns().len(), WIDE_COLUMNS);
}

/// The engine keeps room for every column of a table that it fills.
#[test]
fn a_sheet_with_many_columns_fits_a_small_budget() {
    const NUM_ROWS: u32 = 20_000;
    let importer = importer_with(Limits {
        memory_bytes: 128 * 1024 * 1024,
        ..Limits::for_import()
    });
    let file = admit_workbook(&importer, &workbook(&[numbers(NUM_ROWS, 250)]));

    let staged = convert(&importer, file).unwrap();

    assert_eq!(staged.columns().len(), 250);
    let in_place = query_staged(
        &importer,
        &staged,
        "SELECT count(*) FILTER (n0 = place AND n249 = place + 249)::VARCHAR \
         FROM (SELECT n0, n249, row_number() OVER () - 1 AS place FROM staged)",
    );
    assert_eq!(in_place, Some(NUM_ROWS.to_string()));
}

#[test]
fn long_texts_fit_a_small_budget() {
    let importer = importer_with(limits_for_long_texts());
    let sheet = long_texts(LONG_TEXTS, LONG_TEXT_BYTES);
    let file = admit_workbook(&importer, &workbook(&[sheet]));

    let staged = convert(&importer, file).unwrap();

    assert_eq!(num_in_place(&importer, &staged, "text"), LONG_TEXTS);
}

/// A person can hardly find such a value, so the reason has to name the
/// columns. Counted with its gaps, this table has 32,768 cells.
#[test]
fn a_column_far_to_the_right_is_named() {
    let mut sheet = Sheet::new("Forgotten");
    sheet.row(&[HEADER, "<c t=\"str\"><v>name</v></c>"]);
    sheet.row(&["<c><v>1</v></c>", "<c r=\"XFD2\"><v>7</v></c>"]);
    sheet.row(&["<c><v>2</v></c>"]);
    let bytes = workbook(&[sheet]);
    for workbook_cells in [Limits::for_import().workbook_cells, 10] {
        let importer = importer_with(Limits {
            import_columns: 5,
            workbook_cells,
            ..Limits::for_import()
        });
        let file = admit_workbook(&importer, &bytes);

        let expected = Err(ImportError::ColumnLimit { columns: 16_384 });
        assert_eq!(both(&importer, file), [expected; 2], "{workbook_cells}");
        importer.assert_nothing_left();
    }
}

#[test]
fn a_sheet_may_have_as_many_columns_as_the_limit_and_no_more() {
    let importer = importer_with(Limits {
        import_columns: 5,
        ..Limits::for_import()
    });
    for (num_columns, expected) in [
        (5, Ok(())),
        (6, Err(ImportError::ColumnLimit { columns: 6 })),
    ] {
        let file = admit_workbook(&importer, &workbook(&[numbers(3, num_columns)]));

        assert_eq!(both(&importer, file), [expected; 2]);
    }
}

/// Nothing stops the reader while it looks at a format, so a long one must not
/// take long. Here no bracket is ever closed.
#[test]
fn a_long_number_format_does_not_hold_up_the_import() {
    let importer = importer_with(Limits {
        run_time: Duration::from_secs(60),
        ..Limits::for_import()
    });
    let format = format!(";{}", "[".repeat(1024 * 1024));
    let mut parts = parts(&[numbers(1, 1)]);
    let mut others = parts.iter_mut();
    let (_, styles) = others.find(|(name, _)| name == "xl/styles.xml").unwrap();
    *styles = String::from_utf8_lossy(styles)
        .replace(
            "<cellXfs",
            &format!(
                "<numFmts><numFmt numFmtId=\"164\" formatCode=\"{format}\"/></numFmts><cellXfs"
            ),
        )
        .replace("numFmtId=\"14\"", "numFmtId=\"164\"")
        .into_bytes();
    let file = admit_workbook(&importer, &archive(&parts));

    assert_eq!(both(&importer, file), [Ok(()); 2]);
}

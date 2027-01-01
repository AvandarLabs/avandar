//! Workbooks give the same names, types and rows as on the web, and one cell
//! anywhere in a column can decide its type.

use std::time::Duration;

use avandar_query::{RowsBelow, WorkbookDetails};
use serde::Deserialize;

use super::{
    samples::{Sample, assert_samples_match, cells, lines, read_sample, sample, samples},
    workbook_files::{Sheet, archive, long_texts, numbers, parts, workbook},
    *,
};

const HEADER: &str = "<c t=\"str\"><v>id</v></c>";

/// What `expected.json` says about the sheets of a sample.
#[derive(Deserialize)]
struct SampleSheets {
    name: String,
    #[serde(default)]
    options: WorkbookOptions,
    /// Missing when the sample has an unknown sheet.
    sheets: Option<Vec<String>>,
    sheet: Option<String>,
}

fn admit_workbook(importer: &Fixture, bytes: &[u8]) -> FileHandle {
    importer.admit(&importer.store("book.xlsx", bytes)).unwrap()
}

fn admit_sample(importer: &Fixture, name: &str) -> FileHandle {
    let sample: Sample<WorkbookOptions> = sample("workbook", name);
    admit_workbook(importer, &read_sample(&sample))
}

fn types(staged: &StagedDataset) -> Vec<&str> {
    columns(staged.columns())
        .into_iter()
        .map(|(_, data_type)| data_type)
        .collect()
}

fn rows(importer: &Fixture, staged: &StagedDataset) -> Vec<Vec<Option<String>>> {
    let lines = lines(importer, staged);
    let rows = lines.iter();
    rows.map(|line| serde_json::from_str(line).unwrap())
        .collect()
}

fn column(rows: &[Vec<Option<String>>], index: usize) -> Vec<&str> {
    rows.iter()
        .map(|row| row[index].as_deref().unwrap())
        .collect()
}

fn details(details: &Details) -> &WorkbookDetails {
    match details {
        Details::Workbook(details) => details,
        Details::Csv(_) | Details::Parquet => panic!("not about a workbook"),
    }
}

#[test]
fn both_date_systems_give_the_same_dates() {
    let importer = importer();
    for name in ["dates-1900", "dates-1904"] {
        let staged = convert(&importer, admit_sample(&importer, name)).unwrap();

        assert_eq!(types(&staged)[..2], ["DATE", "TIMESTAMP"], "{name}");
        let rows = rows(&importer, &staged);
        assert_eq!(column(&rows, 0)[0], "2026-06-21", "{name}");
        assert_eq!(column(&rows, 1)[0], "2026-06-21 12:00:00", "{name}");
    }
}

#[test]
fn one_text_cell_keeps_every_code_of_its_column() {
    let importer = importer();

    let staged = convert(&importer, admit_sample(&importer, "mixed-codes")).unwrap();

    assert_eq!(types(&staged), ["VARCHAR"]);
    let rows = rows(&importer, &staged);
    assert_eq!(column(&rows, 0), ["0012", "2.5", "2026-01-05"]);
}

#[test]
fn every_workbook_sample_gives_the_recorded_columns_types_and_rows() {
    assert_samples_match(&samples("workbook"), ImportOptions::Workbook);
}

#[test]
fn a_preview_and_a_result_name_every_sheet_and_the_one_that_was_read() {
    let importer = importer();
    for expected in samples::<SampleSheets>("workbook") {
        let (Some(sheets), Some(sheet)) = (expected.sheets, expected.sheet) else {
            continue;
        };
        let name = expected.name;
        let file = admit_sample(&importer, &name);
        let options = ImportOptions::Workbook(expected.options);
        let job = ImportJob::default();

        let preview = importer.inspect(scope("a"), file, &options, &job).unwrap();
        let staged = importer.convert(scope("a"), file, &options, &job);

        let shown = details(&preview.details);
        assert_eq!((&shown.sheets, &shown.sheet), (&sheets, &sheet), "{name}");
        match staged {
            Ok(staged) => assert!(*details(staged.details()) == *shown, "{name}"),
            Err(error) => assert_eq!(error, ImportError::NoRows, "{name}"),
        }
    }
}

/// A preview has to look at every row for this.
#[test]
fn a_late_text_changes_the_type_in_the_preview_too() {
    let importer = importer();
    let mut sheet = Sheet::new("Codes");
    sheet.row(&["<c t=\"str\"><v>code</v></c>"]);
    for code in 1..=500 {
        sheet.row(&[&format!("<c><v>{code}</v></c>")]);
    }
    sheet.row(&["<c t=\"str\"><v>0012</v></c>"]);
    let file = admit_workbook(&importer, &workbook(&[sheet]));

    let preview = inspect(&importer, file).unwrap();
    let staged = convert(&importer, file).unwrap();

    assert_eq!(columns(&preview.columns), [("code", "VARCHAR")]);
    assert_eq!(types(&staged), ["VARCHAR"]);
    assert_eq!(staged.rows(), 501);
    let shown = cells(&preview_batches(preview));
    assert_eq!(shown.len(), 200);
    assert_eq!(rows(&importer, &staged)[..200], shown);
}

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

/// 18 digits, a number above 2^53 and its negative, each also beside text.
#[test]
fn whole_numbers_that_lose_digits_are_counted() {
    let importer = importer();
    let file = admit_sample(&importer, "long-numbers");

    let preview = inspect(&importer, file).unwrap();
    let staged = convert(&importer, file).unwrap();

    assert_eq!(details(&preview.details).rounded_numbers, 5);
    assert_eq!(details(staged.details()).rounded_numbers, 5);
    let exact = convert(&importer, admit_sample(&importer, "codes-beside-numbers")).unwrap();
    assert_eq!(details(exact.details()).rounded_numbers, 0);
}

/// One cell must not keep a person from importing the whole workbook.
#[test]
fn an_unknown_error_or_an_endless_number_is_text() {
    let importer = importer();
    for (cell, text) in [
        ("<c t=\"e\"><v>#SPILL!</v></c>", "#SPILL!"),
        ("<c t=\"e\"><v>#GETTING_DATA</v></c>", "#GETTING_DATA"),
        ("<c t=\"e\"><v>#ERROR!</v></c>", "#ERROR!"),
        ("<c><v>NaN</v></c>", "NaN"),
        ("<c><v>-Infinity</v></c>", "-inf"),
        ("<c><v>1e999</v></c>", "inf"),
    ] {
        let mut sheet = Sheet::new("Numbers");
        for row in [HEADER, "<c><v>1</v></c>", cell, "<c><v>3</v></c>"] {
            sheet.row(&[row]);
        }
        let file = admit_workbook(&importer, &workbook(&[sheet]));

        let staged = convert(&importer, file).unwrap();

        assert_eq!(types(&staged), ["VARCHAR"], "{cell}");
        let rows = rows(&importer, &staged);
        assert_eq!(column(&rows, 0), ["1", text, "3"], "{cell}");
    }
}

/// Each of these rows looks empty in Excel.
#[test]
fn rows_below_an_empty_row_are_counted() {
    let importer = importer();
    let rows_below = RowsBelow {
        first_row: 5,
        num_rows: 2,
    };
    for empty in [
        "<row></row>",
        "<row><c s=\"1\"/></row>",
        "<row><c t=\"inlineStr\"><is><t></t></is></c></row>",
        "<row><c t=\"str\"><v></v></c></row>",
        "<row><c t=\"str\"><f>\"\"</f><v></v></c></row>",
    ] {
        let mut sheet = Sheet::new("Two tables");
        for row in [HEADER, "<c><v>1</v></c>", "<c><v>2</v></c>"] {
            sheet.row(&[row]);
        }
        sheet.raw(empty);
        sheet.row(&["<c><v>5</v></c>", "<c><v>6</v></c>"]);
        sheet.raw(empty);
        sheet.row(&["<c><v>7</v></c>"]);
        let file = admit_workbook(&importer, &workbook(&[sheet]));

        let preview = inspect(&importer, file).unwrap();
        let staged = convert(&importer, file).unwrap();

        assert_eq!(staged.rows(), 2, "{empty}");
        assert_eq!(
            details(&preview.details).rows_below,
            Some(rows_below),
            "{empty}"
        );
        assert_eq!(
            details(staged.details()).rows_below,
            Some(rows_below),
            "{empty}"
        );
    }
}

/// The web refuses such a sheet.
#[test]
fn a_cell_is_in_the_row_that_its_own_reference_names() {
    let importer = importer();
    let mut sheet = Sheet::new("References");
    sheet.row(&[HEADER]);
    sheet.raw("<row r=\"2\"><c r=\"A2\"><v>1</v></c></row>");
    sheet.raw("<row r=\"9\"><c r=\"A3\"><v>2</v></c></row>");
    let file = admit_workbook(&importer, &workbook(&[sheet]));

    let staged = convert(&importer, file).unwrap();

    assert_eq!(column(&rows(&importer, &staged), 0), ["1", "2"]);
    assert_eq!(details(staged.details()).rows_below, None);
}

/// Such rows look empty in Excel, so the import leaves nothing out.
#[test]
fn rows_below_with_nothing_but_a_format_are_not_counted() {
    let importer = importer();
    let mut sheet = Sheet::new("Formatted");
    sheet.row(&[HEADER]);
    sheet.row(&["<c><v>1</v></c>"]);
    sheet.raw("<row></row>");
    for _ in 0..3 {
        sheet.row(&["<c s=\"1\"/>", "<c s=\"1\"/>"]);
    }
    let file = admit_workbook(&importer, &workbook(&[sheet]));

    let preview = inspect(&importer, file).unwrap();
    let staged = convert(&importer, file).unwrap();

    assert_eq!(staged.rows(), 1);
    assert_eq!(details(&preview.details).rows_below, None);
    assert_eq!(details(staged.details()).rows_below, None);
}

#[test]
fn rows_below_are_named_when_there_is_no_table() {
    let importer = importer();
    let mut sheet = Sheet::new("Title");
    sheet.row(&["<c t=\"str\"><v>Report</v></c>"]);
    sheet.raw("<row></row>");
    sheet.row(&[HEADER]);
    sheet.row(&["<c><v>1</v></c>"]);
    let file = admit_workbook(&importer, &workbook(&[sheet]));

    let preview = inspect(&importer, file).unwrap();

    assert!(preview.columns.is_empty());
    let rows_below = RowsBelow {
        first_row: 3,
        num_rows: 2,
    };
    assert_eq!(details(&preview.details).rows_below, Some(rows_below));
}

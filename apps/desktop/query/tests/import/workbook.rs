//! Workbooks give the same names, types and rows as on the web, and one cell
//! anywhere in a column can decide its type.

use avandar_query::WorkbookDetails;
use serde::Deserialize;

use super::{
    samples::{Sample, assert_samples_match, cells, lines, read_sample, sample, samples},
    workbook_files::{Sheet, workbook},
    *,
};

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

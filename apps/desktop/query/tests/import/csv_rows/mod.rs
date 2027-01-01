//! Which rows and values of a CSV file arrive, and which ones are listed.
//! A row is kept as the file has it, or it is in the list. Nothing in between.

mod cells;
mod changed_values;
mod headers;
mod large;
mod notes;
mod seconds_and_years;

use super::{
    csv::{admit_csv, column, convert_csv, csv_details},
    samples::{cells, lines},
    *,
};

/// The reasons and the texts of the listed rows.
fn listed(staged: &StagedDataset) -> Vec<[String; 2]> {
    let pages = csv_details(staged).rejected_rows.clone();
    let batches: Vec<_> = pages.into_iter().flat_map(batches).collect();
    let Some(batch) = batches.first() else {
        return Vec::new();
    };
    let places = ["error_type", "csv_line"].map(|name| batch.schema().index_of(name).unwrap());
    cells(&batches)
        .into_iter()
        .map(|row| places.map(|place| row[place].clone().unwrap()))
        .collect()
}

/// Imports a text and returns its last rows and what is listed.
fn last_rows(text: &str, options: CsvOptions, num_rows: usize) -> (Vec<String>, Vec<[String; 2]>) {
    let importer = importer();
    let staged = convert_csv(&importer, admit_csv(&importer, text), options).unwrap();
    let mut rows = lines(&importer, &staged);
    let last = rows.split_off(rows.len() - num_rows);
    (last, listed(&staged))
}

/// The names of the columns, the rows, and what is listed.
type Table = (Vec<String>, Vec<String>, Vec<[String; 2]>);

fn read(text: &str, options: CsvOptions) -> Result<Table, ImportError> {
    let importer = importer();
    let staged = convert_csv(&importer, admit_csv(&importer, text), options)?;
    let names = names(&staged).into_iter().map(str::to_owned).collect();
    Ok((names, lines(&importer, &staged), listed(&staged)))
}

fn listed_as(reason: &str, texts: &[&str]) -> Vec<[String; 2]> {
    let texts = texts.iter();
    texts
        .map(|text| [reason.to_owned(), (*text).to_owned()])
        .collect()
}

fn escaped_by_a_backslash() -> CsvOptions {
    CsvOptions {
        escape: Some("\\".into()),
        ..CsvOptions::default()
    }
}

/// The engine would round these numbers, cut these dates and times, save some
/// dates in the first century, and make nothing of the other texts, all without
/// a word.
#[test]
fn a_late_value_that_its_type_would_change_is_listed() {
    let columns = |data_type: &str| CsvOptions {
        columns: vec![column("id", "BIGINT"), column("v", data_type)],
        ..CsvOptions::default()
    };
    let detected = CsvOptions::default;
    let fractions = [
        "2.0000000000000004",
        "2.00000000000000001",
        "0.0000000000000001",
        "1e-16",
    ];
    for (first, options, changed, kept) in [
        (
            "5",
            detected(),
            ["1.5", "9007199254740993.5"].as_slice(),
            ["7.0", "1e3", "2.000000000000000000", "1.50000000000000E+02"].as_slice(),
        ),
        ("5", detected(), &fractions, &["2"]),
        (
            "5",
            columns("DECIMAL"),
            &fractions[..3],
            &["2.5", "0.001", "2.50000000000000000"],
        ),
        (
            "2026-07-05T04:30:00Z",
            detected(),
            &[
                "unknown",
                "2026-13-05T04:30:00Z",
                "26-07-25T10:00:00Z",
                "26-07-25T10:00:00+0200",
            ],
            &["2026-07-05T04:30:00Z", "", "0001-01-01T00:00:00Z"],
        ),
        (
            "2026-01-01",
            columns("DATE"),
            &["2026-01-02 10:30:00", "2026-01-03x", "26-07-25"],
            &["2026-01-04", " 2026-01-05 ", "0001-01-01", "0026-07-25"],
        ),
        (
            "25/07/2026",
            detected(),
            &["25/07/26", "25/07/202"],
            &["25/07/0026", "01/01/0001"],
        ),
        (
            "2026-01-01 10:00:00",
            columns("TIMESTAMP"),
            &["2026-01-02 10:30:00+02", "none", "26-07-25 10:00:00"],
            &["2026-01-02 10:30:00", "2026-01-03", "0001-01-01 00:00:00"],
        ),
        (
            "10:00:00",
            detected(),
            &["10:30:00 PM", "2026-01-02 10:30:00"],
            &["10:30:00", "1:02:03"],
        ),
    ] {
        let rows = |id: u32, values: &[&str]| {
            let rows = values.iter().map(|value| format!("{id},{value}\n"));
            rows.collect::<Vec<_>>().concat()
        };
        let before = format!("1,{first}\n").repeat(20_500);
        let text = format!("id,v\n{before}{}{}", rows(2, changed), rows(3, kept));

        let (last, listed) = last_rows(&text, options, kept.len() + 1);

        let changed: Vec<_> = changed.iter().map(|value| format!("2,{value}")).collect();
        let changed: Vec<_> = changed.iter().map(String::as_str).collect();
        assert_eq!(listed, listed_as("CAST", &changed), "{first}");
        assert!(last[0].starts_with(r#"["1""#), "{first}");
        assert!(
            last[1..].iter().all(|row| row.starts_with(r#"["3""#)),
            "{first}"
        );
    }
}

/// An empty format is none.
const NO_FORMAT: &str = "";

/// Imports texts with a format. Checks the values of those in `kept`, and that
/// those in `changed` are listed.
fn assert_changes(data_type: &str, format: &str, kept: &[(&str, &str)], changed: &[&str]) {
    let options = CsvOptions {
        columns: vec![column("id", "BIGINT"), column("v", data_type)],
        date_format: Some(format.into()),
        timestamp_format: Some(format.into()),
        ..CsvOptions::default()
    };
    let texts = kept.iter().map(|(text, _)| text).chain(changed);
    let rows: Vec<_> = texts.map(|text| format!("1,{text}\n")).collect();

    let (_, rows, listed) = read(&format!("id,v\n{}", rows.concat()), options).unwrap();

    let expected = kept.iter();
    let expected: Vec<_> = expected
        .map(|(_, value)| format!(r#"["1","{value}"]"#))
        .collect();
    assert_eq!(rows, expected, "{data_type}, {format}");
    let changed: Vec<_> = changed.iter().map(|text| format!("1,{text}")).collect();
    let changed: Vec<_> = changed.iter().map(String::as_str).collect();
    assert_eq!(listed, listed_as("CAST", &changed), "{data_type}, {format}");
}

fn from_the_first_line() -> CsvOptions {
    CsvOptions {
        skip_rows: Some(0),
        ..CsvOptions::default()
    }
}

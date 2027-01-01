//! The list of the lines that are no rows.

use super::*;

/// The rejected rows of a sample, with every value as text.
fn rejected(sample_name: &str) -> (Vec<String>, Vec<Vec<Option<String>>>) {
    let importer = importer();
    let sample = sample(sample_name);
    let file = admit_csv(&importer, read_sample(&sample));
    let staged = convert_csv(&importer, file, sample.options).unwrap();
    let pages = csv_details(&staged).rejected_rows.clone();
    let batches: Vec<_> = pages.into_iter().flat_map(batches).collect();
    let schema = batches[0].schema();
    let names = schema.fields().iter().map(|field| field.name().clone());
    (names.collect(), cells(&batches))
}

#[test]
fn a_line_that_is_no_row_is_reported_with_its_number_and_its_reason() {
    let (names, uneven) = rejected("uneven-rows-late");
    let (_, wrong_types) = rejected("type-changes-late");
    let (_, none) = rejected("several-lines");

    let place = |name: &str| names.iter().position(|other| other == name).unwrap();
    let places = ["line", "column_name", "error_type", "csv_line"].map(place);
    let shown = |rows: &[Vec<Option<String>>]| -> Vec<[String; 4]> {
        let rows = rows.iter();
        rows.map(|row| places.map(|place| row[place].clone().unwrap_or_default()))
            .collect()
    };
    assert_eq!(
        shown(&uneven),
        [
            ["20502", "b", "MISSING COLUMNS", "3"],
            ["20503", "", "TOO MANY COLUMNS", "4,5,6"],
        ]
    );
    assert_eq!(
        shown(&wrong_types),
        [
            ["20502", "amount", "CAST", "2.5"],
            ["20503", "amount", "CAST", "none"],
        ]
    );
    assert!(none.is_empty());
    assert!(
        !names.iter().any(|name| name == "error_message"),
        "the engine's own words left the helper"
    );
}

#[test]
fn a_line_with_two_wrong_cells_is_reported_twice_with_the_same_number() {
    let importer = importer();
    let file = admit_csv(&importer, format!("a,b\n{}x,y\n", "1,2\n".repeat(20_500)));

    let staged = convert(&importer, file).unwrap();

    let pages = csv_details(&staged).rejected_rows.clone();
    let batches: Vec<_> = pages.into_iter().flat_map(batches).collect();
    let line = batches[0].schema().index_of("line").unwrap();
    let lines: Vec<_> = cells(&batches)
        .into_iter()
        .map(|mut row| row.swap_remove(line).unwrap())
        .collect();
    assert_eq!(lines, ["20502", "20502"]);
}

/// The two cells differ by one byte, so any cut of them falls inside a
/// character of one.
#[test]
fn a_long_cell_of_the_wrong_type_is_listed() {
    let importer = importer();
    let rows = "1\n".repeat(20_500);
    let options = CsvOptions {
        comment: Some("#".into()),
        ..CsvOptions::default()
    };

    let results = ["", "x"].map(|start| {
        let cell = format!("{start}{}", "é".repeat(6_000));
        let file = admit_csv(&importer, format!("amount\n{rows}{cell}\n"));
        convert_csv(&importer, file, options.clone())
            .map(|staged| (staged.rows(), csv_details(&staged).num_rejected_rows))
    });

    assert_eq!(results, [Ok((20_500, 1)); 2]);
}

#[test]
fn a_long_line_that_is_no_row_is_reported_by_its_start() {
    let importer = importer();
    let long_cell = "x".repeat(1_000_000);
    let rows = "1,a\n".repeat(20_500);
    let file = admit_csv(&importer, format!("id,name\n{rows}none,{long_cell}\n"));

    let staged = convert(&importer, file).unwrap();

    let pages = csv_details(&staged).rejected_rows.clone();
    let rejected = cells(&pages.into_iter().flat_map(batches).collect::<Vec<_>>());
    let line = rejected[0].last().unwrap().as_deref().unwrap();
    assert!(line.starts_with("none,xxx"));
    assert_eq!(line.len(), 10_000);
}

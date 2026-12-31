//! What a CSV file becomes. `tests/data/native-import/expected.json` says it
//! for every sample, and the web app is tested against the same file.

use avandar_query::{Column, CsvDetails};

use super::{
    samples::{self, Sample, assert_samples_match, cells, lines, read_sample, samples, texts_of},
    *,
};

fn sample(name: &str) -> Sample<CsvOptions> {
    samples::sample("csv", name)
}

#[test]
fn every_csv_sample_gives_the_recorded_columns_types_and_rows() {
    assert_samples_match(&samples("csv"), ImportOptions::Csv);
}

fn admit_csv(importer: &Fixture, contents: impl AsRef<[u8]>) -> FileHandle {
    let path = importer.store("file.csv", contents.as_ref());
    importer.admit(&path).unwrap()
}

fn convert_csv(
    importer: &Fixture,
    file: FileHandle,
    options: CsvOptions,
) -> Result<StagedDataset, ImportError> {
    let options = ImportOptions::Csv(options);
    importer.convert(scope("a"), file, &options, &ImportJob::default())
}

fn csv_details(staged: &StagedDataset) -> &CsvDetails {
    match staged.details() {
        Details::Csv(details) => details,
        Details::Workbook(_) | Details::Parquet => panic!("the file is CSV"),
    }
}

/// Imports one column of moments and returns them in microseconds.
fn moments(rows: &str) -> Vec<i64> {
    let importer = importer();
    let file = admit_csv(&importer, format!("moment\n{rows}"));
    let staged = convert(&importer, file).unwrap();
    let select = "SELECT epoch_us(moment)::VARCHAR FROM staged";
    texts_of(&read_staged(&importer, &staged, select))
        .iter()
        .map(|moment| moment.parse().unwrap())
        .collect()
}

/// Proves something only where the computer's zone is not UTC.
#[test]
fn a_saved_moment_does_not_depend_on_the_computers_zone() {
    assert_eq!(
        moments("2026-07-05T04:30:00Z\n2026-07-05T04:30:00\n"),
        [1_783_225_800_000_000; 2]
    );
}

/// The text, and its UTF-16 form in both byte orders.
fn in_every_encoding(text: &str) -> [Vec<u8>; 3] {
    let units = || "\u{feff}".encode_utf16().chain(text.encode_utf16());
    [
        text.into(),
        units().flat_map(u16::to_le_bytes).collect(),
        units().flat_map(u16::to_be_bytes).collect(),
    ]
}

/// Long enough that some characters lie across two pieces of the file.
#[test]
fn a_long_file_is_the_same_in_every_encoding() {
    const ROWS: usize = 80_000;
    let importer = importer();
    let text = format!("a\n{}", "🦠\n".repeat(ROWS));

    for contents in in_every_encoding(&text) {
        let staged = convert(&importer, admit_csv(&importer, contents)).unwrap();

        assert_eq!(lines(&importer, &staged), vec![r#"["🦠"]"#; ROWS]);
    }
}

#[test]
fn an_invalid_character_at_the_very_end_refuses_the_file() {
    let importer = importer();
    let [utf8, little_endian, _] = in_every_encoding("a\n🦠");
    for contents in [
        &utf8[..utf8.len() - 1],
        &little_endian[..little_endian.len() - 1],
    ] {
        let results = both(&importer, admit_csv(&importer, contents));

        assert_eq!(results, [Err(ImportError::UnsupportedEncoding); 2]);
    }
    importer.assert_nothing_left();
}

#[test]
fn a_file_with_nothing_but_a_byte_order_mark_has_no_rows() {
    let importer = importer();
    let [_, little_endian, big_endian] = in_every_encoding("");
    for contents in ["\u{feff}".into(), little_endian, big_endian] {
        let results = both(&importer, admit_csv(&importer, contents));

        assert_eq!(results, [Err(ImportError::NoRows); 2]);
    }
}

/// The file is searched for quotes in four places, and these lie elsewhere.
#[test]
fn quotes_that_no_search_finds_still_hold_their_cells_together() {
    const ROWS: usize = 120_000;
    const PLACE: usize = 55_000;
    let importer = importer();
    let mut rows = vec!["1,x"; ROWS];
    rows[PLACE] = "2,\"y, z\"";
    rows[PLACE + 1] = "3,\"two\nlines\"";
    let file = admit_csv(&importer, format!("a,b\n{}\n", rows.join("\n")));

    let staged = convert(&importer, file).unwrap();

    let lines = lines(&importer, &staged);
    assert_eq!(lines.len(), ROWS);
    assert_eq!(
        lines[PLACE - 1..PLACE + 3],
        [
            r#"["1","x"]"#,
            r#"["2","y, z"]"#,
            r#"["3","two\nlines"]"#,
            r#"["1","x"]"#
        ]
    );
}

#[cfg(unix)]
#[test]
fn only_the_result_of_a_decoded_file_is_kept() {
    let importer = importer();
    let [_, contents, _] = in_every_encoding("a\n1\n");

    let _staged = convert(&importer, admit_csv(&importer, contents)).unwrap();

    let [scratch] = &scratch_folders(&importer)[..] else {
        panic!("there is one result");
    };
    let names: Vec<_> = fs::read_dir(scratch)
        .unwrap()
        .map(|entry| entry.unwrap().file_name())
        .collect();
    assert_eq!(names, ["staged.parquet"]);
}

#[test]
fn cancelling_while_a_file_is_decoded_leaves_no_file() {
    let importer = importer();
    let [_, contents, _] = in_every_encoding(&format!("a\n{}", "🦠\n".repeat(8_000_000)));
    let file = admit_csv(&importer, contents);
    let job = ImportJob::default();

    let result = thread::scope(|threads| {
        let import = threads.spawn(|| convert_with(&importer, file, &job));
        wait_until("nothing was decoded", || {
            let mut folders = scratch_folders(&importer).into_iter();
            folders.any(|folder| folder.join("decoded.csv").exists())
        });
        job.cancel();
        import.join().unwrap()
    });

    assert_eq!(result.err(), Some(ImportError::Cancelled));
    importer.assert_nothing_left();
}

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
    assert_eq!(shown(&wrong_types), [["20503", "amount", "CAST", "none"]]);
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

/// The engine cannot keep a rejected line that it cuts inside a character. That
/// is never the fault of what the person chose.
#[test]
fn a_line_that_the_engine_cuts_inside_a_character_is_not_blamed_on_the_options() {
    let importer = importer();
    let rows = "1\n".repeat(20_500);
    let options = CsvOptions {
        comment: Some("#".into()),
        ..CsvOptions::default()
    };

    let results = ["", "x"].map(|start| {
        let cell = format!("{start}{}", "é".repeat(6_000));
        let file = admit_csv(&importer, format!("amount\n{rows}{cell}\n"));
        convert_csv(&importer, file, options.clone()).map(|staged| staged.rows())
    });

    assert_eq!(results, [Ok(20_500), Err(ImportError::BrokenFile)]);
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

#[test]
fn the_dialect_has_what_was_chosen_and_what_was_detected() {
    let importer = importer();
    let dialect_of = |name| {
        let sample = sample(name);
        let file = admit_csv(&importer, read_sample(&sample));
        let staged = convert_csv(&importer, file, sample.options).unwrap();
        csv_details(&staged).dialect.clone()
    };

    let chosen = dialect_of("options");
    let detected = dialect_of("windows-line-ends");
    let late = dialect_of("quotes-late");

    assert_eq!((chosen.skip_rows, chosen.delimiter.as_str()), (2, ";"));
    assert_eq!(chosen.quote.as_deref(), Some("'"));
    assert_eq!(chosen.comment.as_deref(), Some("#"));
    assert_eq!(chosen.date_format.as_deref(), Some("%d/%m/%Y"));
    assert_eq!(
        columns(&chosen.columns),
        [("name", "VARCHAR"), ("visit", "DATE"), ("notes", "VARCHAR")]
    );
    assert!(detected.has_header);
    assert_eq!(detected.delimiter, ",");
    assert_eq!(detected.newline_delimiter.as_deref(), Some(r"\r\n"));
    assert_eq!(
        columns(&detected.columns),
        [("id", "BIGINT"), ("note", "VARCHAR")]
    );
    for dialect in [detected, late] {
        assert_eq!(dialect.quote.as_deref(), Some("\""));
        assert_eq!(dialect.escape.as_deref(), Some("\""));
    }
}

fn column(name: &str, data_type: &str) -> Column {
    Column {
        name: name.into(),
        data_type: data_type.into(),
    }
}

#[test]
fn options_that_the_engine_refuses_are_named_as_the_reason() {
    let importer = importer();
    let file = admit_csv(&importer, "id,name\n1,a\n2,b\n");
    let some = |text: &str| Some(text.to_owned());
    let default = CsvOptions::default;
    for (what, options) in [
        (
            "an unknown type",
            CsvOptions {
                columns: vec![column("id", "NUMBER OF CASES"), column("name", "VARCHAR")],
                ..default()
            },
        ),
        (
            "a type that would end the statement",
            CsvOptions {
                columns: vec![column("id", "BIGINT'}); SELECT 1; --")],
                ..default()
            },
        ),
        (
            "a long delimiter",
            CsvOptions {
                delimiter: some("abcde"),
                ..default()
            },
        ),
        (
            "a long quote",
            CsvOptions {
                quote: some("ab"),
                ..default()
            },
        ),
        (
            "a quote that is the delimiter",
            CsvOptions {
                quote: some(","),
                ..default()
            },
        ),
        (
            "a date format",
            CsvOptions {
                date_format: some("%Q"),
                ..default()
            },
        ),
        (
            "a delimiter with a zero byte",
            CsvOptions {
                delimiter: some("\0"),
                ..default()
            },
        ),
        (
            "a column name with a zero byte",
            CsvOptions {
                columns: vec![column("i\0d", "BIGINT"), column("name", "VARCHAR")],
                ..default()
            },
        ),
        (
            "more rows than the file has",
            CsvOptions {
                skip_rows: Some(100),
                ..default()
            },
        ),
        (
            "columns that take more than one message",
            CsvOptions {
                columns: vec![column("id", "BIGINT"); 40_000],
                ..default()
            },
        ),
    ] {
        let options = ImportOptions::Csv(options);
        let job = ImportJob::default();
        let preview = importer.inspect(scope("a"), file, &options, &job);
        let staged = importer.convert(scope("a"), file, &options, &job);

        assert_eq!(preview.err(), Some(ImportError::InvalidOptions), "{what}");
        assert_eq!(staged.err(), Some(ImportError::InvalidOptions), "{what}");
    }
    importer.assert_nothing_left();
}

/// A quote in a name or an option must not end the text around it.
#[test]
fn names_and_options_are_taken_as_they_are() {
    let importer = importer();
    let file = admit_csv(&importer, "it's,\"say \"\"hi\"\"\"\n1,2\n");
    let columns_given = vec![column("it's", "BIGINT"), column("x', 'y", "VARCHAR")];

    let detected = convert(&importer, file).unwrap();
    let given = convert_csv(
        &importer,
        file,
        CsvOptions {
            columns: columns_given,
            ..CsvOptions::default()
        },
    )
    .unwrap();

    assert_eq!(
        columns(detected.columns()),
        [("it's", "BIGINT"), ("say \"hi\"", "BIGINT")]
    );
    assert_eq!(
        columns(given.columns()),
        [("it's", "BIGINT"), ("x', 'y", "VARCHAR")]
    );
}

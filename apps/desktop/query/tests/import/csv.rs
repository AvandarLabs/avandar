//! What a CSV file becomes. `tests/data/native-import/expected.json` says it
//! for every sample, and the web app is tested against the same file.

use avandar_query::{Column, CsvDetails};

use super::{
    samples::{self, Sample, assert_samples_match, cells, lines, read_sample, samples, texts_of},
    workbook_files::different_texts,
    *,
};

fn sample(name: &str) -> Sample<CsvOptions> {
    samples::sample("csv", name)
}

#[test]
fn every_csv_sample_gives_the_recorded_columns_types_and_rows() {
    assert_samples_match(&samples("csv"), ImportOptions::Csv);
}

pub fn admit_csv(importer: &Fixture, contents: impl AsRef<[u8]>) -> FileHandle {
    let path = importer.store("file.csv", contents.as_ref());
    importer.admit(&path).unwrap()
}

pub fn convert_csv(
    importer: &Fixture,
    file: FileHandle,
    options: CsvOptions,
) -> Result<StagedDataset, ImportError> {
    let options = ImportOptions::Csv(options);
    importer.convert(scope("a"), file, &options, &ImportJob::default())
}

pub fn csv_details(staged: &StagedDataset) -> &CsvDetails {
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

/// The two cells differ by one byte, so any cut of them falls inside a character
/// of one.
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

/// The engine collects the different texts of each column before it writes them.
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

#[test]
fn a_blank_cell_before_a_comment_keeps_its_row() {
    let importer = importer();
    let rows = "1,a\n".repeat(20_500);
    let options = CsvOptions {
        comment: Some("#".into()),
        ..CsvOptions::default()
    };
    for spaces in [" ", "   "] {
        let text = format!("id,name\n{rows}2,{spaces}# note\n3,b\n");
        let file = admit_csv(&importer, text);

        let staged = convert_csv(&importer, file, options.clone()).unwrap();

        assert_eq!(staged.rows(), 20_502, "{spaces:?}");
        let row = &lines(&importer, &staged)[20_500];
        assert_eq!(row, &format!(r#"["2","{spaces}"]"#));
    }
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

pub fn column(name: &str, data_type: &str) -> Column {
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
            "a delimiter that is a line end",
            CsvOptions {
                delimiter: some("\n"),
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
            "two columns with one name",
            CsvOptions {
                columns: vec![column("id", "BIGINT"), column("ID", "VARCHAR")],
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

/// Read with such a delimiter, the quotation marks of the file look broken.
#[test]
fn a_mark_that_is_too_long_is_the_reason_also_in_a_file_with_quotes() {
    let importer = importer();
    let file = admit_csv(&importer, "\"id\",\"name\"\n\"1\",\"a\"\n\"2\",\"b\"\n");
    for place in 0..4 {
        let long = |mark| (place == mark).then(|| "abcde".to_owned());
        let options = ImportOptions::Csv(CsvOptions {
            delimiter: long(0),
            quote: long(1),
            escape: long(2),
            comment: long(3),
            ..CsvOptions::default()
        });

        let job = ImportJob::default();
        let preview = importer.inspect(scope("a"), file, &options, &job);
        let staged = importer.convert(scope("a"), file, &options, &job);

        assert_eq!(preview.err(), Some(ImportError::InvalidOptions), "{place}");
        assert_eq!(staged.err(), Some(ImportError::InvalidOptions), "{place}");
    }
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

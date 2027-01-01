//! What the dialect of an import has, and what is wrong with options.

use super::*;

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

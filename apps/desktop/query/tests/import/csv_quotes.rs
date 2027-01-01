//! What quotation marks and line ends do to a CSV file, also where the engine
//! would cut it into parts.

use super::{
    csv::{admit_csv, column, convert_csv, csv_details},
    samples::{cells, lines},
    *,
};

/// Both ways to read a file with `options`, without what they return.
fn both_with(
    importer: &Importer,
    file: FileHandle,
    options: CsvOptions,
) -> [Result<(), ImportError>; 2] {
    let options = ImportOptions::Csv(options);
    let job = ImportJob::default();
    [
        importer.inspect(scope("a"), file, &options, &job).map(drop),
        importer.convert(scope("a"), file, &options, &job).map(drop),
    ]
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

#[test]
fn a_broken_quotation_mark_refuses_the_file_and_names_its_line() {
    let importer = importer();
    let long = "é".repeat(6_000);
    for broken in [
        "\"abc".to_owned(),
        "\"he said \"hi\" there\"".to_owned(),
        // The engine cuts one of these two inside a character.
        format!("\"a \"b\" {long}\""),
        format!("\"ax \"b\" {long}\""),
    ] {
        let (before, after) = ("1,a\n".repeat(20_500), "1,a\n".repeat(500));
        let file = admit_csv(&importer, format!("id,name\n{before}1,{broken}\n{after}"));

        let result = convert(&importer, file);

        assert_eq!(result.err(), Some(ImportError::BrokenLine { line: 20_502 }));
    }
    importer.assert_nothing_left();
}

/// The engine then finds no row at all, and does not detect the options again.
#[test]
fn a_broken_quotation_mark_at_the_start_of_a_file_names_its_line_too() {
    let importer = importer();
    let after = "1,a\n".repeat(500);
    for (text, line) in [
        (format!("id,name\n1,\"abc\n{after}"), 2),
        ("id,name\n1,\"a\"b\n2,\"c\"d\n".to_owned(), 2),
        (format!("\"id\"x,name\n{after}"), 1),
        (format!("\"id,name\n{after}"), 1),
    ] {
        let file = admit_csv(&importer, &text);

        let result = convert(&importer, file);

        let expected = ImportError::BrokenLine { line };
        assert_eq!(result.err(), Some(expected), "{}", &text[..12]);
    }
}

/// The engine makes one cell of each and leaves out the quotation marks inside
/// it. It would also take the two rows after the last one into that cell.
#[test]
fn a_cell_with_two_quoted_parts_refuses_the_file() {
    let importer = importer();
    let rows = "1,a\n".repeat(20_500);
    for cell in ["\"New York\" \"NY\"", "\"size 5\" \"\n2,b\n3,c\""] {
        for (before, line) in [("", 2), (rows.as_str(), 20_502)] {
            let file = admit_csv(&importer, format!("id,name\n{before}1,{cell}\n{rows}"));

            let result = convert(&importer, file);

            let expected = ImportError::BrokenLine { line };
            assert_eq!(result.err(), Some(expected), "{cell}, line {line}");
        }
    }
    importer.assert_nothing_left();
}

/// The engine leaves out the rows above the table and the header in its own
/// way. At a fault there it goes on at its next buffer, after 32,000,000 bytes.
#[test]
fn a_fault_above_the_table_costs_no_row_in_silence() {
    let importer = importer();
    let small = "1,a\n".repeat(500);
    let large = long_row().repeat(330_000);
    let skip = |skip_rows| CsvOptions {
        skip_rows,
        ..CsvOptions::default()
    };
    let line_1 = ImportError::BrokenLine { line: 1 };
    for (above, rows, skip_rows, expected) in [
        ("\"x\"y\n", &small, Some(1), line_1),
        ("\"x\"y\n", &large, Some(1), line_1),
        // The engine finds this title itself.
        ("\"Clinic \"North\" report\"\n", &small, None, line_1),
        ("\"Clinic \"North\" report\"\n", &large, None, line_1),
        ("\"Clinic\n", &large, None, line_1),
        // Line 2 does not end like the rows.
        ("a\nreport\r\n", &large, Some(2), ImportError::BrokenFile),
    ] {
        let file = admit_csv(&importer, format!("{above}id,name\n{rows}"));

        let result = convert_csv(&importer, file, skip(skip_rows));

        assert_eq!(
            result.err(),
            Some(expected),
            "{above:?}, {} bytes",
            rows.len()
        );
    }
    importer.assert_nothing_left();
}

/// The engine then does not detect the options, and its words are about them.
#[test]
fn a_fault_above_the_table_is_not_blamed_on_the_options() {
    let importer = importer();
    let skip = |skip_rows| CsvOptions {
        skip_rows: Some(skip_rows),
        ..CsvOptions::default()
    };
    let line_1 = ImportError::BrokenLine { line: 1 };
    for (above, num_rows, skip_rows, expected) in [
        ("\"Clinic\n", 500, 1, line_1),
        ("a\nreport\r\n", 500, 2, ImportError::BrokenFile),
        ("a\nreport\r\n", 30_000, 2, ImportError::BrokenFile),
    ] {
        let rows = "1,a\n".repeat(num_rows);
        let file = admit_csv(&importer, format!("{above}id,name\n{rows}"));

        let results = both_with(&importer, file, skip(skip_rows));

        assert_eq!(results, [Err(expected); 2], "{above:?}, {num_rows} rows");
    }
    importer.assert_nothing_left();
}

#[test]
fn a_second_kind_of_line_end_in_a_late_row_is_not_blamed_on_the_options() {
    let importer = importer();
    let rows = "1,a\n".repeat(30_000);
    let file = admit_csv(&importer, format!("t\nid,name\n{rows}1,b\r\n"));
    let options = CsvOptions {
        skip_rows: Some(1),
        ..CsvOptions::default()
    };

    let result = convert_csv(&importer, file, options);

    assert_eq!(result.err(), Some(ImportError::BrokenFile));
}

/// The engine detects the options from these rows, and at such a line it says
/// only that nothing fits them.
#[test]
fn a_second_kind_of_line_end_in_an_early_row_is_not_blamed_on_the_options() {
    let importer = importer();
    let rows = "1,a\n".repeat(100);
    let file = admit_csv(&importer, format!("t\nid,name\n{rows}1,b\r\n{rows}"));
    let options = CsvOptions {
        skip_rows: Some(1),
        ..CsvOptions::default()
    };

    let results = both_with(&importer, file, options);

    assert_eq!(results, [Err(ImportError::BrokenFile); 2]);
    importer.assert_nothing_left();
}

/// With a wrong mark, the line ends inside the cells look like those of rows,
/// and they are of another kind.
#[test]
fn a_wrong_mark_is_the_reason_also_when_cells_have_line_ends() {
    let importer = importer();
    let refused = Err(ImportError::InvalidOptions);
    for (delimiter, chosen_delimiter, chosen_quote, expected) in [
        (";", ";", None, Ok(())),
        (",", ";", None, refused),
        (";", ",", None, refused),
        (",", ";", Some("\""), refused),
        (";", ",", Some("\""), refused),
        (",", ",", Some("'"), refused),
        (";", ";", Some("'"), refused),
    ] {
        let rows = format!("1{delimiter}\"a\n\nb\"\r\n").repeat(100);
        let file = admit_csv(&importer, format!("id{delimiter}name\r\n{rows}"));
        let options = CsvOptions {
            delimiter: Some(chosen_delimiter.into()),
            quote: chosen_quote.map(str::to_owned),
            ..CsvOptions::default()
        };

        let results = both_with(&importer, file, options);

        let what = format!("{delimiter} read with {chosen_delimiter} and {chosen_quote:?}");
        assert_eq!(results, [expected; 2], "{what}");
    }
    importer.assert_nothing_left();
}

/// With this delimiter the first cell goes on after its closing quote.
#[test]
fn quoted_cells_that_the_chosen_delimiter_does_not_divide_name_their_line() {
    let importer = importer();
    let file = admit_csv(&importer, "\"id\",\"name\"\n\"1\",\"a\"\n");
    let options = CsvOptions {
        delimiter: Some(";".into()),
        quote: Some("\"".into()),
        ..CsvOptions::default()
    };

    let results = both_with(&importer, file, options);

    assert_eq!(results, [Err(ImportError::BrokenLine { line: 1 }); 2]);
    importer.assert_nothing_left();
}

/// Two of three columns keep no row in a strict attempt, so a relaxed one
/// follows. It would take all lines between the two quotes for one cell.
#[test]
fn a_relaxed_attempt_refuses_a_broken_quotation_mark_too() {
    let importer = importer();
    let rows = "1,a,b\n".repeat(20_500);
    let text = format!("id,name,x\n{rows}1,\"he said \"hi\",b\n{rows}1,\"a, b\",b\n");
    let options = CsvOptions {
        columns: vec![column("id", "BIGINT"), column("name", "VARCHAR")],
        ..CsvOptions::default()
    };

    let result = convert_csv(&importer, admit_csv(&importer, text), options);

    assert_eq!(result.err(), Some(ImportError::BrokenLine { line: 20_502 }));
}

fn long_row() -> String {
    format!("1,{}\n", "x".repeat(97))
}

/// Rows up to a valid cell of 402 lines, which lies across the first place
/// where the engine would cut the file. Its lines look like rows. Also returns
/// how many rows stand before the cell.
fn text_across_a_cut() -> (String, usize) {
    const CUT: usize = 8_000_000;
    let cell = format!("2,\"\n{}\"\n", "7,b\n".repeat(400));
    let num_rows = (CUT - cell.len() / 2) / long_row().len();
    let rows = long_row().repeat(num_rows);
    (format!("id,name\n{rows}{cell}"), num_rows)
}

fn num_rejected(staged: &StagedDataset) -> usize {
    let pages = csv_details(staged).rejected_rows.clone();
    let batches = pages.into_iter().flat_map(batches);
    batches.map(|batch| batch.num_rows()).sum()
}

#[test]
fn a_cell_across_a_cut_of_the_engine_costs_no_row() {
    let importer = importer();
    let (text, num_before) = text_across_a_cut();
    let rest = long_row().repeat(25_000);
    let file = admit_csv(&importer, format!("{text}{rest}9,end\n"));

    let staged = convert(&importer, file).unwrap();

    let lines = lines(&importer, &staged);
    assert_eq!(lines.len(), num_before + 25_002);
    assert!(lines[num_before].starts_with(r#"["2","\n7,b\n"#));
    assert_eq!(lines.last().unwrap(), r#"["9","end"]"#);
    assert_eq!(num_rejected(&staged), 0);
}

#[test]
fn a_long_cell_whose_lines_look_like_rows_invents_no_row() {
    /// Enough that the engine would cut the file in the middle of the cell.
    const ROWS_BEFORE: usize = 1_597_999;
    let importer = importer();
    let before = "1x,y\n".repeat(ROWS_BEFORE);
    let cell = format!("2x,\"{}\"\n", "p,q\n".repeat(5_000));
    let after = "3x,z\n".repeat(22_000);
    let file = admit_csv(&importer, format!("a,b\n{before}{cell}{after}"));

    let staged = convert(&importer, file).unwrap();

    assert_eq!((staged.rows(), num_rejected(&staged)), (1_620_000, 0));
}

#[test]
fn a_quote_that_is_never_closed_refuses_a_large_file_too() {
    let importer = importer();
    let (text, num_before) = text_across_a_cut();
    let rest = long_row().repeat(5_000);
    let file = admit_csv(&importer, format!("{text}3,\"abc\n{rest}"));

    let result = convert(&importer, file);

    // The header, the rows, the lines of the valid cell and this one.
    let line = 1 + num_before as u64 + 402 + 1;
    assert_eq!(result.err(), Some(ImportError::BrokenLine { line }));
}

/// The engine counts rows and says 20,505 for this one.
#[test]
fn a_rejected_row_has_its_lines_in_the_file() {
    let importer = importer();
    let two_lines = "1,\"a\nb\"\n".repeat(3);
    let rows = "1,a\n".repeat(20_500);
    let text = format!("id,name\n{two_lines}{rows}x,\"c\nd\"\n");

    let staged = convert(&importer, admit_csv(&importer, text)).unwrap();

    let pages = csv_details(&staged).rejected_rows.clone();
    let batches: Vec<_> = pages.into_iter().flat_map(batches).collect();
    let places = ["line", "last_line"].map(|name| batches[0].schema().index_of(name).unwrap());
    let shown: Vec<_> = cells(&batches)
        .into_iter()
        .map(|row| places.map(|place| row[place].clone().unwrap()))
        .collect();
    assert_eq!(shown, [["20508", "20509"]]);
}

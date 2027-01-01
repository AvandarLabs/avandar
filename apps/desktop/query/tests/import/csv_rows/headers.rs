//! Where a table starts, and what its header is.

use super::*;

/// The engine starts the table at the first of the widest rows.
#[test]
fn rows_above_the_header_are_listed() {
    let importer = importer();
    let file = admit_csv(&importer, "id,name\n1,a\n2,b,x\n3,c,y\n");

    let detected = convert(&importer, file).unwrap();
    let options = ImportOptions::Csv(CsvOptions::default());
    let preview = importer.inspect(scope("a"), file, &options, &ImportJob::default());
    let chosen = convert_csv(&importer, file, from_the_first_line()).unwrap();

    assert_eq!(names(&detected), ["2", "b", "x"]);
    assert_eq!(lines(&importer, &detected), [r#"["3","c","y"]"#]);
    assert_eq!(
        listed(&detected),
        listed_as("ABOVE HEADER", &["id,name", "1,a"])
    );
    let Details::Csv(shown) = preview.unwrap().details else {
        panic!("the file is CSV");
    };
    for details in [csv_details(&detected), &shown] {
        let counts = (details.num_rows_above, details.num_rejected_rows);
        assert_eq!(counts, (2, 0));
    }
    // A person who says where the table starts gets that table.
    assert_eq!(names(&chosen), ["id", "name"]);
    assert_eq!(lines(&importer, &chosen), [r#"["1","a"]"#]);
    assert_eq!(
        listed(&chosen),
        listed_as("TOO MANY COLUMNS", &["2,b,x", "3,c,y"])
    );
    assert_eq!(csv_details(&chosen).num_rows_above, 0);
}

#[test]
fn a_chosen_start_of_the_table_is_its_header() {
    let rows = "1,a\n".repeat(10);
    let wider = format!("id,name\n{rows}2,b,x\n{rows}");

    let detected = read(&wider, CsvOptions::default());
    let (names, kept, listed) = read(&wider, from_the_first_line()).unwrap();

    assert_eq!(detected.err(), Some(ImportError::BrokenFile));
    assert_eq!((names, kept.len()), (vec!["id".into(), "name".into()], 20));
    assert_eq!(listed, listed_as("TOO MANY COLUMNS", &["2,b,x"]));
}

#[test]
fn a_chosen_first_line_is_the_header_only_when_another_one_is_like_it() {
    let text = "Clinics\nid,name\n1,a\n2,b\n";

    let alone = [text, "id,name,x\n1,a\n"].map(|text| read(text, from_the_first_line()).err());
    let (names, rows, listed) = read(&format!("{text}# end\n"), from_the_first_line()).unwrap();

    assert_eq!(alone, [Some(ImportError::InvalidOptions); 2]);
    assert_eq!(names, ["Clinics"]);
    assert_eq!(rows, [r##"["# end"]"##]);
    let others = ["id,name", "1,a", "2,b"];
    assert_eq!(listed, listed_as("TOO MANY COLUMNS", &others));
}

#[test]
fn skipped_lines_can_hold_anything() {
    for (above, skip_rows) in [
        ("\"x\"y\n", 1),
        ("\"Clinic\n", 1),
        ("a\nreport\r\n", 2),
        ("\"Clinic\nreport\"\n", 2),
    ] {
        let rows = "1,a\n".repeat(20_500);
        let options = CsvOptions {
            skip_rows: Some(skip_rows),
            ..CsvOptions::default()
        };
        let importer = importer();
        let file = admit_csv(&importer, format!("{above}id,name\n{rows}"));

        let staged = convert_csv(&importer, file, options).unwrap();

        assert_eq!(
            (staged.rows(), names(&staged)),
            (20_500, vec!["id", "name"]),
            "{above:?}"
        );
    }
}

/// So the number means the same as the one that a person chooses.
#[test]
fn the_detected_rows_above_the_table_are_counted_in_lines() {
    let importer = importer();
    let text = "\"Clinic\nreport\"\nid,name\n1,a\n2,b\n";
    let file = admit_csv(&importer, text);
    let detected = convert(&importer, file).unwrap();
    let skip_rows = csv_details(&detected).dialect.skip_rows;
    let options = CsvOptions {
        skip_rows: Some(skip_rows),
        ..CsvOptions::default()
    };

    let chosen = convert_csv(&importer, file, options).unwrap();

    assert_eq!(skip_rows, 2);
    assert_eq!(lines(&importer, &chosen), lines(&importer, &detected));
}

/// The engine takes the first line end for the one of every row, also when it
/// stands in quotes.
#[test]
fn a_column_name_can_have_a_line_break() {
    let importer = importer();
    for end in ["\r\n", "\n", "\r"] {
        for inner in ["\n", "\r\n", "\r"] {
            let name = format!("Name{inner}(first and last)");
            let text = format!("Timestamp,\"{name}\"{end}10,x{end}11,y{end}");

            let staged = convert(&importer, admit_csv(&importer, text)).unwrap();

            assert_eq!(staged.rows(), 2, "{name:?}, {end:?}");
            assert_eq!(names(&staged), ["Timestamp", &name], "{end:?}");
        }
    }
}

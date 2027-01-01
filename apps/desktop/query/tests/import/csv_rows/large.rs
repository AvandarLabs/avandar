//! Large, wide and odd tables.

use super::*;

/// The engine reads 32,000,000 bytes at a time, and changes or loses a cell
/// that lies across two of them.
#[test]
fn no_cell_changes_where_the_engine_would_cut_the_file() {
    const CUT: usize = 32_000_000;
    let bars = CsvOptions {
        delimiter: Some("||".into()),
        ..CsvOptions::default()
    };
    for (delimiter, options, before, after, value) in [
        (",", CsvOptions::default(), "\"New York\" ", " ", "New York"),
        (
            "||",
            bars,
            "\"say \"\"hi",
            "\"\" now\"",
            "say \\\"hi\\\" now",
        ),
    ] {
        let row = |length| format!("1{delimiter}{}{delimiter}k\n", "x".repeat(length));
        let mut text = format!("id{delimiter}city{delimiter}k\n");
        let start = format!("2{delimiter}{before}");
        // One more row fills the rest up to the cut inside the cell.
        let left = CUT - text.len() - start.len() - row(0).len();
        text += &row(1_000).repeat(left / row(1_000).len());
        let filler = CUT - text.len() - start.len() - row(0).len();
        text += &row(filler);
        text += &start;
        assert_eq!(text.len(), CUT);
        let rest = format!("{after}{delimiter}q\n3{delimiter}d{delimiter}q\n");

        let (last, listed) = last_rows(&(text + &rest), options, 2);

        let expected = [
            format!(r#"["2","{value}","q"]"#),
            r#"["3","d","q"]"#.to_owned(),
        ];
        assert_eq!(last, expected);
        assert!(listed.is_empty());
    }
}

/// Nothing may depend on what is wrong with a row.
#[test]
fn the_list_has_the_first_rows_that_are_kept_out() {
    let (rows, late) = ("1,5\n".repeat(20_500), "2,1.5\n3\n".repeat(1_500));
    let text = format!("id,v\n{rows}{late}");

    let (_, listed) = last_rows(&text, CsvOptions::default(), 1);

    let of_two = [["CAST", "2,1.5"], ["MISSING COLUMNS", "3"]];
    let expected = of_two.iter().cycle().take(1_001);
    assert!(listed.iter().eq(expected));
}

/// The result has a `DOUBLE` in place of a `HUGEINT`, which Parquet lacks.
#[test]
fn what_was_read_is_counted_in_a_preview_too() {
    let importer = importer();
    // The last number is not in the table, so it does not count as rounded.
    let text = "id,v\n1,5\n12345678901234567890,6\n12345678901234567891,x\n";
    let file = admit_csv(&importer, text);
    for data_type in ["DOUBLE", "HUGEINT"] {
        let options = CsvOptions {
            columns: vec![column("id", data_type), column("v", "BIGINT")],
            ..CsvOptions::default()
        };

        let staged = convert_csv(&importer, file, options.clone()).unwrap();
        let options = ImportOptions::Csv(options);
        let preview = importer.inspect(scope("a"), file, &options, &ImportJob::default());

        let Details::Csv(shown) = preview.unwrap().details else {
            panic!("the file is CSV");
        };
        for details in [csv_details(&staged), &shown] {
            let counts = (details.rounded_numbers, details.num_rejected_rows);
            assert_eq!(counts, (1, 1), "{data_type}");
        }
    }
}

/// The warning about long numbers is counted in each group of 20,480 rows. A
/// group can have no number to count.
#[test]
fn a_group_of_rows_with_only_blank_numbers_is_kept() {
    let importer = importer();
    let text = format!("v\n{}\"\"\n", "1.1\n".repeat(20_480));

    let staged = convert(&importer, admit_csv(&importer, text)).unwrap();

    assert_eq!(staged.rows(), 20_481);
    let rows = lines(&importer, &staged);
    assert_eq!(rows.last().unwrap(), "[null]");
    assert_eq!(csv_details(&staged).rounded_numbers, 0);
    assert!(listed(&staged).is_empty());
}

#[test]
fn a_group_of_rows_in_which_none_fits_only_lists_them() {
    let importer = importer();
    let text = format!("id,v\n{}2,unknown\n", "1,1.5\n".repeat(20_480));

    let staged = convert(&importer, admit_csv(&importer, text)).unwrap();

    assert_eq!(staged.rows(), 20_480);
    assert_eq!(listed(&staged), listed_as("CAST", &["2,unknown"]));
}

fn whole_and_decimal_numbers() -> CsvOptions {
    CsvOptions {
        columns: vec![column("id", "BIGINT"), column("v", "DOUBLE")],
        ..CsvOptions::default()
    }
}

#[test]
fn a_column_of_numbers_that_is_blank_throughout_is_kept() {
    let importer = importer();
    let file = admit_csv(&importer, "id,v\n1,\n2,\n");
    let options = whole_and_decimal_numbers();

    let staged = convert_csv(&importer, file, options.clone()).unwrap();
    let options = ImportOptions::Csv(options);
    let preview = importer.inspect(scope("a"), file, &options, &ImportJob::default());

    let expected = ["1", "2"].map(|id| format!(r#"["{id}",null]"#));
    assert_eq!(lines(&importer, &staged), expected);
    let shown = cells(&preview_batches(preview.unwrap()));
    let expected = ["1", "2"].map(|id| vec![Some(id.to_owned()), None]);
    assert_eq!(shown, expected);
}

#[test]
fn a_file_of_numbers_in_which_no_row_fits_has_no_rows() {
    let importer = importer();
    let file = admit_csv(&importer, "id,v\n1,x\n2,y\n");
    let options = whole_and_decimal_numbers();

    let staged = convert_csv(&importer, file, options.clone());
    let options = ImportOptions::Csv(options);
    let preview = importer.inspect(scope("a"), file, &options, &ImportJob::default());

    let preview = preview.unwrap();
    let Details::Csv(shown) = &preview.details else {
        panic!("the file is CSV");
    };
    assert_eq!(shown.num_rejected_rows, 2);
    assert!(cells(&preview_batches(preview)).is_empty());
    assert_eq!(staged.map(drop), Err(ImportError::NoRows));
}

/// The engine refuses an expression with more than 1,000 levels.
#[test]
fn rounded_numbers_are_counted_in_a_table_with_many_columns() {
    let importer = importer();
    let names: Vec<_> = (0..1_000).map(|number| format!("n{number}")).collect();
    let row = |cell| [cell; 1_000].join(",");
    let text = format!(
        "{}\n{}\n{}\n{}\n",
        names.join(","),
        row("1.5"),
        row("12345678901234567"),
        row("x")
    );
    let options = CsvOptions {
        columns: names.iter().map(|name| column(name, "DOUBLE")).collect(),
        ..CsvOptions::default()
    };

    let staged = convert_csv(&importer, admit_csv(&importer, text), options).unwrap();

    let details = csv_details(&staged);
    assert_eq!(staged.rows(), 2);
    assert_eq!(details.rounded_numbers, 1_000);
    assert_eq!(details.num_rejected_rows, 1);
}

/// The engine has no positive number for it.
#[test]
fn the_smallest_number_of_all_is_kept() {
    let importer = importer();
    let file = admit_csv(&importer, format!("id\n{}\n", i128::MIN));
    let options = CsvOptions {
        columns: vec![column("id", "HUGEINT")],
        ..CsvOptions::default()
    };

    let staged = convert_csv(&importer, file, options).unwrap();

    assert_eq!(staged.rows(), 1);
    assert_eq!(csv_details(&staged).rounded_numbers, 1);
}

/// The engine detects one format of moments for a file. It never uses that for
/// a column whose moments have a zone.
#[test]
fn the_format_of_one_column_keeps_out_no_row_because_of_another() {
    let rows = "25/07/2026 10:00:00,2026-07-25T10:00:00Z\n".repeat(3);

    let (last, listed) = last_rows(&format!("a,b\n{rows}"), CsvOptions::default(), 3);

    let expected = r#"["2026-07-25 10:00:00","2026-07-25 10:00:00"]"#;
    assert_eq!(last, [expected; 3]);
    assert!(listed.is_empty());
}

/// The types of the columns come from a limited number of bytes. The last row
/// is one that the engine would look at if only rows counted.
#[test]
fn the_sample_ends_after_much_text() {
    let importer = importer();
    let long = "x".repeat(1_000_000);
    let rows: Vec<_> = (0..40).map(|id| format!("{id},{long}")).collect();
    let file = admit_csv(&importer, format!("id,body\n{}\nnone,y\n", rows.join("\n")));

    let staged = convert(&importer, file).unwrap();

    assert_eq!(columns(staged.columns())[0], ("id", "BIGINT"));
    assert_eq!(listed(&staged), listed_as("CAST", &["none,y"]));
    assert_eq!(staged.rows(), 40);
}

#[test]
fn a_row_that_is_too_long_is_listed_by_its_start() {
    for num_before in [3, 20_500] {
        let rows = "1,a\n".repeat(num_before);
        let text = format!("id,name\n{rows}2,{}\n3,c\n", "x".repeat(2_000_001));

        let (last, listed) = last_rows(&text, CsvOptions::default(), 2);

        assert_eq!(last, [r#"["1","a"]"#, r#"["3","c"]"#]);
        let start = format!("2,{}", "x".repeat(9_998));
        assert_eq!(listed, [["LINE SIZE OVER MAXIMUM".to_owned(), start]]);
    }
}

/// The engine counts the quotes around and inside the cells of a row too, and
/// detects nothing in a file with such a row.
#[test]
fn a_row_is_kept_when_only_its_quotes_make_it_too_long() {
    for num_bytes in [1_999_999, 2_000_000, 2_000_001, 2_400_000] {
        for num_before in [3, 20_500] {
            let rows = "1,a\n".repeat(num_before);
            let filler = "x".repeat(num_bytes - 1_500_004);
            let quotes = "\"\"".repeat(750_000);
            let row = format!("2,\"{filler}{quotes}\"");
            assert_eq!(row.len(), num_bytes);

            let text = format!("id,name\n{rows}{row}\n3,c\n");
            let (last, listed) = last_rows(&text, CsvOptions::default(), 2);

            let quotes = "\\\"".repeat(750_000);
            let expected = format!(r#"["2","{filler}{quotes}"]"#);
            // The texts are too long to print.
            let is_kept = last == [expected, r#"["3","c"]"#.to_owned()];
            assert!(is_kept, "{num_bytes} bytes after {num_before} rows");
            assert!(listed.is_empty());
        }
    }
}

#[test]
fn a_quote_that_was_chosen_is_doubled_inside_its_cells() {
    for num_before in [1, 20_500] {
        let rows = "1,'a'\n".repeat(num_before);
        let text = format!("id,name\n{rows}2,'it''s'\n3,'say \"hi\" now'\n");
        let options = CsvOptions {
            quote: Some("'".into()),
            ..CsvOptions::default()
        };

        let (last, listed) = last_rows(&text, options, 2);

        assert_eq!(last, [r#"["2","it's"]"#, r#"["3","say \"hi\" now"]"#]);
        assert!(listed.is_empty());
    }
}

#[test]
fn a_header_is_found_below_empty_lines_and_with_blanks_around_its_names() {
    for (text, expected) in [
        (" id , \"name\" \n1,a\n", ["id", "name"].as_slice()),
        ("\tid\t,name\n1,a\n", &["\tid\t", "name"]),
        ("\n\nid\n1\n", &["id"]),
        ("\n\nid,name\n1,a\n", &["id", "name"]),
        ("id,,name\n1,a,b\n", &["id", "column1", "name"]),
    ] {
        let importer = importer();

        let staged = convert(&importer, admit_csv(&importer, text)).unwrap();

        assert_eq!((staged.rows(), names(&staged)), (1, expected.to_vec()));
    }
}

#[test]
fn an_empty_line_is_a_row_only_in_a_table_with_one_column() {
    for (text, expected) in [
        ("a\n1\n\n2\n", [r#"["1"]"#, "[null]", r#"["2"]"#].as_slice()),
        ("a,b\n1,2\n\n3,4\n", &[r#"["1","2"]"#, r#"["3","4"]"#]),
    ] {
        let importer = importer();

        let staged = convert(&importer, admit_csv(&importer, text)).unwrap();

        assert_eq!(lines(&importer, &staged), expected);
        assert!(listed(&staged).is_empty());
    }
}

#[test]
fn an_indented_comment_is_no_row_where_a_space_is_the_delimiter() {
    let options = CsvOptions {
        delimiter: Some(" ".into()),
        comment: Some("#".into()),
        ..CsvOptions::default()
    };

    let (rows, listed) = last_rows("id name\n1 a\n # note\n  # note\n2 b\n", options, 2);

    assert_eq!(rows, [r#"["1","a"]"#, r#"["2","b"]"#]);
    assert!(listed.is_empty(), "{listed:?}");
}

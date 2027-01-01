//! Notes above and below a table.

use super::*;

#[test]
fn notes_are_listed_above_and_below_the_table() {
    let rows: Vec<_> = (0..30).map(|n| format!("{n},n{n},5\n")).collect();
    let rows = rows.concat();
    let text = format!(
        "# made by a, b, c, d\n# x\nid,name,score\n{rows}# checked\n{rows}# source: survey\n"
    );
    let importer = importer();
    let file = admit_csv(&importer, text);

    let staged = convert(&importer, file).unwrap();

    assert_eq!(
        (staged.rows(), names(&staged)),
        (60, vec!["id", "name", "score"])
    );
    let details = csv_details(&staged);
    assert_eq!((details.dialect.skip_rows, details.num_rows_above), (2, 2));
    let mut expected = listed_as("ABOVE HEADER", &["# made by a, b, c, d", "# x"]);
    expected.extend(listed_as(
        "MISSING COLUMNS",
        &["# checked", "# source: survey"],
    ));
    assert_eq!(listed(&staged), expected);
}

#[test]
fn empty_lines_between_notes_above_the_table_are_left_out_too() {
    let importer = importer();
    let rows = "1,a,5\n".repeat(30);
    let text = format!("# a\r\n\r\n# b, c\n\nid,name,score\n{rows}# end\n");

    let staged = convert(&importer, admit_csv(&importer, text)).unwrap();

    assert_eq!(staged.rows(), 30);
    assert_eq!(names(&staged), ["id", "name", "score"]);
    assert_eq!(csv_details(&staged).dialect.skip_rows, 4);
}

#[test]
fn notes_between_a_title_and_the_header_are_listed_too() {
    let importer = importer();
    let rows = "1,a,5\n".repeat(30);
    let columns = ["id", "name", "score"].map(|name| column(name, "VARCHAR"));
    for (above, num_lines, others) in [
        (
            "Survey of clinics\n# source: x\n",
            2,
            ["Survey of clinics", "# source: x"].as_slice(),
        ),
        (
            "# a, b\nSurvey of clinics\n# c, d\n\n# e\nReport\n# f\n\n",
            8,
            &[
                "# a, b",
                "Survey of clinics",
                "# c, d",
                "# e",
                "Report",
                "# f",
            ],
        ),
    ] {
        let text = format!("{above}id,name,score\n{rows}# end\n");
        let file = admit_csv(&importer, text);
        for columns in [&[], columns.as_slice()] {
            let options = CsvOptions {
                columns: columns.to_vec(),
                ..CsvOptions::default()
            };

            let staged = convert_csv(&importer, file, options).unwrap();

            assert_eq!(staged.rows(), 30, "{above:?}");
            assert_eq!(names(&staged), ["id", "name", "score"]);
            let details = csv_details(&staged);
            assert_eq!(details.dialect.skip_rows, num_lines);
            assert_eq!(details.num_rows_above, others.len() as u64);
            let mut expected = listed_as("ABOVE HEADER", others);
            expected.extend(listed_as("MISSING COLUMNS", &["# end"]));
            assert_eq!(listed(&staged), expected);
        }
    }
}

/// A note can have as many cells as the table, or more.
#[test]
fn notes_do_not_decide_where_the_table_starts() {
    for (above, below) in [
        (["# source: x, 2026", "# y"].as_slice(), [].as_slice()),
        (&["# source: x, 2026", ""], &[]),
        (&[], &["# source: x, y, 2026"]),
        (&["# y"], &["# source: x, y, 2026", "# a, b, c"]),
    ] {
        let lines = [above, &["id,name", "1,a", "2,b"], below].concat();

        let (names, rows, listed) = read(&lines.join("\n"), CsvOptions::default()).unwrap();

        assert_eq!(names, ["id", "name"], "{above:?}, {below:?}");
        assert_eq!(rows, [r#"["1","a"]"#, r#"["2","b"]"#]);
        let above: Vec<_> = above
            .iter()
            .copied()
            .filter(|line| !line.is_empty())
            .collect();
        let mut expected = listed_as("ABOVE HEADER", &above);
        expected.extend(listed_as("TOO MANY COLUMNS", below));
        assert_eq!(listed, expected);
    }
}

/// It stands directly above the rows that are like it.
#[test]
fn a_header_that_starts_like_a_note_stays() {
    for (above, header, rows) in [
        ([].as_slice(), "#id,name", ["1,a", "2,b"].as_slice()),
        (&[], "#,name", &["1,a", "2,b"]),
        (
            &["##meta one", "##meta, two, 2"],
            "#id,name",
            &["1,a", "2,b"],
        ),
        (&["# made by x"], "id,name", &["1,a", "2,b"]),
        (&[], "#tag,count", &["#covid,5", "#flu,6", "measles,7"]),
    ] {
        let lines = [above, &[header], rows, &["# end"]].concat();

        let (names, kept, listed) = read(&lines.join("\n"), CsvOptions::default()).unwrap();

        assert_eq!(names.join(","), header);
        assert_eq!(kept.len(), rows.len(), "{header}");
        let mut expected = listed_as("ABOVE HEADER", above);
        expected.extend(listed_as("MISSING COLUMNS", &["# end"]));
        assert_eq!(listed, expected);
    }
}

/// Its cells are counted with the quotation marks of the table below it.
#[test]
fn a_header_that_starts_like_a_note_can_have_other_quotation_marks() {
    let text = "#id,'name, full'\n1,'a, b'\n2,'c, d'\n";

    let (names, rows, listed) = read(text, CsvOptions::default()).unwrap();

    assert_eq!(names, ["#id", "name, full"]);
    assert_eq!(rows, [r#"["1","a, b"]"#, r#"["2","c, d"]"#]);
    assert!(listed.is_empty());
}

/// Nobody can tell it from a note then, so the person sees it in the list.
#[test]
fn a_header_above_a_note_is_listed_and_can_be_chosen() {
    let rows = ["1,a", "2,b"];
    for (note, reason) in [
        ("# x", "MISSING COLUMNS"),
        ("# a, b, c", "TOO MANY COLUMNS"),
    ] {
        let text = format!("#id,name\n{note}\n1,a\n2,b\n");

        let detected = read(&text, CsvOptions::default()).unwrap();
        let chosen = read(&text, from_the_first_line()).unwrap();

        assert_eq!(detected.0.join(","), rows[0]);
        assert_eq!(detected.2, listed_as("ABOVE HEADER", &["#id,name", note]));
        assert_eq!(chosen.0, ["#id", "name"]);
        assert_eq!(chosen.1, [r#"["1","a"]"#, r#"["2","b"]"#]);
        assert_eq!(chosen.2, listed_as(reason, &[note]));
    }
}

/// The quotation mark can take the header and rows into the note.
#[test]
fn quotation_marks_count_in_a_note_too() {
    let (note, table) = ("# sizes, \"nominal", "id,name,score\n1,a,5\n2,b,5\n");
    let broken = format!("{note}\n{table}");
    let skipped = CsvOptions {
        skip_rows: Some(1),
        ..CsvOptions::default()
    };
    let over_lines = format!("{note}\nid,name,score\n1,a\"");

    let refused = read(&broken, CsvOptions::default());
    let (names, rows, _) = read(&broken, skipped).unwrap();
    let (_, _, listed) = read(&format!("{over_lines}\n{table}"), CsvOptions::default()).unwrap();

    assert_eq!(refused.err(), Some(ImportError::BrokenLine { line: 1 }));
    assert_eq!((names.len(), rows.len()), (3, 2));
    assert_eq!(listed, listed_as("ABOVE HEADER", &[&over_lines]));
}

#[test]
fn a_chosen_mark_makes_no_row_a_note() {
    let chosen = |delimiter: Option<&str>, quote: Option<&str>| CsvOptions {
        delimiter: delimiter.map(str::to_owned),
        quote: quote.map(str::to_owned),
        ..CsvOptions::default()
    };
    for (rows, options) in [
        (["a#b", "#1", "2#c#x", "3#d#y"], chosen(Some("#"), None)),
        (
            ["#a#,b", "#1#,x", "2,c,y", "3,d,z"],
            chosen(None, Some("#")),
        ),
    ] {
        let (names, kept, listed) = read(&rows.join("\n"), options).unwrap();

        assert_eq!((names.len(), kept.len()), (3, 1), "{rows:?}");
        assert_eq!(listed, listed_as("ABOVE HEADER", &rows[..2]));
    }
}

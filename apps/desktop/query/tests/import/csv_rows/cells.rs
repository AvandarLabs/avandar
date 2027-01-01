//! Cells that quotes, escapes, line ends and comment marks could change.

use super::*;

/// The engine would leave out every backslash in quotes.
#[test]
fn a_backslash_that_escapes_nothing_stays_in_its_cell() {
    let text = concat!(
        "id,\"a\\b\"\n",
        "1,\"C:\\temp\"\n",
        "2,\"x\\ny\"\n",
        "3,\"a\\\"b\"\n",
        "4,\"a\\\\b\"\n",
        "5,\"a\\\nb\"\n",
        "6,\"\\\"C:\\temp\\\", x\"\n",
    );

    let (names, rows, listed) = read(text, escaped_by_a_backslash()).unwrap();

    assert_eq!(names, ["id", "a\\b"]);
    let cells = [
        "C:\\temp",
        "x\\ny",
        "a\"b",
        "a\\b",
        "a\\\nb",
        "\"C:\\temp\", x",
    ];
    let ids = ["1", "2", "3", "4", "5", "6"];
    let expected = ids.iter().zip(cells);
    let expected: Vec<_> = expected
        .map(|(id, cell)| serde_json::to_string(&[id, cell]).unwrap())
        .collect();
    assert_eq!(rows, expected);
    assert!(listed.is_empty());
}

/// The engine gets such a row with every escape doubled, and detects nothing in
/// a file with a row that is too long.
#[test]
fn a_row_is_kept_when_only_its_escapes_make_it_too_long() {
    let cell = r"\x".repeat(900_000);
    let text = format!("id,name\n1,a\n2,\"{cell}\"\n3,c\n");

    let (last, listed) = last_rows(&text, escaped_by_a_backslash(), 2);

    let expected = serde_json::to_string(&["2", &cell]).unwrap();
    // The texts are too long to print.
    assert!(last == [expected, r#"["3","c"]"#.to_owned()]);
    assert!(listed.is_empty());
}

#[test]
fn quotes_behind_a_backslash_are_found() {
    for (cell, expected) in [(r#""x\"y, z""#, "x\"y, z"), (r"'x\'y, z'", "x'y, z")] {
        let text = format!("id,name\n1,a\n2,{cell}\n3,b\n");

        let (names, rows, listed) = read(&text, CsvOptions::default()).unwrap();

        assert_eq!(names, ["id", "name"]);
        let expected = serde_json::to_string(&["2", expected]).unwrap();
        assert_eq!(rows, [r#"["1","a"]"#, &expected, r#"["3","b"]"#]);
        assert!(listed.is_empty());
    }
}

/// No way to read these files fits all their rows.
#[test]
fn a_broken_quotation_mark_still_names_its_line() {
    for (text, line) in [
        ("id,name\n1,a\n2,\"he said \"hi\" there\"\n", 3),
        ("id,name\n1,\"x\\\"y, z\"\n2,\"C:\\dir\\\"\n", 2),
        ("id,name\n1,\"x\\\"y, z\"\n2,\"a \"\"b\"\" c\"\n", 2),
    ] {
        let result = read(text, CsvOptions::default());

        assert_eq!(
            result.err(),
            Some(ImportError::BrokenLine { line }),
            "{text}"
        );
    }
}

/// The engine cuts some of these texts. Others it cannot write to the result,
/// which has no negative interval, none with a part of a millisecond and no
/// more than 2^32 milliseconds beside the days.
#[test]
fn a_time_or_an_interval_that_would_change_is_listed() {
    for (data_type, kept, changed) in [
        (
            "TIME",
            [
                ("10:30", "10:30:00"),
                ("1:2:3", "01:02:03"),
                ("10:30:", "10:30:00"),
                ("10:30:00.", "10:30:00"),
                (" 10:30:00.123456 ", "10:30:00.123456"),
            ]
            .as_slice(),
            [
                "10:30:00:15",
                "10:30:00.5.7",
                "10:30:00.5:7",
                "10:30:005",
                "10:30:00Z",
                "100:30",
            ]
            .as_slice(),
        ),
        (
            "INTERVAL",
            &[
                ("1:30", "01:30:00"),
                ("1193:02:47.295", "1193:02:47.295"),
                ("0:00:01.5000000", "00:00:01.5"),
                ("5.5", "00:00:05.5"),
                ("1 day 02:00:00", "1 day 02:00:00"),
                (
                    "@ 2 Years 3 mons 1day2hours ",
                    "2 years 3 months 1 day 02:00:00",
                ),
                ("1.5 hours", "01:30:00"),
                ("1.25 days 0.5 m", "1 day 06:00:30"),
                ("1.25 years", "1 year 3 months"),
                ("1.5 months", "1 month 15 days"),
                ("2000 us", "00:00:00.002"),
            ],
            &[
                "1193:02:47.296",
                "1500:00:00",
                "2000 hours",
                "0:00:01.000500",
                "0:00:01.0000004",
                "1:30:00 PM",
                "1:30:00:15",
                "1:30:005",
                "1:30:00 ago",
                "1 day ago",
                "-1:30:00",
                "1 month -1 day",
                "1.0005 seconds",
                "1.0000001 seconds",
                "1.0005 ms",
                "999.5 us",
                "1.3 years",
                "0.33 months",
                "unknown",
            ],
        ),
    ] {
        let options = CsvOptions {
            columns: vec![column("id", "BIGINT"), column("v", data_type)],
            ..CsvOptions::default()
        };
        let texts = kept.iter().map(|(text, _)| text).chain(changed);
        let rows: Vec<_> = texts.map(|text| format!("1,{text}\n")).collect();

        let (rows, listed) = last_rows(&format!("id,v\n{}", rows.concat()), options, kept.len());

        let expected: Vec<_> = kept
            .iter()
            .map(|(_, value)| format!(r#"["1","{value}"]"#))
            .collect();
        assert_eq!(rows, expected);
        let expected: Vec<_> = changed
            .iter()
            .map(|text| ["CAST".to_owned(), format!("1,{text}")])
            .collect();
        assert_eq!(listed, expected);
    }
}

#[test]
fn all_rows_that_are_kept_out_are_counted() {
    let importer = importer();
    let (rows, late) = ("1,5\n".repeat(20_500), "2,1.5\n3\n".repeat(1_500));
    let file = admit_csv(&importer, format!("id,v\n{rows}{late}"));

    let staged = convert(&importer, file).unwrap();

    assert_eq!(staged.rows(), 20_500);
    assert_eq!(csv_details(&staged).num_rejected_rows, 3_000);
    assert_eq!(listed(&staged).len(), 1_001);
}

#[test]
fn every_kind_of_line_end_ends_a_row() {
    let comment = CsvOptions {
        comment: Some("#".into()),
        ..CsvOptions::default()
    };
    for (end, other) in [("\r\n", "\n"), ("\n", "\r"), ("\n", "\r\n")] {
        let rows = format!("1,a{end}").repeat(20_500);
        let text = format!("id,name{end}{rows}2,\"x\"{other}\"3\",b{end}# note{other}12,c{end}");

        let (last, listed) = last_rows(&text, comment.clone(), 3);

        let expected = [r#"["2","x"]"#, r#"["3","b"]"#, r#"["12","c"]"#];
        assert_eq!(last, expected, "{end:?}, {other:?}");
        assert!(listed.is_empty(), "{end:?}, {other:?}");
    }
}

#[test]
fn a_comment_mark_that_nobody_chose_cuts_no_cell() {
    let rows: Vec<_> = (1..31).map(|n| format!("{n},Apt #{n}\n")).collect();
    let text = format!("id,address\n{}#31,Main St\n", rows.concat());

    let (last, listed) = last_rows(&text, CsvOptions::default(), 2);

    assert_eq!(last, [r#"["30","Apt #30"]"#, r##"["#31","Main St"]"##]);
    assert!(listed.is_empty());
}

//! Which rows and values of a CSV file arrive, and which ones are listed.
//! A row is kept as the file has it, or it is in the list. Nothing in between.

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

/// The types have no room for more.
#[test]
fn digits_after_the_sixth_of_a_second_are_cut() {
    let text = "at,clock\n2026-07-25 10:00:00.999999999,10:00:00.1234567\n";

    let (_, rows, listed) = read(text, CsvOptions::default()).unwrap();

    assert_eq!(
        rows,
        [r#"["2026-07-25 10:00:00.999999","10:00:00.123456"]"#]
    );
    assert!(listed.is_empty());
}

/// Nothing is rounded, also before 1970, where the engine would count towards
/// the next microsecond. Its type for nanoseconds has only the years around now.
#[test]
fn digits_after_the_sixth_of_a_second_are_cut_with_a_format_too() {
    let day = "%d/%m/%Y %H:%M:%S.%n";
    for (data_type, format, kept, changed) in [
        (
            "TIMESTAMP",
            day,
            [
                (
                    "25/07/2026 10:00:00.999999999",
                    "2026-07-25 10:00:00.999999",
                ),
                ("25/07/2026 10:00:00.5", "2026-07-25 10:00:00.5"),
                (
                    "31/12/1969 23:59:59.999999999",
                    "1969-12-31 23:59:59.999999",
                ),
                ("25/07/0026 10:00:00.1234567", "0026-07-25 10:00:00.123456"),
                (
                    "25/07/2026 10:00:00.1234567891",
                    "2026-07-25 10:00:00.123456",
                ),
                ("31/12/9999 00:00:00.000000000", "9999-12-31 00:00:00"),
            ]
            .as_slice(),
            ["25/07/26 10:00:00.999999999", "25/07/2026 10:00:00.x"].as_slice(),
        ),
        (
            "TIMESTAMP",
            "%Y-%m-%dT%H:%M:%S.%f",
            &[
                ("2026-07-25T10:00:00.1234567", "2026-07-25 10:00:00.123456"),
                ("2026-07-25T10:00:00.25", "2026-07-25 10:00:00.25"),
            ],
            &["26-07-25T10:00:00.1234567"],
        ),
        (
            "TIMESTAMP",
            "%a %b %d %H:%M:%S.%g %Y",
            &[
                (
                    "Sat Jul 25 10:00:00.1234567 0026",
                    "0026-07-25 10:00:00.123456",
                ),
                ("Sat Jul 25 10:00:00.123 2026", "2026-07-25 10:00:00.123"),
            ],
            &["Sat Jul 25 10:00:00.1234567 26"],
        ),
        // Without a mark between them, the number of digits divides two numbers.
        (
            "TIMESTAMP",
            "%d%m%H%M%S%n%Y",
            &[("25071000001234567890026", "0026-07-25 10:00:00.123456")],
            &["25071000001234567892"],
        ),
        (
            "TIMESTAMP",
            "%H%M%S%g%d%m%Y",
            &[("10000012325070026", "0026-07-25 10:00:00.123")],
            &["100000123250726"],
        ),
        (
            "TIMESTAMP",
            "%%n %H%M%S%n %x",
            &[("%n 1000001234567 2026-07-25", "2026-07-25 10:00:00.123456")],
            &["%n 1000001234567 26-07-25"],
        ),
        (
            "TIMESTAMP WITH TIME ZONE",
            "%d/%m/%Y %H:%M:%S.%n %z",
            &[(
                "31/12/1969 23:59:59.999999999 +0200",
                "1969-12-31 21:59:59.999999",
            )],
            &["31/12/69 23:59:59.999999999 +0200"],
        ),
        (
            "DATE",
            day,
            &[
                ("25/07/1950 00:00:00.000000000", "1950-07-25"),
                ("25/07/1950 00:00:00.0000009999", "1950-07-25"),
            ],
            &["25/07/1950 23:59:59.999999999"],
        ),
        (
            "TIMESTAMP WITH TIME ZONE",
            NO_FORMAT,
            &[(
                "1950-07-25T10:00:00.99999999999Z",
                "1950-07-25 10:00:00.999999",
            )],
            &["50-07-25T10:00:00.99999999999Z"],
        ),
    ] {
        assert_changes(data_type, format, kept, changed);
    }
}

#[test]
fn digits_after_the_sixth_of_a_second_are_cut_with_a_detected_format_too() {
    let importer = importer();
    let rows = "1,2026/07/25 10:00:00.123456\n".repeat(20_500);
    let text = format!("id,at\n{rows}2,2026/07/25 10:00:00.1234567\n");

    let staged = convert(&importer, admit_csv(&importer, text)).unwrap();

    let format = csv_details(&staged).dialect.timestamp_format.as_deref();
    assert_eq!(format, Some("%Y/%m/%d %H:%M:%S.%f"));
    assert!(listed(&staged).is_empty());
    let last = r#"["2","2026-07-25 10:00:00.123456"]"#;
    assert_eq!(lines(&importer, &staged).last().unwrap(), last);
}

/// Other digits of the text can look like a year.
#[test]
fn a_year_has_four_digits_where_its_format_has_the_year() {
    let unix = "%a %b %d %H:%M:%S %z %Y";
    for (data_type, format, kept, changed) in [
        (
            "TIMESTAMP",
            "%d/%m/%Y %H%M",
            [
                ("25/07/2026 0930", "2026-07-25 09:30:00"),
                (" 1/7/0026  0930 ", "0026-07-01 09:30:00"),
                ("29/2/0096 0930", "0096-02-29 09:30:00"),
                ("01/01/0000 0930", "0001-01-01 (BC) 09:30:00"),
                ("31/12/0999 0930", "0999-12-31 09:30:00"),
            ]
            .as_slice(),
            ["25/07/26 0930", "25/07/026 0930", "25/07/6 0930"].as_slice(),
        ),
        (
            "TIMESTAMP",
            "%H:%M on %-d. %B (%Y)",
            &[("09:30 on 5. july (0026)", "0026-07-05 09:30:00")],
            &["09:30 on 5. July (26)"],
        ),
        (
            "DATE",
            "%d/%m/%Y %H%M",
            &[("25/07/0026 0000", "0026-07-25")],
            &["25/07/26 0000"],
        ),
        (
            "DATE",
            "%m%Y",
            &[("070026", "0026-07-01")],
            // The engine reads the month 10 and the year 026.
            &["10026", "0726"],
        ),
        ("DATE", "%Y%m%d", &[("00260725", "0026-07-25")], &["260725"]),
        (
            "DATE",
            "%G-W%V-%u",
            // The first week of a year can start in the year before.
            &[("0026-W01-1", "0025-12-29")],
            &["26-W01-1"],
        ),
        (
            "TIMESTAMP WITH TIME ZONE",
            unix,
            &[("Sat Jul 25 10:00:00 +0200 0026", "0026-07-25 08:00:00")],
            &["Sat Jul 25 10:00:00 +0200 26"],
        ),
        (
            "TIMESTAMP WITH TIME ZONE",
            "%H%M %d/%m/%Y",
            &[
                ("0930 25/07/0026", "0026-07-25 09:30:00"),
                // This one does not have the format.
                ("0026-07-25T10:00:00+02", "0026-07-25 08:00:00"),
            ],
            &["0930 25/07/26", "26-07-25T10:00:00+0200"],
        ),
    ] {
        assert_changes(data_type, format, kept, changed);
    }
}

#[test]
fn a_year_has_four_digits_when_its_moment_is_in_another_year() {
    for (data_type, format, kept, changed) in [
        // The zone brings these moments into another year.
        (
            "TIMESTAMP WITH TIME ZONE",
            "%d/%m/%Y %H:%M %z",
            [
                ("01/01/0000 00:30 +0100", "0002-12-31 (BC) 23:30:00"),
                ("31/12/0999 23:30 -0100", "1000-01-01 00:30:00"),
            ]
            .as_slice(),
            ["01/01/00 00:30 +0100", "31/12/999 23:30 -0100"].as_slice(),
        ),
        (
            "TIMESTAMP WITH TIME ZONE",
            NO_FORMAT,
            &[
                ("0000-01-01T00:30:00+01", "0002-12-31 (BC) 23:30:00"),
                ("0999-12-31T23:30:00-01", "1000-01-01 00:30:00"),
                ("-0001-12-31T10:00:00Z", "0002-12-31 (BC) 10:00:00"),
                ("-infinity", "-infinity"),
            ],
            &["00-01-01T00:30:00+01", "999-12-31T23:30:00-01"],
        ),
    ] {
        assert_changes(data_type, format, kept, changed);
    }
}

/// That is the last one, and the year of a week only without a day, a month or
/// another year.
#[test]
fn the_year_that_the_engine_uses_has_four_digits() {
    for (data_type, format, kept, changed) in [
        (
            "DATE",
            "%G-W%V %d/%m/%Y",
            [("2026-W30 25/07/0026", "0026-07-25")].as_slice(),
            ["2026-W30 25/07/26"].as_slice(),
        ),
        (
            "DATE",
            "%x %G",
            &[("0026-07-25 26", "0026-07-25")],
            &["26-07-25 0026"],
        ),
        (
            "DATE",
            "%d/%m/%Y %Y",
            &[("25/07/26 0026", "0026-07-25")],
            &["25/07/0026 26"],
        ),
        (
            "DATE",
            "%d/%m/%Y %y",
            &[("25/07/26 27", "2027-07-25")],
            &["25/07/2026"],
        ),
    ] {
        assert_changes(data_type, format, kept, changed);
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

/// What these words mean in a column without a format.
const WORDS_FOR_DAYS: [(&str, &str); 6] = [
    ("infinity", "infinity"),
    ("-infinity", "-infinity"),
    (" Infinity ", "infinity"),
    ("\u{b}infinity", "infinity"),
    ("epoch", "1970-01-01"),
    ("\tEPOCH", "1970-01-01"),
];

const TEXTS_LIKE_WORDS: [&str; 5] = ["inf", "today", "now", "infinite", "infinity x"];

/// With a format, the engine reads these words as 1900-01-01.
#[test]
fn infinity_and_epoch_mean_the_same_with_a_format_as_without_one() {
    // The engine detects no format for a column with a text that is no date.
    assert_changes("DATE", NO_FORMAT, &WORDS_FOR_DAYS, &["unknown"]);
    assert_changes("DATE", "%d/%m/%Y", &WORDS_FOR_DAYS, &TEXTS_LIKE_WORDS);
    let moments = WORDS_FOR_DAYS.map(|(text, value)| match value {
        "1970-01-01" => (text, "1970-01-01 00:00:00"),
        _ => (text, value),
    });
    for (data_type, format) in [
        ("TIMESTAMP", "%Y-%m-%d"),
        // Its fractions are cut.
        ("TIMESTAMP", "%d/%m/%Y %H:%M:%S.%n"),
        ("TIMESTAMP", "%d%m%H%M%S%n%Y"),
        ("TIMESTAMP WITH TIME ZONE", "%d/%m/%Y %H:%M"),
        ("TIMESTAMP WITH TIME ZONE", "%d/%m/%Y %H:%M %z"),
        ("TIMESTAMP WITH TIME ZONE", "%d/%m/%Y %H:%M %Z"),
    ] {
        assert_changes(data_type, format, &moments, &["infinity x"]);
    }
}

#[test]
fn infinity_and_epoch_keep_their_meaning_with_a_detected_date_format() {
    for (format, day, first_of_1900) in [
        ("%Y-%m-%d", "2026-07-25", "1900-01-01"),
        ("%d/%m/%Y", "25/07/2026", "01/01/1900"),
    ] {
        let kept = WORDS_FOR_DAYS.into_iter();
        let kept: Vec<_> = kept.chain([(first_of_1900, "1900-01-01")]).collect();
        let texts = kept.iter().map(|(text, _)| *text).chain(TEXTS_LIKE_WORDS);
        let last: Vec<_> = texts.map(|text| format!("2,{text}\n")).collect();
        let rows = format!("1,{day}\n").repeat(20_500);
        let importer = importer();
        let file = admit_csv(&importer, format!("id,day\n{rows}{}", last.concat()));

        let staged = convert(&importer, file).unwrap();

        let detected = csv_details(&staged).dialect.date_format.as_deref();
        assert_eq!(detected, Some(format));
        let expected = kept.iter();
        let expected: Vec<_> = expected
            .map(|(_, value)| format!(r#"["2","{value}"]"#))
            .collect();
        assert_eq!(lines(&importer, &staged)[20_500..], expected, "{format}");
        let others = TEXTS_LIKE_WORDS.map(|text| format!("2,{text}"));
        let others = others.each_ref().map(String::as_str);
        assert_eq!(listed(&staged), listed_as("CAST", &others), "{format}");
    }
}

#[test]
fn infinity_stays_when_the_format_is_the_one_of_another_column() {
    let importer = importer();
    let text = concat!(
        "local,zoned\n",
        "2026/07/25 10:00:00,2026-07-25T10:00:00+02:00\n",
        "2026/07/26 10:00:00,infinity\n",
        "infinity,-infinity\n",
    );

    let staged = convert(&importer, admit_csv(&importer, text)).unwrap();

    let format = csv_details(&staged).dialect.timestamp_format.as_deref();
    assert_eq!(format, Some("%Y/%m/%d %H:%M:%S"));
    assert_eq!(staged.columns()[1].data_type, "TIMESTAMP WITH TIME ZONE");
    assert_eq!(
        lines(&importer, &staged),
        [
            r#"["2026-07-25 10:00:00","2026-07-25 08:00:00"]"#,
            r#"["2026-07-26 10:00:00","infinity"]"#,
            r#"["infinity","-infinity"]"#,
        ]
    );
    assert!(listed(&staged).is_empty());
}

#[test]
fn a_file_in_which_every_date_is_infinity_keeps_all_its_rows() {
    let text = "id,valid_to\n1,infinity\n2,infinity\n3,infinity\n";

    let (_, rows, listed) = read(text, CsvOptions::default()).unwrap();

    let ids = ["1", "2", "3"];
    assert_eq!(rows, ids.map(|id| format!(r#"["{id}","infinity"]"#)));
    assert!(listed.is_empty());
}

/// A `FLOAT` would have about seven digits of them.
#[test]
fn a_float_column_keeps_every_digit() {
    let options = CsvOptions {
        columns: vec![column("id", "BIGINT"), column("v", "FLOAT")],
        ..CsvOptions::default()
    };
    let importer = importer();
    let file = admit_csv(&importer, "id,v\n1,123456789\n2,1e39\n");

    let staged = convert_csv(&importer, file, options).unwrap();

    assert_eq!(staged.columns()[1].data_type, "DOUBLE");
    assert_eq!(
        lines(&importer, &staged),
        [r#"["1","123456789.0"]"#, r#"["2","1e+39"]"#]
    );
}

/// The app also has this name for the type, and the engine does not know it.
#[test]
fn a_timestamp_tz_column_has_moments_with_a_zone() {
    for (format, text) in [
        (None, "2026-07-25T10:00:00+02"),
        (Some("%d/%m/%Y %H:%M %z"), "25/07/2026 10:00 +0200"),
    ] {
        let options = CsvOptions {
            columns: vec![column("id", "BIGINT"), column("v", "TIMESTAMP_TZ")],
            timestamp_format: format.map(str::to_owned),
            ..CsvOptions::default()
        };
        let importer = importer();
        let file = admit_csv(&importer, format!("id,v\n1,{text}\n2,unknown\n"));

        let staged = convert_csv(&importer, file, options).unwrap();

        assert_eq!(staged.columns()[1].data_type, "TIMESTAMP WITH TIME ZONE");
        assert_eq!(
            lines(&importer, &staged),
            [r#"["1","2026-07-25 08:00:00"]"#]
        );
        assert_eq!(listed(&staged), listed_as("CAST", &["2,unknown"]));
    }
}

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
/// which has no negative interval, none with a part of a millisecond and no more
/// than 2^32 milliseconds beside the days.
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

fn from_the_first_line() -> CsvOptions {
    CsvOptions {
        skip_rows: Some(0),
        ..CsvOptions::default()
    }
}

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

/// The types of the columns come from a limited number of bytes. The last row is
/// one that the engine would look at if only rows counted.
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

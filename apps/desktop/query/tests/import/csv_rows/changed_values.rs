//! Values that their types would change, and dates that keep their meaning.

use super::*;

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

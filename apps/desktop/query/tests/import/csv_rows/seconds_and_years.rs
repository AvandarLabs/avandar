//! Fractions of a second and the digits of a year.

use super::*;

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
/// the next microsecond. Its type for nanoseconds has only the years around
/// now.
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
        // Without a mark between them, the number of digits divides two
        // numbers.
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

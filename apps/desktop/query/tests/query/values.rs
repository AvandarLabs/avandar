//! The types and values of results, and the time zone behind them.

use super::*;

/// The type as text, without the name of a time zone, which depends on the
/// computer.
fn type_shown(data_type: &DataType) -> String {
    match data_type {
        DataType::Timestamp(unit, Some(_)) => format!("Timestamp({unit}, with a zone)"),
        other => other.to_string(),
    }
}

/// The value as text. A decimal is its unscaled whole number, and a time with a
/// zone is its microseconds since 1970.
fn shown(value: &ArrayRef) -> String {
    match value.data_type() {
        _ if value.is_null(0) => "NULL".to_owned(),
        DataType::Decimal128(..) => value.as_primitive::<Decimal128Type>().value(0).to_string(),
        DataType::Timestamp(_, Some(_)) => value
            .as_primitive::<TimestampMicrosecondType>()
            .value(0)
            .to_string(),
        _ => array_value_to_string(value, 0).unwrap(),
    }
}

/// `DuckDB` in the browser returns these Arrow types and values for the same
/// statement. The comparison leaves out the name of a time zone.
#[test]
fn values_and_their_types_match_the_browser() {
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());

    let mut pages = session.pages(include_str!("../fixtures/values.sql"));
    assert_eq!(pages.len(), 1);
    let row = batches(pages.remove(0)).remove(0);
    let schema = row.schema();
    let actual: Vec<_> = schema
        .fields()
        .iter()
        .zip(row.columns())
        .map(|(field, value)| {
            let data_type = type_shown(field.data_type());
            (field.name().clone(), data_type, shown(value))
        })
        .collect();

    let actual: Vec<_> = actual
        .iter()
        .map(|(name, data_type, value)| (name.as_str(), data_type.as_str(), value.as_str()))
        .collect();
    assert_eq!(actual, EXPECTED_VALUES);
}

/// Name, type and value of each column.
const EXPECTED_VALUES: &[(&str, &str, &str)] = &[
    ("nothing", "Int32", "NULL"),
    ("flag", "Boolean", "true"),
    ("negative", "Int64", "-42"),
    ("beyond_32_bits", "UInt64", "4000000000"),
    ("ratio", "Float64", "3.25"),
    ("label", "Utf8", "bundled parquet"),
    ("second_day", "Date32", "1970-01-02"),
    (
        "microseconds",
        "Timestamp(µs)",
        "1970-01-01T00:00:01.234567",
    ),
    ("amount", "Decimal128(10, 2)", "1234567"),
    ("numbers", "List(Int32, field: 'l')", "[-1, 0, 2]"),
    ("bytes", "Binary", "0001feff"),
    ("beyond_a_double", "Int64", "9007199254740993"),
    ("smallest_bigint", "Int64", "-9223372036854775808"),
    ("largest_ubigint", "UInt64", "18446744073709551615"),
    (
        "largest_hugeint",
        "Decimal128(38, 0)",
        "170141183460469231731687303715884105727",
    ),
    ("sum_of_bigint", "Decimal128(38, 0)", "9223372036854775807"),
    ("price", "Decimal128(4, 2)", "225"),
    ("balance", "Decimal128(38, 6)", "-4682896"),
    ("total", "Decimal128(38, 2)", "12345678901234567890123"),
    ("day", "Date32", "2026-01-05"),
    ("first_day", "Date32", "0001-01-01"),
    ("opens_at", "Time64(µs)", "10:00:00.500"),
    ("seen_at", "Timestamp(µs)", "2026-01-05T10:30:00"),
    (
        "seen_with_zone",
        "Timestamp(µs, with a zone)",
        "1767589200000000",
    ),
    ("seen_in_new_york", "Timestamp(µs)", "2026-07-05T06:30:00"),
    (
        "pause",
        "Interval(MonthDayNano)",
        "1 mons 2 days 3.000000000 secs",
    ),
    (
        "period",
        "Struct(\"bucket\": Date32, \"value\": Decimal128(4, 2))",
        "{bucket: 2026-01-05, value: 2.25}",
    ),
    (
        "periods",
        "List(Struct(\"bucket\": Date32, \"value\": Int32), field: 'l')",
        "[{bucket: 2026-01-05, value: 3}, {bucket: , value: }]",
    ),
    (
        "grid",
        "List(List(Int32, field: 'l'), field: 'l')",
        "[[1], [2, ], [], ]",
    ),
    (
        "prices",
        "Map(\"entries\": non-null Struct(\"key\": non-null Utf8, \"value\": Decimal128(4, 2)), unsorted)",
        "{a: 2.25, b: 0.05}",
    ),
    ("tags", "List(Utf8, field: 'l')", "[, blue, ]"),
    ("empty_text", "Utf8", ""),
    ("unicode", "Utf8", "Búsqueda 東京 🧭 e\u{301}"),
    ("status", "Dictionary(UInt8, Utf8)", "pending"),
    ("id", "Utf8", "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"),
];

/// The engine in the browser follows the computer's zone too, but without summer
/// time and only in whole hours.
#[cfg(target_os = "macos")]
#[test]
fn a_session_uses_the_time_zone_of_the_computer() {
    let zone = fs::read_link("/etc/localtime").unwrap();
    let (_, zone) = zone.to_str().unwrap().split_once("zoneinfo/").unwrap();
    let fixture = Fixture::new();
    let session = fixture.open(Limits::default());

    assert_eq!(
        session.run("SELECT current_setting('TimeZone')"),
        Ok(Some(zone.to_owned()))
    );
}

/// Each moment is less than an hour from midnight in its zone. Some fall on
/// another day when summer time or India's half hour is left out.
#[test]
fn a_moment_falls_on_the_local_day_of_the_session() {
    for (time_zone, moment, day) in [
        (
            Some("America/New_York"),
            "2026-07-05 04:30:00Z",
            "2026-07-05",
        ),
        (
            Some("America/New_York"),
            "2026-01-05 04:30:00Z",
            "2026-01-04",
        ),
        (Some("Asia/Kolkata"), "2026-01-04 19:00:00Z", "2026-01-05"),
        (Some("Asia/Kolkata"), "2026-01-04 18:45:00Z", "2026-01-05"),
        // Without a zone, the session uses UTC.
        (None, "2026-01-04 23:59:00Z", "2026-01-04"),
        (None, "2026-01-05 00:00:00Z", "2026-01-05"),
    ] {
        let scratch = tempfile::tempdir().unwrap();
        let mut helper =
            common::open_helper(scratch.path(), Vec::new(), Limits::default(), time_zone);
        let start = Request::Start {
            run: 1,
            sql: format!("SELECT '{moment}'::TIMESTAMPTZ::DATE::VARCHAR"),
        };
        send(&mut helper.pipes.input, &start).unwrap();

        let Ok(Reply::Page { page, .. }) = receive_reply(&mut helper.pipes.output) else {
            panic!("no result for {moment} in {time_zone:?}");
        };
        let local_day = common::first_text(common::batches_in(&page));
        assert_eq!(local_day.as_deref(), Some(day), "{moment} in {time_zone:?}");
    }
}

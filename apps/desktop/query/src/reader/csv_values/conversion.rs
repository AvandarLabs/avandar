//! What becomes of the texts of one column, and when a value fits its text.

use avandar_query::{Column, CsvDialect};

use super::date_format::{moment, year_with_format};

/// Keeps every digit of a number with up to 23 digits before its point and 15
/// after it.
const WIDE_NUMBER: &str = "DECIMAL(38, 15)";

/// The numbers that a cast to [`WIDE_NUMBER`] can round.
const ROUNDED_TEXT: &str = "[.][0-9]{15,}[1-9]|[eE]-";

/// The engine's name for the type of moments with a zone.
const ZONED_MOMENT: &str = "TIMESTAMP WITH TIME ZONE";

/// The texts that a cast to `TIME` reads to their end.
const TIME_TEXT: &str = r"\s*[0-9]+:[0-9]{1,2}(:([0-9]{1,2}([.][0-9]*)?)?)?\s*";

/// The texts that a cast to `INTERVAL` reads to their end, in any letter case
/// and without a sign: numbers with units, and then a time or a number of
/// seconds. The engine cuts some fractions of a unit, so only these are here:
/// - zeros, of any unit
/// - of weeks, days, hours, minutes and seconds, as long as a microsecond is
///   the smallest part
/// - quarters of a year, and half a month
const INTERVAL_TEXT: &str = concat!(
    r"\s*@?\s*((",
    r"[0-9]+([.]0*)?\s*[a-z]+",
    r"|[0-9]+[.][0-9]{1,6}0*\s*([hsw][a-z]*|d(ays?)?|m(in(ute)?s?)?)",
    r"|[0-9]+[.](25|5|75)0*\s*y[a-z]*",
    r"|[0-9]+[.]50*\s*mon[a-z]*",
    r")\s*)*([0-9]+([.][0-9]{0,3}0*)?",
    r"|[0-9]+:[0-9]{1,2}(:([0-9]{1,2}([.][0-9]{0,3}0*)?)?)?)?\s*"
);

/// What becomes of the texts of one column.
pub(super) struct Conversion {
    pub(super) value: String,
    /// True for an empty text, and for one whose value says the same.
    pub(super) fits: String,
    /// Counts the whole numbers that their values cannot keep exactly, as in a
    /// workbook.
    pub(super) num_rounded: Option<String>,
}

impl Conversion {
    /// `text` names a column of texts.
    pub(super) fn new(text: &str, column: &Column, dialect: &CsvDialect) -> Self {
        let data_type = match column.data_type.to_uppercase().as_str() {
            // It keeps only about seven digits of a number.
            "FLOAT" => "DOUBLE".into(),
            // The engine does not know this name.
            "TIMESTAMP_TZ" => ZONED_MOMENT.into(),
            data_type => data_type.to_owned(),
        };
        if data_type == "VARCHAR" {
            return Self {
                value: text.into(),
                fits: "true".into(),
                num_rounded: None,
            };
        }
        let (value, says_the_same) = checked_value(text, &data_type, dialect);
        let num_rounded = rounded_count(text, &data_type, &value);
        Self {
            fits: format!(
                "({text} IS NULL OR ({value} IS NOT NULL AND coalesce({says_the_same}, false)))"
            ),
            value,
            num_rounded,
        }
    }
}

fn cast(text: &str, data_type: &str) -> String {
    format!("TRY_CAST({text} AS {data_type})")
}

/// Returns the value of a text, and the condition under which the value says
/// the same as the text.
fn checked_value(text: &str, data_type: &str, dialect: &CsvDialect) -> (String, String) {
    let value = cast(text, data_type);
    let (date_format, moment_format) = (&dialect.date_format, &dialect.timestamp_format);
    match (data_type, date_format, moment_format) {
        (
            "TINYINT" | "SMALLINT" | "INTEGER" | "BIGINT" | "HUGEINT" | "UTINYINT" | "USMALLINT"
            | "UINTEGER" | "UBIGINT" | "DECIMAL",
            ..,
        ) => {
            let is_same = is_same_number(text, &value);
            (value, is_same)
        }
        ("DATE", Some(format), _) | ("TIMESTAMP", _, Some(format)) => {
            value_with_format(text, data_type, format)
        }
        ("DATE", None, _) => {
            // The cast also takes a day with any text after it.
            let has_year = has_whole_year(&value, &year_of_cast(text));
            let is_same = format!("{value} = TRY_CAST(trim({text}) AS TIMESTAMP) AND {has_year}");
            (value, is_same)
        }
        ("TIMESTAMP", _, None) => {
            // The session is in UTC, so a text with another offset names
            // another moment.
            let has_year = has_whole_year(&value, &year_of_cast(text));
            let zoned = cast(text, ZONED_MOMENT);
            let is_same = format!("{value} = {zoned} AND {has_year}");
            (value, is_same)
        }
        (ZONED_MOMENT, _, None) => {
            let has_year = has_whole_year(&value, &year_of_cast(text));
            (value, has_year)
        }
        (ZONED_MOMENT, _, Some(format)) => zoned_value_with_format(text, data_type, format),
        ("TIME", ..) => {
            // The cast leaves out anything else, such as a day, `PM` or `+02`.
            let is_same = format!("regexp_full_match({text}, '{TIME_TEXT}')");
            (value, is_same)
        }
        ("INTERVAL", ..) => {
            let is_same = is_same_interval(text, &value);
            (value, is_same)
        }
        _ => (value, "true".into()),
    }
}

/// [`checked_value`] for a date or a moment that has a format.
fn value_with_format(text: &str, data_type: &str, format: &str) -> (String, String) {
    let moment = moment(text, format);
    let value = cast(&moment, data_type);
    let has_year = has_whole_year(&value, &year_with_format(text, format));
    let is_same = format!("{value} = {moment} AND {has_year}");
    (value, is_same)
}

/// [`checked_value`] for a moment with a zone. The engine detects a format only
/// for moments without a zone, so it can be the one of another column.
fn zoned_value_with_format(text: &str, data_type: &str, format: &str) -> (String, String) {
    let moment = moment(text, format);
    let value = format!(
        "coalesce(TRY_CAST({moment} AS {data_type}), {})",
        cast(text, data_type)
    );
    let year = format!(
        "CASE WHEN {moment} IS NULL THEN {} ELSE {} END",
        year_of_cast(text),
        year_with_format(text, format)
    );
    let has_year = has_whole_year(&value, &year);
    (value, has_year)
}

/// Parquet has whole milliseconds, and 32 bits for those that are not in the
/// days.
fn is_same_interval(text: &str, value: &str) -> String {
    format!(
        "regexp_full_match({text}, '{INTERVAL_TEXT}', 'i') \
         AND microsecond({value}) % 1000 = 0 \
         AND hour({value}) * 3600000 + minute({value}) * 60000 \
         + microsecond({value}) // 1000 < 4294967296"
    )
}

/// Counts the whole numbers of a column whose values lose digits. Parquet has
/// no `HUGEINT`, so the result has a `DOUBLE` in its place.
fn rounded_count(text: &str, data_type: &str, value: &str) -> Option<String> {
    let has_decimals = matches!(data_type, "DOUBLE" | "HUGEINT");
    has_decimals.then(|| {
        format!(
            "count_if(regexp_full_match(trim({text}), '[+-]?[0-9]{{16,}}') \
             AND {value} NOT BETWEEN -9007199254740991 AND 9007199254740991)"
        )
    })
}

/// Checks a date of the years 0 to 999. Its text must have four digits for the
/// year, because `26` can also mean another century. `year` has these digits.
/// The zone of a moment can bring it into the year before or after.
fn has_whole_year(value: &str, year: &str) -> String {
    format!(
        "CASE WHEN {value} BETWEEN '-0001-12-01' AND '1000-02-01' \
         THEN length({year}) = 4 ELSE true END"
    )
}

/// Selects the digits of the year in a text that a cast reads. They come first.
fn year_of_cast(text: &str) -> String {
    format!(r"regexp_extract({text}, '^\s*-?([0-9]+)', 1)")
}

/// Compares a whole number or a `DECIMAL` with a wider type. A `DOUBLE` has all
/// digits of a short text, and is much faster.
fn is_same_number(text: &str, value: &str) -> String {
    format!(
        "coalesce(CASE WHEN length({text}) < 16 THEN {value} = TRY_CAST({text} AS DOUBLE) \
         ELSE TRY_CAST({value} AS {WIDE_NUMBER}) = TRY_CAST({text} AS {WIDE_NUMBER}) \
         AND NOT regexp_matches({text}, '{ROUNDED_TEXT}') END, {})",
        // No wider type takes `0x1F` or a number with more digits. The text can
        // only have a fraction if it has one of these.
        format_args!("NOT regexp_matches({text}, '[.]|[eE]-')")
    )
}

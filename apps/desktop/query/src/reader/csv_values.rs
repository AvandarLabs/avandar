//! Builds the SQL that turns the texts of a CSV file into values, with the
//! engine's own casts.
//!
//! A cast rounds or cuts some texts to make them fit their type, and says
//! nothing. So a value counts only when it says the same as its text.

use avandar_query::{Column, CsvDialect};

use crate::engine::literal;

/// The temporary table with the texts of one part of a file. It has the place of
/// each row and one column of texts for each column of the result.
pub(super) const TEXTS_TABLE: &str = "import_texts";

/// Keeps every digit of a number with up to 23 digits before its point and 15
/// after it.
const WIDE_NUMBER: &str = "DECIMAL(38, 15)";

/// The numbers that a cast to [`WIDE_NUMBER`] can round.
const ROUNDED_TEXT: &str = "[.][0-9]{15,}[1-9]|[eE]-";

/// The texts that a cast to `TIME` reads to their end.
const TIME_TEXT: &str = r"\s*[0-9]+:[0-9]{1,2}(:([0-9]{1,2}([.][0-9]*)?)?)?\s*";

/// The texts that a cast to `INTERVAL` reads to their end, in any letter case and
/// without a sign: numbers with units, and then a time or a number of seconds.
/// The engine cuts some fractions of a unit, so only these are here:
/// - zeros, of any unit
/// - of weeks, days, hours, minutes and seconds, as long as a microsecond is the
///   smallest part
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

/// The statements over [`TEXTS_TABLE`].
pub(super) struct Statements {
    pub(super) create: String,
    /// Selects the values of the rows whose texts all fit their types.
    pub(super) values: String,
    /// Selects the place of each other row, and the indexes of the columns whose
    /// texts do not fit, in the order of the file.
    pub(super) misfits: String,
    pub(super) num_misfits: String,
    /// True for a row whose texts all fit.
    fits: String,
    /// Counts the numbers that lose digits. Missing when no column can have one.
    num_rounded: Option<String>,
}

impl Statements {
    pub(super) fn new(dialect: &CsvDialect) -> Self {
        let (mut texts, mut values, mut fits) = (Vec::new(), Vec::new(), Vec::new());
        let (mut misfits, mut rounded) = (Vec::new(), Vec::new());
        for (index, column) in dialect.columns.iter().enumerate() {
            let text = format!("c{index}");
            let conversion = Conversion::new(&text, column, dialect);
            let name = column.name.replace('"', "\"\"");
            texts.push(format!(", {text} VARCHAR"));
            values.push(format!("{} AS \"{name}\"", conversion.value));
            misfits.push(format!(
                "CASE WHEN NOT {} THEN {index} END",
                conversion.fits
            ));
            fits.push(conversion.fits);
            rounded.extend(conversion.num_rounded);
        }
        let fits = fits.join(" AND ");
        let from = format!("FROM temp.main.{TEXTS_TABLE}");
        Self {
            create: format!(
                "CREATE TEMP TABLE {TEXTS_TABLE} (first_line UBIGINT, last_line UBIGINT, \
                 first_byte UBIGINT, end_byte UBIGINT{})",
                texts.concat()
            ),
            values: format!("SELECT {} {from} WHERE {fits}", values.join(", ")),
            misfits: format!(
                "SELECT first_line, last_line, first_byte, end_byte, \
                 array_to_string([{}], ',') {from} WHERE NOT ({fits}) ORDER BY first_byte",
                misfits.join(", ")
            ),
            num_misfits: format!("SELECT count(*)::UBIGINT {from} WHERE NOT ({fits})"),
            // A list, because the engine allows only so many `+` in a row.
            num_rounded: (!rounded.is_empty())
                .then(|| format!("SELECT list_sum([{}])::UBIGINT {from}", rounded.join(", "))),
            fits,
        }
    }

    /// Counts the numbers of the result that lose digits. Numbers in other rows
    /// do not count, and leaving them out takes time.
    pub(super) fn num_rounded(&self, has_misfits: bool) -> Option<String> {
        let count = self.num_rounded.as_ref()?;
        Some(if has_misfits {
            format!("{count} WHERE {}", self.fits)
        } else {
            count.clone()
        })
    }
}

/// What becomes of the texts of one column.
struct Conversion {
    value: String,
    /// True for an empty text, and for one whose value says the same.
    fits: String,
    /// Counts the whole numbers that their values cannot keep exactly, as in a
    /// workbook.
    num_rounded: Option<String>,
}

impl Conversion {
    /// `text` names a column of texts.
    fn new(text: &str, column: &Column, dialect: &CsvDialect) -> Self {
        let mut data_type = column.data_type.to_uppercase();
        if data_type == "FLOAT" {
            // It keeps only about seven digits of a number.
            data_type = "DOUBLE".into();
        }
        let cast = |data_type: &str| format!("TRY_CAST({text} AS {data_type})");
        let value = cast(&data_type);
        let (date_format, moment_format) = (&dialect.date_format, &dialect.timestamp_format);
        let moment = |format: &str| format!("TRY_STRPTIME({text}, {})", literal(format));
        let (value, says_the_same) = match (data_type.as_str(), date_format, moment_format) {
            ("VARCHAR", ..) => {
                return Self {
                    value: text.into(),
                    fits: "true".into(),
                    num_rounded: None,
                };
            }
            (
                "TINYINT" | "SMALLINT" | "INTEGER" | "BIGINT" | "HUGEINT" | "UTINYINT"
                | "USMALLINT" | "UINTEGER" | "UBIGINT" | "DECIMAL",
                ..,
            ) => {
                let is_same = is_same_number(text, &value);
                (value, is_same)
            }
            ("DATE", Some(format), _) | ("TIMESTAMP", _, Some(format)) => {
                let moment = moment(format);
                let value = format!("TRY_CAST({moment} AS {data_type})");
                let is_same = format!("{value} = {moment}");
                (value, is_same)
            }
            ("DATE", None, _) => {
                // The cast also takes a day with any text after it.
                let is_same = format!("{value} = TRY_CAST(trim({text}) AS TIMESTAMP)");
                (value, is_same)
            }
            ("TIMESTAMP", _, None) => {
                // The session is in UTC, so a text with another offset names
                // another moment.
                let is_same = format!("{value} = {}", cast("TIMESTAMP WITH TIME ZONE"));
                (value, is_same)
            }
            ("TIMESTAMP_TZ" | "TIMESTAMP WITH TIME ZONE", _, Some(format)) => {
                // The engine detects a format only for moments without a zone,
                // so it can be the one of another column.
                let moment = moment(format);
                let value = format!("coalesce(TRY_CAST({moment} AS {data_type}), {value})");
                (value, "true".into())
            }
            ("TIME", ..) => {
                // The cast leaves out anything else, such as a day, `PM` or `+02`.
                let is_same = format!("regexp_full_match({text}, '{TIME_TEXT}')");
                (value, is_same)
            }
            ("INTERVAL", ..) => {
                // Parquet has whole milliseconds, and 32 bits for those that
                // are not in the days.
                let is_same = format!(
                    "regexp_full_match({text}, '{INTERVAL_TEXT}', 'i') \
                     AND microsecond({value}) % 1000 = 0 \
                     AND hour({value}) * 3600000 + minute({value}) * 60000 \
                     + microsecond({value}) // 1000 < 4294967296"
                );
                (value, is_same)
            }
            _ => (value, "true".into()),
        };
        let has_year = matches!(
            data_type.as_str(),
            "DATE" | "TIMESTAMP" | "TIMESTAMP_TZ" | "TIMESTAMP WITH TIME ZONE"
        );
        let says_the_same = if has_year {
            format!("({says_the_same} AND {})", has_whole_year(text, &value))
        } else {
            says_the_same
        };
        // Parquet has no `HUGEINT`, so the result has a `DOUBLE` in its place.
        let has_decimals = matches!(data_type.as_str(), "DOUBLE" | "HUGEINT");
        let num_rounded = has_decimals.then(|| {
            format!(
                "count_if(regexp_full_match(trim({text}), '[+-]?[0-9]{{16,}}') \
                 AND {value} NOT BETWEEN -9007199254740991 AND 9007199254740991)"
            )
        });
        Self {
            fits: format!(
                "({text} IS NULL OR ({value} IS NOT NULL AND coalesce({says_the_same}, false)))"
            ),
            value,
            num_rounded,
        }
    }
}

/// Checks a date of the years 0 to 999. Its text must have four digits for the
/// year, because `26` can also mean another century. What follows a colon does
/// not count: the offset `+0200` looks like a year.
fn has_whole_year(text: &str, value: &str) -> String {
    format!(
        "CASE WHEN {value} < '1000-01-01' AND {value} >= '0000-01-01' \
         THEN regexp_matches({text}, \
         '^([^:]*[^0-9:])?0[0-9]{{3}}([^0-9]|$)|^ *[0-9]{{8}}') ELSE true END"
    )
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

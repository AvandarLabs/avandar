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

/// The engine's name for the type of moments with a zone.
const ZONED_MOMENT: &str = "TIMESTAMP WITH TIME ZONE";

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
            num_rounded: (!rounded.is_empty()).then(|| {
                format!(
                    "SELECT coalesce(list_sum([{}]), 0)::UBIGINT {from}",
                    rounded.join(", ")
                )
            }),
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
        let data_type = match column.data_type.to_uppercase().as_str() {
            // It keeps only about seven digits of a number.
            "FLOAT" => "DOUBLE".into(),
            // The engine does not know this name.
            "TIMESTAMP_TZ" => ZONED_MOMENT.into(),
            data_type => data_type.to_owned(),
        };
        let cast = |data_type: &str| format!("TRY_CAST({text} AS {data_type})");
        let value = cast(&data_type);
        let (date_format, moment_format) = (&dialect.date_format, &dialect.timestamp_format);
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
                let moment = moment(text, format);
                let value = format!("TRY_CAST({moment} AS {data_type})");
                let has_year = has_whole_year(&value, &year_with_format(text, format));
                let is_same = format!("{value} = {moment} AND {has_year}");
                (value, is_same)
            }
            ("DATE", None, _) => {
                // The cast also takes a day with any text after it.
                let has_year = has_whole_year(&value, &year_of_cast(text));
                let is_same =
                    format!("{value} = TRY_CAST(trim({text}) AS TIMESTAMP) AND {has_year}");
                (value, is_same)
            }
            ("TIMESTAMP", _, None) => {
                // The session is in UTC, so a text with another offset names
                // another moment.
                let has_year = has_whole_year(&value, &year_of_cast(text));
                let zoned = cast(ZONED_MOMENT);
                let is_same = format!("{value} = {zoned} AND {has_year}");
                (value, is_same)
            }
            (ZONED_MOMENT, _, None) => {
                let has_year = has_whole_year(&value, &year_of_cast(text));
                (value, has_year)
            }
            (ZONED_MOMENT, _, Some(format)) => {
                // The engine detects a format only for moments without a zone,
                // so it can be the one of another column.
                let moment = moment(text, format);
                let value = format!("coalesce(TRY_CAST({moment} AS {data_type}), {value})");
                let year = format!(
                    "CASE WHEN {moment} IS NULL THEN {} ELSE {} END",
                    year_of_cast(text),
                    year_with_format(text, format)
                );
                let has_year = has_whole_year(&value, &year);
                (value, has_year)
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

/// Selects the digits of the year in a text that has a format.
fn year_with_format(text: &str, format: &str) -> String {
    let parts = parts_of(format);
    // The engine uses the last year. The year of a week counts only without a
    // day, a month or another year.
    let year = if parts.iter().any(|part| part.is_one_of("Yydmxc")) {
        parts.iter().rposition(|part| part.is_one_of("Yyxc"))
    } else {
        parts.iter().position(|part| part.is_one_of("G"))
    };
    let Some(year) = year else {
        // The engine then takes the year 1900.
        return "''".into();
    };
    let before = pattern_of(&parts[..year]);
    let pattern = literal(&format!("^{before}([0-9]{{1,4}})"));
    format!("regexp_extract({text}, {pattern}, 1)")
}

/// Reads the moment of a text that has a format. Digits after the sixth of a
/// second are cut from the text, because the engine refuses them or uses its
/// type for nanoseconds. That one has only the years 1677 to 2262, and a cast
/// rounds its moments before 1970 up.
fn moment(text: &str, format: &str) -> String {
    let parts = parts_of(format);
    let six_digits: String = parts
        .iter()
        .map(|part| part.extra_digits.map_or(part.written, |_| "%f"))
        .collect();
    let read = |text: &str| {
        // With a format, the engine reads these words as 1900-01-01.
        // Testing only texts read as that day is much slower for many date columns.
        format!(
            r"CASE WHEN regexp_full_match({text}, '[\s\v]*(-?infinity|epoch)[\s\v]*', 'i')
              THEN TRY_CAST({text} AS TIMESTAMP) ELSE TRY_STRPTIME({text}, {}) END",
            literal(&six_digits)
        )
    };
    let fractions = parts.iter().enumerate().rev();
    let cut = fractions
        .filter_map(|(index, part)| Some((index, part.extra_digits?)))
        .fold(text.to_owned(), |text, (index, extra)| {
            let before = pattern_of(&parts[..index]);
            let pattern = literal(&format!("^({before}[0-9]{{1,6}}){extra}"));
            format!(r"regexp_replace({text}, {pattern}, '\1')")
        });
    let has_fixed_digits = parts
        .iter()
        .any(|part| part.extra_digits == Some(LAST_NANOSECONDS));
    if cut == text || has_fixed_digits {
        read(&cut)
    } else {
        // Cutting every text takes much longer than reading it.
        format!("coalesce({}, {})", read(text), read(&cut))
    }
}

/// The digits after the sixth in a fraction of nine digits.
const LAST_NANOSECONDS: &str = "[0-9]{3}";

/// A specifier of a date format, such as `%Y`, a run of spaces, or another
/// character.
struct FormatPart<'a> {
    /// The part as it stands in the format.
    written: &'a str,
    /// The letter of a specifier.
    letter: Option<char>,
    /// A regular expression for the texts of this part. The engine takes as many
    /// digits for a number as it can, and the first match does the same.
    pattern: String,
    /// The digits after the sixth that a fraction of a second can have.
    extra_digits: Option<&'static str>,
}

impl<'a> FormatPart<'a> {
    fn new(written: &'a str, letter: Option<char>) -> Self {
        let pattern = match (letter, written.as_bytes()) {
            (Some(letter), _) => pattern_of_specifier(letter).into(),
            (None, [space, ..]) if space.is_ascii_whitespace() => r"\s+".into(),
            (None, [mark]) if mark.is_ascii_punctuation() && *mark != b'_' => {
                format!(r"\{written}")
            }
            _ => written.into(),
        };
        let is_fraction = matches!(letter, Some('f' | 'g' | 'n'));
        Self {
            written,
            letter,
            pattern,
            extra_digits: is_fraction.then_some("[0-9]*"),
        }
    }

    fn is_one_of(&self, letters: &str) -> bool {
        self.letter.is_some_and(|letter| letters.contains(letter))
    }

    fn starts_with_a_digit(&self) -> bool {
        self.pattern.starts_with("[0-9]")
            || self
                .written
                .starts_with(|first: char| first.is_ascii_digit())
    }

    /// Gives a fraction the digits that the engine takes when a number follows
    /// without a mark between them.
    fn end_before_a_digit(&mut self) {
        let (pattern, extra_digits) = match self.letter {
            Some('g') => ("[0-9]{3}", None),
            Some('f') => ("[0-9]{6}", None),
            Some('n') => ("[0-9]{9}", Some(LAST_NANOSECONDS)),
            _ => return,
        };
        self.pattern = pattern.into();
        self.extra_digits = extra_digits;
    }
}

/// Divides a date format into its parts.
fn parts_of(format: &str) -> Vec<FormatPart<'_>> {
    let mut parts: Vec<FormatPart<'_>> = Vec::new();
    let mut rest = format;
    loop {
        let mut characters = rest.chars();
        let Some(first) = characters.next() else {
            return parts;
        };
        let mut letter = None;
        if first == '%' {
            letter = characters.next();
            if letter == Some('-') {
                // It changes only how a moment is written.
                letter = characters.next();
            }
        }
        let mut behind = characters.as_str();
        if first.is_ascii_whitespace() {
            behind = behind.trim_ascii_start();
        }
        let written = &rest[..rest.len() - behind.len()];
        let part = FormatPart::new(written, letter);
        if let Some(last) = parts.last_mut()
            && part.starts_with_a_digit()
        {
            last.end_before_a_digit();
        }
        parts.push(part);
        rest = behind;
    }
}

/// A regular expression for the start of a text that has these parts.
fn pattern_of(parts: &[FormatPart<'_>]) -> String {
    let patterns = parts.iter().map(|part| part.pattern.as_str());
    std::iter::once(r"\s*").chain(patterns).collect()
}

const fn pattern_of_specifier(letter: char) -> &'static str {
    match letter {
        '%' => "%",
        'w' | 'u' => "[0-9]",
        'd' | 'm' | 'y' | 'H' | 'I' | 'M' | 'S' | 'U' | 'W' | 'V' => "[0-9]{1,2}",
        'j' => "[0-9]{1,3}",
        'Y' | 'G' => "[0-9]{1,4}",
        'f' | 'g' | 'n' => "[0-9]+",
        'x' => "[0-9]{1,4}-[0-9]{1,2}-[0-9]{1,2}",
        'X' | 'T' => "[0-9]{1,2}:[0-9]{1,2}:[0-9]{1,2}",
        'c' => r"[0-9]{1,4}-[0-9]{1,2}-[0-9]{1,2}\s+[0-9]{1,2}:[0-9]{1,2}:[0-9]{1,2}",
        'z' => "[+-][0-9:]+",
        'Z' => r"\s*[A-Za-z0-9_/+:-]+",
        // Names of days and months, `AM` and `PM`. The engine refuses a format
        // with any other letter.
        _ => "[A-Za-z]+",
    }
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

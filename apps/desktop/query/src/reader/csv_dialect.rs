//! The options of the engine's CSV functions: which ones the person chose,
//! which ones it detected, and how a statement names them.
//!
//! The rules are those of the web app in `src/clients/DuckDbClient/csvParse`,
//! and each function here names the one that it follows.

use avandar_query::{Column, CsvDialect, CsvOptions};
use serde::Deserialize;

use crate::engine::literal;

/// What stands around a cell, and before a quote in it, unless the file or the
/// person says otherwise.
pub(super) const QUOTE: &str = "\"";

/// How many rows the engine looks at to detect options and types.
const SAMPLE_ROWS: u32 = 20_480;

/// How many lines that are no rows the engine keeps at most.
const MOST_REJECTS: u32 = 1001;

/// How the engine says that an option is not in use.
const NOTHING: &str = "(empty)";

/// The types that a detected column keeps, from `DuckDbDataTypes`.
const KNOWN_TYPES: [&str; 30] = [
    "BOOLEAN",
    "TINYINT",
    "SMALLINT",
    "INTEGER",
    "BIGINT",
    "UBIGINT",
    "UTINYINT",
    "USMALLINT",
    "UINTEGER",
    "FLOAT",
    "DOUBLE",
    "DECIMAL",
    "DATE",
    "TIME",
    "TIMESTAMP",
    "TIMESTAMP_TZ",
    "TIMESTAMP WITH TIME ZONE",
    "INTERVAL",
    "VARCHAR",
    "BLOB",
    "UUID",
    "HUGEINT",
    "BIT",
    "ENUM",
    "MAP",
    "STRUCT",
    "LIST",
    "UNION",
    "JSON",
    "GEOMETRY",
];

/// The row that `sniff_csv` returns, without the fields that repeat others.
#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
pub(super) struct Sniffed {
    delimiter: String,
    pub(super) quote: String,
    escape: String,
    new_line_delimiter: String,
    comment: String,
    skip_rows: u32,
    has_header: bool,
    columns: Vec<SniffedColumn>,
    date_format: Option<String>,
    timestamp_format: Option<String>,
}

impl Sniffed {
    pub(super) const fn num_columns(&self) -> u64 {
        self.columns.len() as u64
    }
}

#[derive(Deserialize)]
struct SniffedColumn {
    name: String,
    #[serde(rename = "type")]
    data_type: String,
}

/// Follows `createCsvParseOptionsFromUserHints`.
pub(super) fn dialect_from_options(options: &CsvOptions) -> CsvDialect {
    CsvDialect {
        delimiter: options.delimiter.clone().unwrap_or_else(|| ",".into()),
        quote: token(options.quote.as_deref()),
        escape: token(options.escape.as_deref()),
        newline_delimiter: None,
        comment: token(options.comment.as_deref()),
        skip_rows: options.skip_rows.unwrap_or(0),
        has_header: options.has_header.unwrap_or(true),
        columns: options.columns.clone(),
        date_format: format_text(options.date_format.as_deref()),
        timestamp_format: format_text(options.timestamp_format.as_deref()),
    }
}

/// Reports whether an option contains a zero byte, which no statement can.
pub(super) fn has_zero_byte(options: &CsvOptions) -> bool {
    let marks = [
        &options.delimiter,
        &options.quote,
        &options.escape,
        &options.comment,
        &options.date_format,
        &options.timestamp_format,
    ];
    let columns = options.columns.iter();
    marks
        .into_iter()
        .flatten()
        .chain(columns.flat_map(|column| [&column.name, &column.data_type]))
        .any(|text| text.contains('\0'))
}

/// Follows `mergeSniffCsvRowIntoParseOptions`: what the person chose wins over
/// what was detected, and that over what was `known` before. A blank mark is a
/// choice too, so it is not replaced by a detected one here.
pub(super) fn merged(known: &CsvDialect, sniffed: Sniffed, options: &CsvOptions) -> CsvDialect {
    let choice = |chosen: &Option<String>, detected: &str| {
        token(Some(chosen.as_deref().unwrap_or(detected)))
    };
    let format = |chosen: &Option<String>, detected: &Option<String>, known: &Option<String>| {
        format_text(chosen.as_deref())
            .or_else(|| format_text(detected.as_deref()))
            .or_else(|| known.clone())
    };
    let columns = if !options.columns.is_empty() {
        options.columns.clone()
    } else if !sniffed.columns.is_empty() {
        sniffed.columns.into_iter().map(known_column).collect()
    } else {
        known.columns.clone()
    };
    CsvDialect {
        quote: choice(&options.quote, &sniffed.quote),
        escape: choice(&options.escape, &sniffed.escape),
        newline_delimiter: token(Some(&sniffed.new_line_delimiter)),
        comment: choice(&options.comment, &sniffed.comment),
        skip_rows: options.skip_rows.unwrap_or(sniffed.skip_rows),
        has_header: options.has_header.unwrap_or(sniffed.has_header),
        columns,
        date_format: format(
            &options.date_format,
            &sniffed.date_format,
            &known.date_format,
        ),
        timestamp_format: format(
            &options.timestamp_format,
            &sniffed.timestamp_format,
            &known.timestamp_format,
        ),
        delimiter: options.delimiter.clone().unwrap_or(sniffed.delimiter),
    }
}

/// Follows `columnsFromSniffRow`. A type that the app does not know is text.
fn known_column(column: SniffedColumn) -> Column {
    let data_type = column.data_type.to_uppercase();
    Column {
        name: column.name,
        data_type: if KNOWN_TYPES.contains(&data_type.as_str()) {
            data_type
        } else {
            "VARCHAR".into()
        },
    }
}

/// Follows `normalizeDuckDbCsvOptionToken`.
pub(super) fn token(text: Option<&str>) -> Option<String> {
    text.filter(|text| !matches!(text.trim(), "" | NOTHING))
        .map(str::to_owned)
}

/// Follows `optionalTrimmedCsvFormat`.
fn format_text(text: Option<&str>) -> Option<String> {
    token(text.map(str::trim))
}

/// The arguments of `sniff_csv` after the file. Follows
/// `buildSniffCsvConstraintArgs`.
pub(super) fn sniff_arguments(dialect: &CsvDialect) -> String {
    let mut arguments = fixed_arguments();
    arguments.push("header = true".into());
    arguments.push(format!("sample_size = {SAMPLE_ROWS}"));
    if dialect.skip_rows > 0 {
        arguments.push(format!("skip = {}", dialect.skip_rows));
    }
    arguments.extend(marks(dialect));
    arguments.join(", ")
}

/// The arguments of `read_csv` after the file. Follows `buildReadCsvArgList`,
/// which leaves out the line end too.
///
/// The engine reads a large file in parts otherwise and guesses where a row
/// starts. When a quoted cell with line ends lies there, that can lose rows and
/// invent others.
pub(super) fn read_arguments(dialect: &CsvDialect, is_strict: bool) -> String {
    let mut arguments = fixed_arguments();
    arguments.extend([
        "auto_detect = false".into(),
        "parallel = false".into(),
        "encoding = 'utf-8'".into(),
        format!("skip = {}", dialect.skip_rows),
        format!("header = {}", dialect.has_header),
        "store_rejects = true".into(),
        format!("rejects_limit = {MOST_REJECTS}"),
        format!("strict_mode = {is_strict}"),
    ]);
    arguments.extend(marks(dialect));
    if let Some(format) = &dialect.date_format {
        arguments.push(argument("dateformat", format));
    }
    if let Some(format) = &dialect.timestamp_format {
        arguments.push(argument("timestampformat", format));
    }
    if !dialect.columns.is_empty() {
        let columns: Vec<_> = dialect
            .columns
            .iter()
            .map(|column| format!("{}: {}", literal(&column.name), literal(&column.data_type)))
            .collect();
        arguments.push(format!("columns = {{{}}}", columns.join(", ")));
    }
    arguments.join(", ")
}

/// Nothing about a file follows from what it or its folder is called.
fn fixed_arguments() -> Vec<String> {
    vec![
        "compression = 'none'".into(),
        "hive_partitioning = false".into(),
    ]
}

fn marks(dialect: &CsvDialect) -> impl Iterator<Item = String> {
    [
        ("delim", Some(&dialect.delimiter)),
        ("quote", dialect.quote.as_ref()),
        ("escape", dialect.escape.as_ref()),
        ("comment", dialect.comment.as_ref()),
    ]
    .into_iter()
    .filter_map(|(name, mark)| mark.map(|mark| argument(name, mark)))
}

fn argument(name: &str, value: &str) -> String {
    format!("{name} = {}", literal(value))
}

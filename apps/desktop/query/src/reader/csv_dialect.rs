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
pub(super) const SAMPLE_ROWS: u32 = 20_480;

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

/// The row that `sniff_csv` returns, without the fields that nobody reads.
#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
pub(super) struct Sniffed {
    delimiter: String,
    quote: String,
    escape: String,
    skip_rows: u32,
    has_header: bool,
    columns: Vec<SniffedColumn>,
    date_format: Option<String>,
    timestamp_format: Option<String>,
}

impl Sniffed {
    /// How many rows of the sample are above the header.
    pub(super) const fn num_rows_above(&self) -> u32 {
        self.skip_rows
    }

    pub(super) fn names(&self) -> Vec<String> {
        let names = self.columns.iter().map(|column| column.name.clone());
        names.collect()
    }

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
/// what was detected. A comment mark is never detected, because the engine also
/// finds one in ordinary cells. Without a quote it is `"`, as in
/// `applyQuoteProbeToParseOptions`, and without an escape it is the quote.
pub(super) fn merged(options: &CsvOptions, sniffed: Sniffed) -> CsvDialect {
    let format = |chosen: &Option<String>, detected: &Option<String>| {
        format_text(chosen.as_deref()).or_else(|| format_text(detected.as_deref()))
    };
    let quote = token(options.quote.as_deref())
        .or_else(|| token(Some(&sniffed.quote)))
        .unwrap_or_else(|| QUOTE.into());
    // A blank escape is a choice too, so no detected one replaces it.
    let escape = token(options.escape.as_deref().or(Some(&sniffed.escape)));
    CsvDialect {
        escape: escape.or_else(|| Some(quote.clone())),
        quote: Some(quote),
        newline_delimiter: None,
        comment: token(options.comment.as_deref()),
        skip_rows: options.skip_rows.unwrap_or(sniffed.skip_rows),
        has_header: options.has_header.unwrap_or(sniffed.has_header),
        columns: if options.columns.is_empty() {
            sniffed.columns.into_iter().map(known_column).collect()
        } else {
            options.columns.clone()
        },
        date_format: format(&options.date_format, &sniffed.date_format),
        timestamp_format: format(&options.timestamp_format, &sniffed.timestamp_format),
        delimiter: options.delimiter.clone().unwrap_or(sniffed.delimiter),
    }
}

/// Follows `columnsFromSniffRow`. A type that the app does not know is text.
fn known_column(column: SniffedColumn) -> Column {
    Column {
        name: column.name,
        data_type: if is_known_type(&column.data_type) {
            column.data_type.to_uppercase()
        } else {
            "VARCHAR".into()
        },
    }
}

/// Reports whether the app knows a type.
pub(super) fn is_known_type(data_type: &str) -> bool {
    KNOWN_TYPES.contains(&data_type.to_uppercase().as_str())
}

/// Follows `normalizeDuckDbCsvOptionToken`.
fn token(text: Option<&str>) -> Option<String> {
    text.filter(|text| !matches!(text.trim(), "" | NOTHING))
        .map(str::to_owned)
}

/// Follows `optionalTrimmedCsvFormat`.
fn format_text(text: Option<&str>) -> Option<String> {
    token(text.map(str::trim))
}

/// The arguments of `sniff_csv` after the file, in which every row ends with
/// `\n`. Follows `buildSniffCsvConstraintArgs`.
pub(super) fn sniff_arguments(dialect: &CsvDialect) -> String {
    let mut arguments = vec![
        // Nothing about a file follows from what it or its folder is called.
        "compression = 'none'".into(),
        "hive_partitioning = false".into(),
        "header = true".into(),
        format!("sample_size = {SAMPLE_ROWS}"),
        // Otherwise the engine takes the first line end for the one of every
        // row, also when it stands inside quotes.
        argument("new_line", "\\n"),
    ];
    arguments.extend(marks(dialect));
    if dialect.comment.is_none() {
        arguments.push(argument("comment", ""));
    }
    arguments.join(", ")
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

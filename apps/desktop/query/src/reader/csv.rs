//! Reads a CSV file with the steps of the web app, so both give the same
//! columns, types and rows. Each function names the one in
//! `src/clients/DuckDbClient/csvParse` that it follows.

use avandar_query::{
    CsvDetails, CsvDialect, CsvOptions, Details, ImportError,
    wire::{ImportAction, ImportTask, Imported, REJECTS_TABLE},
};

use super::{
    Failure, Kept, Reader,
    csv_dialect::{
        QUOTE, Sniffed, dialect_from_options, has_zero_byte, merged, read_arguments,
        sniff_arguments, token,
    },
    utf8_text::Utf8Text,
};
use crate::engine::literal;

/// How often a file is read before its last result counts.
const MOST_ATTEMPTS: u32 = 5;

/// How much of a line that did not become a row is kept.
const REJECTED_CHARACTERS: u32 = 10_000;

/// Keeps the rows of a CSV file.
pub(super) fn import(
    reader: &Reader<'_>,
    task: &ImportTask,
    options: &CsvOptions,
) -> Result<Imported, ImportError> {
    if has_zero_byte(options) {
        return Err(ImportError::InvalidOptions);
    }
    let text = Utf8Text::open(reader, &task.source)?;
    if text.is_empty {
        return Err(ImportError::NoRows);
    }
    let file = CsvFile {
        reader,
        text: &text,
        options,
    };
    let ((columns, rows), dialect) = match task.action {
        ImportAction::Inspect => file.preview(),
        ImportAction::Convert => file.load(),
    }
    .map_err(|failure| failure.sorted(|error| file.reason(error)))?;
    Ok(Imported {
        columns,
        rows,
        details: Details::Csv(CsvDetails {
            dialect: Box::new(dialect),
            // The library reads them from their table.
            rejected_rows: Vec::new(),
        }),
    })
}

struct CsvFile<'a> {
    reader: &'a Reader<'a>,
    text: &'a Utf8Text,
    options: &'a CsvOptions,
}

impl CsvFile<'_> {
    /// Follows `sniffCsvFile`.
    fn preview(&self) -> Result<(Kept, CsvDialect), Failure> {
        let dialect = self.sniff(&dialect_from_options(self.options))?;
        let kept = self.reader.keep_preview(&self.rows(&dialect, false))?;
        Ok((kept, dialect))
    }

    /// Follows `runCsvParseAttempts`: reads the file until it has rows and none
    /// was lost to a quote that nobody detected. It stops early when another
    /// attempt would do the same again.
    fn load(&self) -> Result<(Kept, CsvDialect), Failure> {
        let mut dialect = self.sniff(&dialect_from_options(self.options))?;
        let mut is_strict = true;
        let mut attempt = 1;
        loop {
            let result = self.stage(&dialect, is_strict);
            let tried = (dialect.clone(), is_strict);
            let can_change = match &result {
                Err(Failure::Engine(error)) if can_try_again(error) => {
                    enable_quotes(&mut dialect);
                    true
                }
                Err(Failure::Known(ImportError::NoRows)) => relax(&mut dialect, &mut is_strict),
                Err(_) => false,
                Ok(_) => {
                    let has_quotes = dialect.quote.is_some();
                    enable_quotes(&mut dialect);
                    !has_quotes && self.has_recoverable_rejects()?
                }
            };
            if can_change && attempt < MOST_ATTEMPTS {
                dialect = self.sniff(&dialect)?;
                attempt += 1;
                if (&dialect, is_strict) != (&tried.0, tried.1) {
                    continue;
                }
            }
            let kept = result?;
            self.keep_rejects()?;
            return Ok((kept, tried.0));
        }
    }

    /// Makes one attempt. The engine's own tables then have only its errors.
    fn stage(&self, dialect: &CsvDialect, is_strict: bool) -> Result<Kept, Failure> {
        self.reader
            .execute("DROP TABLE IF EXISTS reject_scans; DROP TABLE IF EXISTS reject_errors")?;
        self.reader.stage(&self.rows(dialect, is_strict))?;
        self.reader.staged()
    }

    /// Detects what is not `known` yet. Follows `sniffCsvWithDuckDb` and
    /// `applyQuoteProbeToParseOptions`.
    fn sniff(&self, known: &CsvDialect) -> Result<CsvDialect, Failure> {
        let sniffed: String = self.reader.value(&format!(
            "SELECT to_json(sniffed)::VARCHAR FROM sniff_csv({}, {}) sniffed",
            self.path(),
            sniff_arguments(known)
        ))?;
        let sniffed: Sniffed =
            serde_json::from_str(&sniffed).map_err(|_| ImportError::BrokenFile)?;
        let mut quote = token(Some(&sniffed.quote));
        // The engine did not look at the whole file.
        if quote.is_none() && self.text.has_quote()? {
            quote = Some(QUOTE.into());
        }
        let mut dialect = merged(known, sniffed, self.options);
        if quote.is_some() {
            dialect.quote = quote;
            dialect.escape.get_or_insert_with(|| QUOTE.into());
        }
        Ok(dialect)
    }

    /// Selects every row.
    fn rows(&self, dialect: &CsvDialect, is_strict: bool) -> String {
        format!(
            "FROM read_csv({}, {})",
            self.path(),
            read_arguments(dialect, is_strict)
        )
    }

    fn path(&self) -> String {
        literal(&self.text.path().to_string_lossy())
    }

    /// Follows `refineCsvParseOptionsAfterFailure`: reports whether quotes can
    /// save a line that did not become a row.
    fn has_recoverable_rejects(&self) -> Result<bool, Failure> {
        self.reader.value(
            "SELECT count(*) > 0 FROM temp.main.reject_errors \
             WHERE error_type::VARCHAR IN ('CAST', 'TOO MANY COLUMNS', 'MISSING COLUMNS')",
        )
    }

    /// Keeps the lines that did not become rows in [`REJECTS_TABLE`], without
    /// the engine's own words about them. Together they fit a result.
    fn keep_rejects(&self) -> Result<(), Failure> {
        self.reader.execute(&format!(
            "CREATE TEMP TABLE {REJECTS_TABLE} AS \
             SELECT line, line_byte_position, byte_position, column_idx, column_name, \
             error_type::VARCHAR AS error_type, \
             left(csv_line, {REJECTED_CHARACTERS}) AS csv_line \
             FROM temp.main.reject_errors"
        ))
    }

    /// Says why the engine did not read the file. Without choices of the person
    /// the options are always good, so it can only be the file.
    fn reason(&self, error: duckdb::Error) -> ImportError {
        let has_choices =
            dialect_from_options(self.options) != dialect_from_options(&CsvOptions::default());
        if has_choices && is_about_options(&error) {
            ImportError::InvalidOptions
        } else {
            super::reason(error)
        }
    }
}

/// Follows `resolveParseOptionsAfterEmptyStagingLoad`: changes one thing that
/// can keep every row out, or returns `false` when nothing is left to change.
///
/// Clearing the columns has no effect, as on the web, because the next sniff
/// finds them again.
fn relax(dialect: &mut CsvDialect, is_strict: &mut bool) -> bool {
    if dialect.quote.is_none() {
        enable_quotes(dialect);
    } else if *is_strict {
        *is_strict = false;
    } else if !dialect.columns.is_empty() {
        dialect.columns.clear();
    } else {
        return false;
    }
    true
}

/// Leaves quotes that are already there as they are.
fn enable_quotes(dialect: &mut CsvDialect) {
    if dialect.quote.is_none() {
        dialect.quote = Some(QUOTE.into());
        dialect.escape.get_or_insert_with(|| QUOTE.into());
    }
}

fn message_of(error: &duckdb::Error) -> &str {
    match error {
        duckdb::Error::DuckDBFailure(_, Some(message)) => message,
        _ => "",
    }
}

/// Follows `isRecoverableCsvParseError`.
fn can_try_again(error: &duckdb::Error) -> bool {
    let message = message_of(error);
    ["CSV Error", "Could not convert string", "convert column"]
        .iter()
        .any(|part| message.contains(part))
}

/// Reports whether the engine refuses an option, or finds nothing in the file
/// that fits the options. Anything else that it says is about the file.
fn is_about_options(error: &duckdb::Error) -> bool {
    [
        "Binder Error",
        "Catalog Error",
        "Parser Error",
        // A mark that is too long.
        "Invalid Input Error: The ",
        // A type.
        "Invalid Input Error: Value ",
        // A format of dates or moments.
        "Invalid Input Error: Could not parse ",
        "Invalid Input Error: Error when sniffing file",
        "Invalid Input Error: CSV Sniffer",
    ]
    .iter()
    .any(|start| message_of(error).starts_with(start))
}

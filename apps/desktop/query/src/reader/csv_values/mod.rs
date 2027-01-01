//! Builds the SQL that turns the texts of a CSV file into values, with the
//! engine's own casts.
//!
//! A cast rounds or cuts some texts to make them fit their type, and says
//! nothing. So a value counts only when it says the same as its text.

mod conversion;
mod date_format;

use avandar_query::CsvDialect;

use self::conversion::Conversion;

/// The temporary table with the texts of one part of a file. It has the place
/// of each row and one column of texts for each column of the result.
pub(super) const TEXTS_TABLE: &str = "import_texts";

/// The statements over [`TEXTS_TABLE`].
pub(super) struct Statements {
    pub(super) create: String,
    /// Selects the values of the rows whose texts all fit their types.
    pub(super) values: String,
    /// Selects the place of each other row, and the indexes of the columns
    /// whose texts do not fit, in the order of the file.
    pub(super) misfits: String,
    pub(super) num_misfits: String,
    /// True for a row whose texts all fit.
    fits: String,
    /// Counts the numbers that lose digits. Missing when no column can have
    /// one.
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
        let rounded_count_select = self.num_rounded.as_ref()?;
        Some(if has_misfits {
            format!("{rounded_count_select} WHERE {}", self.fits)
        } else {
            rounded_count_select.clone()
        })
    }
}

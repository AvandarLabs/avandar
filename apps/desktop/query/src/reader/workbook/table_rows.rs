//! Keeps the rows of a sheet's table in the engine, each value in the type of
//! its column, and writes them to files.

use std::path::PathBuf;

use avandar_query::{ImportError, wire::PREVIEW_TABLE};
use duckdb::{
    appender_params_from_iter,
    types::{TimeUnit, ToSqlOutput, Value as SqlValue, ValueRef},
};

use super::{
    column_type::ColumnType,
    sheet_cells::{Cell, SheetCells, Value},
    sheet_table::{SheetTable, TableColumn},
};
use crate::reader::{
    Failure, MOST_GROUP_ROWS, MOST_PART_BYTES, PREVIEW_ROWS, Reader, group_rows, not_kept,
};

/// The temporary table that has the rows of one part before they are written.
const ROWS_TABLE: &str = "import_rows";

/// The rows of a sheet's table from the first to the last.
pub(super) struct TableRows<'a> {
    reader: &'a Reader<'a>,
    cells: SheetCells<'a>,
    table: &'a SheetTable,
    /// The next row, and the first of its cells when that was already read.
    row: u64,
    cell: Option<Cell<'a>>,
}

impl<'a> TableRows<'a> {
    pub(super) const fn new(
        reader: &'a Reader<'a>,
        cells: SheetCells<'a>,
        table: &'a SheetTable,
    ) -> Self {
        Self {
            reader,
            cells,
            table,
            row: table.first_row,
            cell: None,
        }
    }

    /// Keeps the first rows in [`PREVIEW_TABLE`], however long they are.
    pub(super) fn keep_preview(mut self) -> Result<(), Failure> {
        self.keep(PREVIEW_TABLE, PREVIEW_ROWS.into(), usize::MAX)
    }

    /// Creates the temporary table `name` and fills it with the next rows, at
    /// most `most_rows`, or fewer when their texts reach `most_bytes`. Every
    /// value has the type of its column before the engine gets it, so a row
    /// that the engine does not keep is never the fault of the file.
    fn keep(&mut self, name: &str, most_rows: u64, most_bytes: usize) -> Result<(), Failure> {
        create_table(self.reader, &self.table.columns, name)?;
        let connection = self.reader.engine.connection();
        let mut appender = connection
            .appender_to_catalog_and_db(name, "temp", "main")
            .map_err(not_kept)?;
        let end_row = self.table.end_row.min(self.row + most_rows);
        let mut num_bytes = 0;
        while self.row < end_row && num_bytes < most_bytes {
            let values = self.next_row()?;
            num_bytes += values.iter().map(text_bytes).sum::<usize>();
            appender
                .append_row(appender_params_from_iter(&values))
                .map_err(not_kept)?;
        }
        Ok(appender.flush().map_err(not_kept)?)
    }

    /// Writes every row to files that belong together in this order, and
    /// returns them with how many rows the result can have in one group. Each
    /// file has as many, or fewer when their texts are long. The engine takes
    /// so much memory for a table with many columns that it cannot keep more
    /// rows of it.
    pub(super) fn write_parts(mut self) -> Result<(Vec<PathBuf>, u64), Failure> {
        let num_columns = self.table.columns.len() as u64;
        let mut parts = Vec::new();
        let mut most_rows = group_rows(num_columns);
        while self.row < self.table.end_row {
            let first_row = self.row;
            self.keep(ROWS_TABLE, group_rows(num_columns), MOST_PART_BYTES)?;
            // The last part has fewer rows also when they are short.
            if self.row < self.table.end_row {
                most_rows = most_rows.min(self.row - first_row);
            }
            let select = format!("FROM temp.main.{ROWS_TABLE}");
            self.reader
                .write_part(&select, num_columns, MOST_GROUP_ROWS, &mut parts)?;
            // Removing only the rows would not give the memory back.
            self.reader
                .execute(&format!("DROP TABLE temp.main.{ROWS_TABLE}"))?;
        }
        Ok((parts, most_rows))
    }

    /// Reads one row, with an empty value where the sheet has no cell.
    fn next_row(&mut self) -> Result<Vec<ToSqlOutput<'a>>, ImportError> {
        let empty = || ToSqlOutput::Owned(SqlValue::Null);
        let mut values: Vec<_> = self.table.columns.iter().map(|_| empty()).collect();
        while let Some(cell) = self.next_cell()? {
            if cell.row > self.row {
                self.cell = Some(cell);
                break;
            }
            if let Some(value) = cell.value.filter(|_| cell.row == self.row) {
                let index = cell.column - self.table.first_column;
                values[index] = typed(value, self.table.columns[index].data_type)?;
            }
        }
        self.row += 1;
        Ok(values)
    }

    fn next_cell(&mut self) -> Result<Option<Cell<'a>>, ImportError> {
        match self.cell.take() {
            Some(cell) => Ok(Some(cell)),
            None => self.cells.next(),
        }
    }
}

/// How much text a value has.
const fn text_bytes(value: &ToSqlOutput<'_>) -> usize {
    match value {
        ToSqlOutput::Borrowed(ValueRef::Text(text)) => text.len(),
        ToSqlOutput::Owned(SqlValue::Text(text)) => text.len(),
        _ => 0,
    }
}

fn create_table(reader: &Reader<'_>, columns: &[TableColumn], name: &str) -> Result<(), Failure> {
    let columns: Vec<_> = columns
        .iter()
        .map(|column| {
            let name = column.name.replace('"', "\"\"");
            format!("\"{name}\" {}", column.data_type.name())
        })
        .collect();
    reader.execute(&format!(
        "CREATE TEMP TABLE {name} ({})",
        columns.join(", ")
    ))
}

/// Turns a value into what its column holds. One that does not fit is an error,
/// because it must not become an empty value.
fn typed(value: Value<'_>, data_type: ColumnType) -> Result<ToSqlOutput<'_>, ImportError> {
    let typed = match (data_type, value) {
        (ColumnType::Text, value) => return Ok(value.into_text()),
        (ColumnType::Boolean, Value::Boolean(value)) => Some(SqlValue::Boolean(value)),
        (ColumnType::Whole, Value::Number(number)) => number.as_exact_whole().map(SqlValue::BigInt),
        (ColumnType::Decimal, Value::Number(number)) => Some(SqlValue::Double(number.value)),
        (ColumnType::Date, value) => value.moment().map(|moment| SqlValue::Date32(moment.day())),
        (ColumnType::Timestamp, value) => value
            .moment()
            .map(|moment| SqlValue::Timestamp(TimeUnit::Microsecond, moment.microseconds())),
        _ => None,
    };
    typed.map(ToSqlOutput::Owned).ok_or(ImportError::BrokenFile)
}

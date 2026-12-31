//! Keeps the rows of a sheet's table in the engine, each value in the type of its
//! column.

use avandar_query::ImportError;
use duckdb::{
    appender_params_from_iter,
    types::{TimeUnit, ToSqlOutput, Value as SqlValue},
};

use super::{
    column_type::ColumnType,
    sheet_cells::{SheetCells, Value},
    sheet_table::{SheetTable, TableColumn},
};
use crate::{
    engine::append_failure,
    reader::{Failure, Reader},
};

/// Creates a temporary table and fills it with the first rows of the sheet's
/// table. Every value has the type of its column before the engine gets it, so
/// a row that the engine does not keep is never the fault of the file.
pub(super) fn keep_rows(
    reader: &Reader<'_>,
    mut cells: SheetCells<'_>,
    table: &SheetTable,
    name: &str,
    most_rows: u32,
) -> Result<(), Failure> {
    create_table(reader, &table.columns, name)?;
    let connection = reader.engine.connection();
    let mut appender = connection
        .appender_to_catalog_and_db(name, "temp", "main")
        .map_err(not_kept)?;
    let empty = || ToSqlOutput::Owned(SqlValue::Null);
    let mut values: Vec<_> = table.columns.iter().map(|_| empty()).collect();
    let end_row = table.end_row.min(table.first_row + u64::from(most_rows));
    let mut row = table.first_row;
    while let Some(cell) = cells.next()? {
        if cell.row >= end_row {
            break;
        }
        let Some(value) = cell.value.filter(|_| cell.row >= table.first_row) else {
            continue;
        };
        // Every row of the table has a value, so none is left out here.
        if cell.row > row {
            appender
                .append_row(appender_params_from_iter(&values))
                .map_err(not_kept)?;
            values.fill_with(empty);
            row = cell.row;
        }
        let index = cell.column - table.first_column;
        values[index] = typed(value, table.columns[index].data_type)?;
    }
    appender
        .append_row(appender_params_from_iter(&values))
        .and_then(|()| appender.flush())
        .map_err(not_kept)?;
    Ok(())
}

fn not_kept(error: duckdb::Error) -> ImportError {
    append_failure(error).into()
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

//! Reads one sheet of an Excel workbook with the rules of the web app in
//! `src/clients/DuckDbClient/xlsxParse`, so both give the same names, types and
//! rows.
//!
//! The sheet is read twice. The first time finds the borders of its table and
//! the type of each column, and the second time keeps the rows.

use std::{fs::File, io::BufReader, path::Path};

use avandar_query::{
    Details, ImportError, WorkbookDetails, WorkbookOptions,
    wire::{ImportAction, ImportTask, Imported, PREVIEW_TABLE},
};
use calamine::{Reader as _, SheetType, Xlsx, XlsxError};
use duckdb::{
    appender_params_from_iter,
    types::{TimeUnit, ToSqlOutput, Value as SqlValue},
};

use super::{
    Failure, Kept, PREVIEW_ROWS, Reader, archive,
    column_type::ColumnType,
    sheet_cells::{SheetCells, Value},
    sheet_table::{SheetTable, TableColumn},
};

/// The temporary table that has every row before they are written.
const ROWS_TABLE: &str = "import_rows";

/// An open workbook.
pub(super) type Workbook = Xlsx<BufReader<File>>;

/// Keeps the rows of one sheet.
pub(super) fn import(
    reader: &Reader<'_>,
    task: &ImportTask,
    options: &WorkbookOptions,
) -> Result<Imported, Failure> {
    archive::check(reader, &task.source)?;
    let mut workbook = open(&task.source)?;
    let sheets = sheet_names(&workbook);
    let sheet = options
        .sheet
        .as_ref()
        .or_else(|| sheets.first())
        .filter(|sheet| sheets.contains(sheet))
        .cloned()
        .ok_or(ImportError::SheetMissing)?;

    let cells = SheetCells::open(reader, &mut workbook, &sheet)?;
    let table = SheetTable::find(reader, cells, options)?;
    let (columns, rows) = match (task.action, &table) {
        (ImportAction::Inspect, None) => (Vec::new(), 0),
        (ImportAction::Convert, None) => return Err(ImportError::NoRows.into()),
        (ImportAction::Inspect, Some(table)) => {
            let cells = SheetCells::open(reader, &mut workbook, &sheet)?;
            keep_rows(reader, cells, table, PREVIEW_TABLE, PREVIEW_ROWS)?;
            reader.describe(&format!("FROM temp.main.{PREVIEW_TABLE}"))?
        }
        (ImportAction::Convert, Some(table)) => {
            let cells = SheetCells::open(reader, &mut workbook, &sheet)?;
            keep_rows(reader, cells, table, ROWS_TABLE, u32::MAX)?;
            // Its texts can take most of the helper's memory.
            drop(workbook);
            stage(reader)?
        }
    };
    Ok(Imported {
        columns,
        rows,
        details: Details::Workbook(WorkbookDetails {
            sheets,
            sheet,
            rounded_numbers: table.map_or(0, |table| table.rounded_numbers),
        }),
    })
}

/// Writes the rows to the result and leaves nothing of them in the engine or in
/// its spilled data.
fn stage(reader: &Reader<'_>) -> Result<Kept, Failure> {
    reader.stage(&format!("FROM temp.main.{ROWS_TABLE}"))?;
    reader.execute(&format!("DROP TABLE temp.main.{ROWS_TABLE}"))?;
    reader.staged()
}

fn open(path: &Path) -> Result<Workbook, ImportError> {
    let file = File::open(path).map_err(|_| ImportError::SourceUnreadable)?;
    Workbook::new(BufReader::new(file)).map_err(|error| match error {
        XlsxError::Password => ImportError::ProtectedWorkbook,
        _ => ImportError::BrokenFile,
    })
}

/// Returns the names of the sheets that have cells. A chart can be a sheet of
/// its own.
fn sheet_names(workbook: &Workbook) -> Vec<String> {
    let sheets = workbook.sheets_metadata().iter();
    sheets
        .filter(|sheet| sheet.typ == SheetType::WorkSheet)
        .map(|sheet| sheet.name.clone())
        .collect()
}

/// Creates a temporary table and fills it with the first rows of the sheet's
/// table.
fn keep_rows(
    reader: &Reader<'_>,
    mut cells: SheetCells<'_>,
    table: &SheetTable,
    name: &str,
    most_rows: u32,
) -> Result<(), Failure> {
    create_table(reader, &table.columns, name)?;
    let connection = reader.engine.connection();
    let mut appender = connection.appender_to_catalog_and_db(name, "temp", "main")?;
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
            appender.append_row(appender_params_from_iter(&values))?;
            values.fill_with(empty);
            row = cell.row;
        }
        let index = cell.column - table.first_column;
        values[index] = typed(value, table.columns[index].data_type)?;
    }
    appender.append_row(appender_params_from_iter(&values))?;
    Ok(appender.flush()?)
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

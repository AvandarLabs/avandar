//! Reads one sheet of an Excel workbook with the rules of the web app in
//! `src/clients/DuckDbClient/xlsxParse`, so both give the same names, types and
//! rows.
//!
//! The sheet is read twice. The first time finds the borders of its table and
//! the type of each column, and the second time keeps the rows.

mod archive;
mod book;
mod column_names;
mod column_type;
mod excel_moment;
mod number_format;
mod sheet_cells;
mod sheet_table;
mod table_rows;

use avandar_query::{
    Details, ImportError, WorkbookDetails, WorkbookOptions,
    wire::{ImportAction, ImportTask, Imported, PREVIEW_TABLE},
};

use self::{sheet_cells::SheetCells, sheet_table::SheetContents, table_rows::keep_rows};
use super::{Failure, Kept, PREVIEW_ROWS, Reader};

/// The temporary table that has every row before they are written.
const ROWS_TABLE: &str = "import_rows";

/// Keeps the rows of one sheet.
pub(super) fn import(
    reader: &Reader<'_>,
    task: &ImportTask,
    options: &WorkbookOptions,
) -> Result<Imported, Failure> {
    archive::check(reader, &task.source)?;
    let mut book = book::open(&task.source)?;
    let sheets = book::sheet_names(&book);
    let sheet = options
        .sheet
        .as_ref()
        .or_else(|| sheets.first())
        .filter(|sheet| sheets.contains(sheet))
        .cloned()
        .ok_or(ImportError::SheetMissing)?;

    let cells = SheetCells::open(reader, &mut book, &sheet)?;
    let SheetContents { table, rows_below } = SheetContents::find(reader, cells, options)?;
    let (columns, rows) = match (task.action, &table) {
        (ImportAction::Inspect, None) => (Vec::new(), 0),
        (ImportAction::Convert, None) => return Err(ImportError::NoRows.into()),
        (ImportAction::Inspect, Some(table)) => {
            let cells = SheetCells::open(reader, &mut book, &sheet)?;
            keep_rows(reader, cells, table, PREVIEW_TABLE, PREVIEW_ROWS)?;
            reader.describe(&format!("FROM temp.main.{PREVIEW_TABLE}"))?
        }
        (ImportAction::Convert, Some(table)) => {
            let cells = SheetCells::open(reader, &mut book, &sheet)?;
            keep_rows(reader, cells, table, ROWS_TABLE, u32::MAX)?;
            // Its texts can take most of the helper's memory.
            drop(book);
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
            rows_below,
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

//! Finds the table of a sheet, the name and the type of each of its columns, and
//! what is below it.

use avandar_query::{ImportError, RowsBelow, WorkbookOptions};

use super::{
    column_names::{from_headers, letters},
    column_type::{ColumnType, Evidence},
    sheet_cells::{Cell, SheetCells, Value},
};
use crate::reader::{Failure, Reader};

/// Where a table is. Rows and columns are counted from 0.
pub(super) struct SheetTable {
    /// The first row below the header.
    pub(super) first_row: u64,
    /// The row after the last one.
    pub(super) end_row: u64,
    pub(super) first_column: usize,
    pub(super) columns: Vec<TableColumn>,
    /// How many whole numbers can have lost their last digits.
    pub(super) rounded_numbers: u64,
}

pub(super) struct TableColumn {
    pub(super) name: String,
    pub(super) data_type: ColumnType,
}

/// What a sheet has.
pub(super) struct SheetContents {
    /// Missing when there is no row below the header.
    pub(super) table: Option<SheetTable>,
    pub(super) rows_below: Option<RowsBelow>,
}

impl SheetContents {
    /// Reads a whole sheet. Follows `scanXlsxSheet`, which leaves out the rows
    /// below the table without a word.
    ///
    /// The table starts `skip_rows` rows below the first row with cells, and
    /// ends before the first row without a value. It has every column from the
    /// first to the last one with a header or a value.
    pub(super) fn find(
        reader: &Reader<'_>,
        mut cells: SheetCells<'_>,
        options: &WorkbookOptions,
    ) -> Result<Self, Failure> {
        let mut scan = None;
        let mut rows_below = None;
        while let Some(cell) = cells.next()? {
            let scan = scan.get_or_insert_with(|| Scan::from_first_row(cell.row, options));
            if cell.row > scan.end_row {
                rows_below = count_rows(cell, &mut cells)?;
                break;
            }
            scan.add(reader, cell)?;
        }
        let scan = scan.filter(|scan| scan.end_row > scan.first_row);
        if let Some(scan) = &scan {
            reader.check_columns(scan.num_columns())?;
        }
        Ok(Self {
            table: scan.map(|scan| scan.into_table(options)),
            rows_below,
        })
    }
}

/// Counts the rows with a value from the one of `cell` to the end of the sheet.
fn count_rows(
    cell: Cell<'_>,
    cells: &mut SheetCells<'_>,
) -> Result<Option<RowsBelow>, ImportError> {
    let mut found: Option<RowsBelow> = None;
    let mut last_row = None;
    let mut next = Some(cell);
    while let Some(cell) = next {
        if cell.value.is_some() && last_row != Some(cell.row) {
            last_row = Some(cell.row);
            let rows = found.get_or_insert(RowsBelow {
                // Excel counts from 1.
                first_row: cell.row + 1,
                num_rows: 0,
            });
            rows.num_rows += 1;
        }
        next = cells.next()?;
    }
    Ok(found)
}

/// What has been read of a sheet.
struct Scan {
    /// The row of the header if there is one, and otherwise the first row.
    table_row: u64,
    first_row: u64,
    /// The row after the last one with a value.
    end_row: u64,
    /// The first and the last column.
    borders: Option<(usize, usize)>,
    headers: Vec<(usize, String)>,
    /// What the rows below the header have, by the columns of the sheet.
    evidence: Vec<Evidence>,
    rounded_numbers: u64,
}

impl Scan {
    fn from_first_row(row: u64, options: &WorkbookOptions) -> Self {
        let table_row = row + u64::from(options.skip_rows);
        let first_row = table_row + u64::from(options.has_header);
        Self {
            table_row,
            first_row,
            end_row: first_row,
            borders: None,
            headers: Vec::new(),
            evidence: Vec::new(),
            rounded_numbers: 0,
        }
    }

    fn add(&mut self, reader: &Reader<'_>, cell: Cell<'_>) -> Result<(), Failure> {
        let Some(value) = cell.value.filter(|_| cell.row >= self.table_row) else {
            return Ok(());
        };
        let (first, last) = self.borders.unwrap_or((cell.column, cell.column));
        let (first, last) = (first.min(cell.column), last.max(cell.column));
        self.borders = Some((first, last));
        if cell.row < self.first_row {
            self.headers.push((cell.column, header(reader, value)?));
            return Ok(());
        }
        let num_cells = (cell.row - self.first_row + 1) * self.num_columns();
        if num_cells > reader.engine.limits().workbook_cells {
            // One value far to the right adds cells to every row, so the width
            // explains more.
            reader.check_columns(self.num_columns())?;
            return Err(ImportError::CellLimit.into());
        }
        self.end_row = cell.row + 1;
        if self.evidence.len() <= cell.column {
            self.evidence.resize(cell.column + 1, Evidence::default());
        }
        self.evidence[cell.column].add(&value);
        if let Value::Number(number) = value
            && number.is_rounded()
        {
            self.rounded_numbers += 1;
        }
        Ok(())
    }

    /// How many columns there are from the first to the last one.
    fn num_columns(&self) -> u64 {
        self.borders
            .map_or(0, |(first, last)| (last - first + 1) as u64)
    }

    fn into_table(self, options: &WorkbookOptions) -> SheetTable {
        let (first, last) = self.borders.unwrap_or_default();
        let names = if options.has_header {
            let mut headers = vec![String::new(); last - first + 1];
            for (column, header) in self.headers {
                headers[column - first] = header;
            }
            from_headers(&headers)
        } else {
            (first..=last).map(letters).collect()
        };
        let evidence = |column| self.evidence.get(column).copied().unwrap_or_default();
        SheetTable {
            first_row: self.first_row,
            end_row: self.end_row,
            first_column: first,
            columns: names
                .into_iter()
                .zip(first..)
                .map(|(name, column)| TableColumn {
                    name,
                    data_type: evidence(column).column_type(),
                })
                .collect(),
            rounded_numbers: self.rounded_numbers,
        }
    }
}

/// Reads a header like a cell of a column of text.
fn header(reader: &Reader<'_>, value: Value<'_>) -> Result<String, Failure> {
    let connection = reader.engine.connection();
    Ok(connection.query_row("SELECT ?::VARCHAR", [value.into_text()], |row| row.get(0))?)
}

//! Opens a workbook and names its sheets.

use std::{fs::File, io::BufReader, path::Path};

use avandar_query::ImportError;
use calamine::{Reader as _, SheetType, Xlsx, XlsxError};

/// An open workbook.
pub(super) type Book = Xlsx<BufReader<File>>;

pub(super) fn open(path: &Path) -> Result<Book, ImportError> {
    let file = File::open(path).map_err(|_| ImportError::SourceUnreadable)?;
    Book::new(BufReader::new(file)).map_err(|error| match error {
        XlsxError::Password => ImportError::ProtectedWorkbook,
        _ => ImportError::BrokenFile,
    })
}

/// Returns the names of the sheets that have cells. A chart can be a sheet of
/// its own.
pub(super) fn sheet_names(book: &Book) -> Vec<String> {
    let sheets = book.sheets_metadata().iter();
    sheets
        .filter(|sheet| sheet.typ == SheetType::WorkSheet)
        .map(|sheet| sheet.name.clone())
        .collect()
}

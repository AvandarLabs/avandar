//! Reads a Parquet file.

use std::path::Path;

use avandar_query::{
    Details,
    wire::{ImportAction, ImportTask, Imported},
};

use super::{Failure, Reader};
use crate::engine::literal;

/// Keeps the file's rows in their order. The result is a file of its own, never
/// a copy, because the chosen file can hold metadata that is nobody else's
/// business.
pub(super) fn import(reader: &Reader<'_>, task: &ImportTask) -> Result<Imported, Failure> {
    let select = rows_of(&task.source);
    let (columns, rows) = match task.action {
        ImportAction::Inspect => reader.keep_preview(&select),
        ImportAction::Convert => reader.stage(&select).and_then(|()| reader.staged()),
    }?;
    Ok(Imported {
        columns,
        rows,
        details: Details::Parquet,
    })
}

/// Selects every row of the Parquet file at `path`.
pub(super) fn rows_of(path: &Path) -> String {
    // Otherwise a folder called `country=KE` adds a column.
    format!(
        "FROM read_parquet({}, hive_partitioning = false)",
        literal(&path.to_string_lossy())
    )
}

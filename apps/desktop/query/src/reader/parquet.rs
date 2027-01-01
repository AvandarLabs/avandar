//! Reads a Parquet file.

use std::{path::PathBuf, slice};

use avandar_query::{
    Details,
    wire::{ImportAction, ImportTask, Imported, PREVIEW_TABLE},
};

use super::{Failure, Kept, MOST_GROUP_ROWS, Reader};
use crate::engine::literal;

/// How many columns of a file are read together. The engine takes a whole row
/// group of each of them into memory, and the program that wrote the file chose
/// how many rows that is.
const COLUMNS_AT_ONCE: usize = 100;

/// Keeps the file's rows in their order. The result is a file of its own, never
/// a copy, because the chosen file can hold metadata that is nobody else's
/// business.
pub(super) fn import(reader: &Reader<'_>, task: &ImportTask) -> Result<Imported, Failure> {
    let file = table_of(slice::from_ref(&task.source));
    let select = format!("FROM {file}");
    let num_columns = reader.count_columns(&select)?;
    reader.check_columns(num_columns)?;
    let is_wide = num_columns > COLUMNS_AT_ONCE as u64;
    let (columns, rows) = match task.action {
        ImportAction::Inspect if is_wide => keep_wide_preview(reader, &file, num_columns),
        ImportAction::Inspect => reader.keep_preview(&select),
        ImportAction::Convert if is_wide => stage_wide(reader, &file, num_columns),
        ImportAction::Convert => reader
            .stage(&select, MOST_GROUP_ROWS)
            .and_then(|()| reader.staged()),
    }?;
    Ok(Imported {
        columns,
        rows,
        details: Details::Parquet,
    })
}

/// Keeps the first rows of each group of columns, and puts them side by side.
fn keep_wide_preview(reader: &Reader<'_>, file: &str, num_columns: u64) -> Result<Kept, Failure> {
    let mut groups = Vec::new();
    for select in column_groups(file, num_columns) {
        let group = format!("{PREVIEW_TABLE}_{}", groups.len());
        reader.keep_first_rows(&select, &group)?;
        groups.push(format!("temp.main.{group}"));
    }
    let kept = reader.keep_preview(&side_by_side(&groups))?;
    for group in groups {
        reader.execute(&format!("DROP TABLE {group}"))?;
    }
    Ok(kept)
}

/// Writes each group of columns to a file of its own, and then the result from
/// all of them.
fn stage_wide(reader: &Reader<'_>, file: &str, num_columns: u64) -> Result<Kept, Failure> {
    let mut parts = Vec::new();
    for select in column_groups(file, num_columns) {
        reader.write_part(&select, num_columns, &mut parts)?;
    }
    let groups: Vec<_> = parts
        .iter()
        .map(|part| table_of(slice::from_ref(part)))
        .collect();
    reader.stage_parts(&side_by_side(&groups), &parts, MOST_GROUP_ROWS)
}

/// Selects the columns of `file` in groups that fit the memory. A column goes by
/// its number, because its name can be anything.
fn column_groups(file: &str, num_columns: u64) -> Vec<String> {
    let columns: Vec<_> = (1..=num_columns)
        .map(|column| format!("#{column}"))
        .collect();
    columns
        .chunks(COLUMNS_AT_ONCE)
        .map(|group| format!("SELECT {} FROM {file}", group.join(", ")))
        .collect()
}

/// Selects every column of tables that each have some columns of the same rows.
/// The engine reads such tables together from the first row to the last, and
/// keeps none of them in memory as a whole.
fn side_by_side(tables: &[String]) -> String {
    let tables: Vec<_> = tables
        .iter()
        .enumerate()
        // Each Parquet file has hidden columns, for example `filename`. A column
        // of that name is ambiguous when the tables share one name.
        .map(|(index, table)| format!("{table} AS group_{index}"))
        .collect();
    format!("FROM {}", tables.join(" POSITIONAL JOIN "))
}

/// The rows of Parquet files, one file after the other.
pub(super) fn table_of(files: &[PathBuf]) -> String {
    let files: Vec<_> = files
        .iter()
        .map(|file| literal(&file.to_string_lossy()))
        .collect();
    // Otherwise a folder called `country=KE` adds a column.
    format!(
        "read_parquet([{}], hive_partitioning = false)",
        files.join(", ")
    )
}

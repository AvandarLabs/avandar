//! The server's version of each record that a saved edit covers.

use rusqlite::{Connection, OptionalExtension, Transaction};
use uuid::Uuid;

use super::{Row, SyncError, TableSpec, load_row_by_pk};

/// Server version kept beneath local edits of a row.
pub(crate) enum BaseRow {
    /// No edit covers the row, so none is kept.
    Unedited,
    /// The server has no row that the person can read.
    Missing,
    Present(Row),
}

pub(crate) fn load_base_row(
    conn: &Connection,
    table_spec: &TableSpec,
    key: Uuid,
) -> Result<BaseRow, SyncError> {
    let base: Option<(bool, Option<String>)> = conn
        .query_row(
            "SELECT existed, row_json FROM base_rows WHERE table_name = ?1 AND row_key = ?2",
            (table_spec.name.as_str(), key.to_string()),
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    match base {
        None => Ok(BaseRow::Unedited),
        Some((false, _)) => Ok(BaseRow::Missing),
        Some((true, Some(row_json))) => Ok(BaseRow::Present(serde_json::from_str(&row_json)?)),
        Some((true, None)) => Err(SyncError::CorruptState {
            detail: format!("invalid base_rows entry for {}({key})", table_spec.name),
        }),
    }
}

pub(super) fn snapshot_base_row_if_absent(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    key: Uuid,
) -> Result<(), SyncError> {
    let key_str = key.to_string();
    let already_exists: bool = tx
        .query_row(
            "SELECT 1 FROM base_rows WHERE table_name = ?1 AND row_key = ?2",
            (table_spec.name.as_str(), key_str.as_str()),
            |_| Ok(()),
        )
        .optional()?
        .is_some();

    if already_exists {
        return Ok(());
    }

    let row = load_row_by_pk(tx, table_spec, key)?;
    store_base_row(tx, table_spec, key, row.as_ref())
}

/// Records the server's version of a row that local edits cover. `None` means
/// that the server has no readable row.
pub(crate) fn store_base_row(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    key: Uuid,
    row: Option<&Row>,
) -> Result<(), SyncError> {
    let row_json = row.map(serde_json::to_string).transpose()?;
    tx.execute(
        "INSERT OR REPLACE INTO base_rows (table_name, row_key, existed, row_json)
         VALUES (?1, ?2, ?3, ?4)",
        (
            table_spec.name.as_str(),
            key.to_string(),
            row.is_some(),
            row_json,
        ),
    )?;
    Ok(())
}

/// Records that the server has no readable row under local edits any more. Its last
/// version stays as long as these edits do, because a copy needs it if the server
/// proves that the record was deleted. `accepted` takes its place if the server
/// accepted edits since the pull that brought it.
pub(crate) fn mark_base_row_missing(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    key: Uuid,
    accepted: Option<&Row>,
) -> Result<(), SyncError> {
    let accepted_json = accepted.map(serde_json::to_string).transpose()?;
    tx.execute(
        "INSERT INTO base_rows (table_name, row_key, existed, row_json) VALUES (?1, ?2, 0, ?3)
         ON CONFLICT (table_name, row_key) DO UPDATE
           SET existed = 0, row_json = coalesce(excluded.row_json, row_json)",
        (table_spec.name.as_str(), key.to_string(), accepted_json),
    )?;
    Ok(())
}

/// Removes the base rows that no saved edit covers any more. A blocked edit covers
/// its records too: reads do not show it, but a correction can send it later.
pub(crate) fn drop_unused_base_rows(tx: &Transaction<'_>) -> Result<(), SyncError> {
    tx.execute(
        "DELETE FROM base_rows WHERE NOT EXISTS
           (SELECT 1 FROM operation_keys k JOIN operations o ON o.seq = k.operation_seq
            WHERE k.table_name = base_rows.table_name AND k.row_key = base_rows.row_key
              AND o.state <> 'refused')",
        [],
    )?;
    Ok(())
}

/// Returns the last version of a record that the server sent, also if it is gone
/// since.
pub(crate) fn load_last_server_row(
    conn: &Connection,
    table_spec: &TableSpec,
    key: Uuid,
) -> Result<Option<Row>, SyncError> {
    let base: Option<Option<String>> = conn
        .query_row(
            "SELECT row_json FROM base_rows WHERE table_name = ?1 AND row_key = ?2",
            (table_spec.name.as_str(), key.to_string()),
            |row| row.get(0),
        )
        .optional()?;
    match base {
        // No edit covers the record, so reads show the server's version.
        None => load_row_by_pk(conn, table_spec, key),
        Some(row_json) => Ok(row_json.as_deref().map(serde_json::from_str).transpose()?),
    }
}

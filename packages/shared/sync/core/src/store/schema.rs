//! Creates the tables of the queue and of the catalog.

use rusqlite::Transaction;

use super::{Catalog, ColumnType, SyncError, TableSpec};
use crate::pull::staging;

/// Tables that hold the queue and the state of the store.
const QUEUE_SCHEMA: &str = "CREATE TABLE IF NOT EXISTS state (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            contract INTEGER NOT NULL,
            workspace_id TEXT,
            person_id TEXT NOT NULL,
            change_seq INTEGER NOT NULL DEFAULT 0,
            last_pull_complete INTEGER NOT NULL DEFAULT 0,
            server_id TEXT,
            removed INTEGER NOT NULL DEFAULT 0,
            last_submitted_at TEXT
        ) STRICT;

        CREATE TABLE IF NOT EXISTS operations (
            seq INTEGER PRIMARY KEY AUTOINCREMENT,
            operation_id TEXT NOT NULL UNIQUE,
            workspace_id TEXT,
            state TEXT NOT NULL CHECK (state IN ('waiting', 'sending', 'accepted', 'refused', 'blocked')),
            request_bytes BLOB NOT NULL,
            submitted_at TEXT NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0,
            last_error TEXT,
            refusal_reason TEXT,
            refused_change INTEGER,
            refusal_message TEXT,
            refusal_hint TEXT,
            blocked_by_seq INTEGER REFERENCES operations(seq),
            waits_for_file INTEGER NOT NULL DEFAULT 0 CHECK (waits_for_file IN (0, 1))
        ) STRICT;

        CREATE INDEX IF NOT EXISTS idx_operations__state_seq
            ON operations (state, seq);

        CREATE INDEX IF NOT EXISTS idx_operations__blocked_by_seq
            ON operations (blocked_by_seq);

        CREATE TABLE IF NOT EXISTS operation_keys (
            operation_seq INTEGER NOT NULL REFERENCES operations(seq) ON DELETE CASCADE,
            change_index INTEGER NOT NULL,
            table_name TEXT NOT NULL,
            row_key TEXT NOT NULL,
            change_kind TEXT NOT NULL CHECK (change_kind IN ('insert', 'update', 'delete')),
            missing_reason TEXT CHECK (missing_reason IN ('deleted', 'unavailable')),
            deleted_record TEXT CHECK (deleted_record IS NULL OR missing_reason = 'deleted'),
            PRIMARY KEY (operation_seq, change_index)
        ) STRICT;

        CREATE INDEX IF NOT EXISTS idx_operation_keys__table_key
            ON operation_keys (table_name, row_key);

        CREATE TABLE IF NOT EXISTS operation_references (
            operation_seq INTEGER NOT NULL REFERENCES operations(seq) ON DELETE CASCADE,
            table_name TEXT NOT NULL,
            row_key TEXT NOT NULL,
            PRIMARY KEY (operation_seq, table_name, row_key)
        ) STRICT;

        CREATE TABLE IF NOT EXISTS base_rows (
            table_name TEXT NOT NULL,
            row_key TEXT NOT NULL,
            existed INTEGER NOT NULL CHECK (existed IN (0, 1)),
            row_json TEXT,
            PRIMARY KEY (table_name, row_key)
        ) STRICT;";

pub(super) fn initialize_schema(tx: &Transaction<'_>, catalog: &Catalog) -> Result<(), SyncError> {
    tx.execute_batch(QUEUE_SCHEMA)?;
    tx.execute_batch(staging::SCHEMA)?;

    for table in &catalog.tables {
        let mut col_defs = Vec::with_capacity(table.columns.len());
        for col in &table.columns {
            let sql_type = match col.column_type {
                ColumnType::Uuid
                | ColumnType::Text
                | ColumnType::Timestamp
                | ColumnType::Json
                | ColumnType::JsonObject => "TEXT",
                ColumnType::Integer | ColumnType::Boolean => "INTEGER",
                ColumnType::Real => "REAL",
            };
            if col.name == table.primary_key {
                col_defs.push(format!("\"{}\" {sql_type} PRIMARY KEY NOT NULL", col.name));
            } else {
                col_defs.push(format!("\"{}\" {sql_type}", col.name));
            }
        }
        let ddl = format!(
            "CREATE TABLE IF NOT EXISTS \"{}\" ({}) STRICT;",
            table.name,
            col_defs.join(", ")
        );
        tx.execute_batch(&ddl)?;

        if let Some(ws_col) = &table.workspace_column {
            create_index(tx, table, ws_col)?;
        }
    }

    create_child_link_indexes(tx, catalog)
}

fn create_child_link_indexes(tx: &Transaction<'_>, catalog: &Catalog) -> Result<(), SyncError> {
    // A delete looks up the child records that go with its record.
    let parents = catalog.tables.iter().filter(|table| table.deletable);
    for (child, link) in parents.flat_map(|parent| catalog.child_links(parent)) {
        create_index(tx, child, link)?;
    }
    Ok(())
}

/// Creates the index of a column, unless it exists.
fn create_index(tx: &Transaction<'_>, table: &TableSpec, column: &str) -> Result<(), SyncError> {
    tx.execute_batch(&format!(
        "CREATE INDEX IF NOT EXISTS \"idx_{}__{column}\" ON \"{}\" (\"{column}\");",
        table.name, table.name
    ))?;
    Ok(())
}

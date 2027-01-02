//! Validates and normalizes catalog contracts before creating local tables.

use std::collections::BTreeSet;

use super::{Catalog, ColumnDefault, ColumnSpec, ColumnType, TableScope, TableSpec};
use crate::store::{SyncError, ValueOrigin, validate_and_normalize_value};

const RESERVED_TABLES: &[&str] = &[
    "operations",
    "operation_keys",
    "operation_references",
    "base_rows",
    "row_versions",
    "pull_rows",
    "pull_gone",
    "local_records",
    "state",
    "answers",
    "files",
];

pub fn validate_and_normalize_catalog(catalog: &mut Catalog) -> Result<(), SyncError> {
    if catalog.contract != 1 {
        return Err(SyncError::InvalidCatalog {
            detail: format!("unsupported contract version {}", catalog.contract),
        });
    }
    if catalog.tables.is_empty() {
        return Err(SyncError::InvalidCatalog {
            detail: "catalog must define at least one table".to_owned(),
        });
    }

    let mut seen_tables = BTreeSet::new();
    for table in &mut catalog.tables {
        if !is_valid_identifier(&table.name) {
            return Err(SyncError::InvalidCatalog {
                detail: format!("invalid table identifier: {}", table.name),
            });
        }
        if RESERVED_TABLES.contains(&table.name.as_str()) || table.name.starts_with("sqlite_") {
            return Err(SyncError::InvalidCatalog {
                detail: format!("reserved table name: {}", table.name),
            });
        }
        if !seen_tables.insert(table.name.clone()) {
            return Err(SyncError::InvalidCatalog {
                detail: format!("duplicate table name: {}", table.name),
            });
        }

        validate_scope(table)?;
        validate_columns(table)?;
        validate_change_time(table)?;

        let pk = table
            .column(&table.primary_key)
            .ok_or_else(|| SyncError::InvalidCatalog {
                detail: format!(
                    "table {} missing primary key column {}",
                    table.name, table.primary_key
                ),
            })?;
        if pk.column_type != ColumnType::Uuid || pk.nullable {
            return Err(SyncError::InvalidCatalog {
                detail: format!(
                    "primary key {}.{} must be a non-null UUID",
                    table.name, pk.name
                ),
            });
        }
        if pk.write_policy.is_writable_on_update() {
            return Err(SyncError::InvalidCatalog {
                detail: format!(
                    "primary key {}.{} cannot be writable on update",
                    table.name, pk.name
                ),
            });
        }

        validate_workspace_column(table)?;
    }

    Ok(())
}

/// Checks the column that names the workspace of a row, if the table has one.
fn validate_workspace_column(table: &TableSpec) -> Result<(), SyncError> {
    if let Some(ws_col_name) = &table.workspace_column {
        let ws_col = table
            .column(ws_col_name)
            .ok_or_else(|| SyncError::InvalidCatalog {
                detail: format!(
                    "table {} missing workspace column {ws_col_name}",
                    table.name
                ),
            })?;
        // The server may keep rows that belong to no workspace. A pull refuses them.
        if ws_col.column_type != ColumnType::Uuid {
            return Err(SyncError::InvalidCatalog {
                detail: format!(
                    "workspace column {}.{ws_col_name} must be a UUID",
                    table.name
                ),
            });
        }
        if ws_col.write_policy.is_writable_on_update() {
            return Err(SyncError::InvalidCatalog {
                detail: format!(
                    "workspace column {}.{ws_col_name} cannot be writable on update",
                    table.name
                ),
            });
        }
    }
    Ok(())
}

/// Checks that one store can hold every table. Account data has no workspace,
/// and a store that belongs to one workspace must not hold any of it.
pub fn validate_store_scope(catalog: &Catalog) -> Result<(), SyncError> {
    let is_account_store = catalog.workspace_id.is_none();
    if let Some(table) = catalog
        .tables
        .iter()
        .find(|table| table.is_account() != is_account_store)
    {
        return Err(SyncError::InvalidCatalog {
            detail: format!(
                "account and workspace tables need separate stores: {}",
                table.name
            ),
        });
    }
    Ok(())
}

fn validate_change_time(table: &TableSpec) -> Result<(), SyncError> {
    let Some(name) = &table.change_time_column else {
        return Ok(());
    };
    if table
        .column(name)
        .is_some_and(|col| col.column_type == ColumnType::Timestamp)
    {
        return Ok(());
    }
    Err(SyncError::InvalidCatalog {
        detail: format!("change time {}.{name} must be a timestamp", table.name),
    })
}

fn validate_columns(table: &mut TableSpec) -> Result<(), SyncError> {
    let mut seen_cols = BTreeSet::new();
    for col in &mut table.columns {
        if !is_valid_identifier(&col.name) {
            return Err(SyncError::InvalidCatalog {
                detail: format!("invalid column identifier: {}.{}", table.name, col.name),
            });
        }
        if !seen_cols.insert(col.name.clone()) {
            return Err(SyncError::InvalidCatalog {
                detail: format!("duplicate column: {}.{}", table.name, col.name),
            });
        }
        if col.default_value == Some(ColumnDefault::GeneratedUuid) && col.name != table.primary_key
        {
            return Err(SyncError::InvalidCatalog {
                detail: format!(
                    "generated UUID default must be the preassigned primary key: {}.{}",
                    table.name, col.name
                ),
            });
        }
        if let Some(values) = &col.enum_values
            && (col.column_type != ColumnType::Text
                || values.is_empty()
                || values.iter().collect::<BTreeSet<_>>().len() != values.len())
        {
            return Err(SyncError::InvalidCatalog {
                detail: format!("invalid enum for {}.{}", table.name, col.name),
            });
        }
        validate_and_normalize_column_default(&table.name, col)?;
    }

    Ok(())
}

fn validate_and_normalize_column_default(
    table_name: &str,
    col: &mut ColumnSpec,
) -> Result<(), SyncError> {
    match col.default_value.as_ref() {
        Some(ColumnDefault::Literal(default_val)) => {
            let normalized =
                validate_and_normalize_value(table_name, col, default_val, ValueOrigin::Local)?;
            col.default_value = Some(ColumnDefault::Literal(normalized));
        }
        Some(ColumnDefault::SubmittedAt) if col.column_type != ColumnType::Timestamp => {
            return Err(SyncError::InvalidCatalog {
                detail: format!(
                    "column {table_name}.{} uses submitted_at default but is not a timestamp",
                    col.name
                ),
            });
        }
        Some(ColumnDefault::PersonId | ColumnDefault::GeneratedUuid)
            if col.column_type != ColumnType::Uuid =>
        {
            return Err(SyncError::InvalidCatalog {
                detail: format!(
                    "column {table_name}.{} uses a UUID default on a non-UUID column",
                    col.name
                ),
            });
        }
        Some(
            ColumnDefault::SubmittedAt | ColumnDefault::PersonId | ColumnDefault::GeneratedUuid,
        )
        | None => {}
    }
    Ok(())
}

fn is_valid_identifier(ident: &str) -> bool {
    let bytes = ident.as_bytes();
    if bytes.is_empty() || bytes.len() > 63 {
        return false;
    }
    bytes[0].is_ascii_lowercase()
        && bytes[1..]
            .iter()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || *b == b'_')
}

fn validate_scope(table: &TableSpec) -> Result<(), SyncError> {
    let valid = match &table.scope {
        TableScope::Workspace { column } => {
            column == "workspace_id" && table.workspace_column.as_ref() == Some(column)
        }
        TableScope::Account { account } => *account && table.workspace_column.is_none(),
        TableScope::Through { through, column } => {
            column == "workspace_id"
                && table.workspace_column.is_none()
                && !through.is_empty()
                && through.iter().collect::<BTreeSet<_>>().len() == through.len()
                && through.iter().all(|name| {
                    table
                        .column(name)
                        .is_some_and(|col| col.column_type == ColumnType::Uuid && !col.nullable)
                })
        }
    };
    if !valid {
        return Err(SyncError::InvalidCatalog {
            detail: format!("invalid scope for {}", table.name),
        });
    }
    Ok(())
}

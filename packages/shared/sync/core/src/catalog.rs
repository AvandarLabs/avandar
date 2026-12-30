//! Generated schema contracts and validation, with identities bound at runtime.

use crate::store::{SyncError, TimestampValidation, validate_and_normalize_value};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeSet;
use uuid::Uuid;

const RESERVED_TABLES: &[&str] = &[
    "operations",
    "operation_keys",
    "base_rows",
    "state",
    "answers",
    "files",
];

/// Supported catalog column types.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ColumnType {
    /// RFC 4122 UUID encoded as a lowercase string.
    Uuid,
    /// UTF-8 string value.
    Text,
    /// Signed 64-bit integer value.
    Integer,
    /// Finite floating-point value.
    Real,
    /// Boolean value.
    Boolean,
    /// Timestamp string. Local writes, catalog literal defaults, and read filters require
    /// strict RFC 3339. Pulled rows accept server-stored timestamp text verbatim.
    Timestamp,
    /// Arbitrary JSON value.
    Json,
    /// Structured JSON object value.
    JsonObject,
}

/// Writeability policy for a catalog column.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ColumnWritePolicy {
    /// Server-managed column; clients may only read it.
    ReadOnly,
    /// Clients may set it on insert when desired, never on update.
    InsertOptional,
    /// Clients must supply it on insert, never on update.
    InsertRequired,
    /// Clients may set it on insert when desired and modify it on update.
    InsertOptionalUpdatable,
    /// Clients must supply it on insert and may modify it on update.
    InsertRequiredUpdatable,
}

impl ColumnWritePolicy {
    /// Returns whether clients may supply this column on insert.
    #[must_use]
    pub const fn is_writable_on_insert(self) -> bool {
        !matches!(self, Self::ReadOnly)
    }

    /// Returns whether clients may modify this column on update.
    #[must_use]
    pub const fn is_writable_on_update(self) -> bool {
        matches!(
            self,
            Self::InsertOptionalUpdatable | Self::InsertRequiredUpdatable
        )
    }

    /// Returns whether clients must supply this column on insert.
    #[must_use]
    pub const fn is_required_on_insert(self) -> bool {
        matches!(self, Self::InsertRequired | Self::InsertRequiredUpdatable)
    }
}

/// Local default value rule applied on insert when a column is omitted.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "snake_case")]
pub enum ColumnDefault {
    /// Fixed JSON literal normalized against the column type when opening the catalog.
    Literal(Value),
    /// Strictly monotonic RFC 3339 UTC timestamp captured when the operation is submitted.
    SubmittedAt,
    /// Current authenticated person, bound when the local insert executes.
    PersonId,
    /// Preassigned operation key for a generated UUID primary key.
    GeneratedUuid,
}

/// Column definition inside a catalog table.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnSpec {
    /// Column name matching the wire representation.
    pub name: String,
    /// Expected data type.
    pub column_type: ColumnType,
    /// Whether `null` is permitted for this column.
    pub nullable: bool,
    /// Allowed text values retained from the generated enum declaration.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub enum_values: Option<Vec<String>>,
    /// Writeability rules for insert and update operations.
    pub write_policy: ColumnWritePolicy,
    /// Optional local default applied on insert when omitted.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_value: Option<ColumnDefault>,
}

/// The account or workspace boundary declared for a local table.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged, deny_unknown_fields)]
pub enum TableScope {
    /// Workspace reached through required foreign-key columns.
    Through {
        through: Vec<String>,
        column: String,
    },
    /// Workspace stored directly on each row.
    Workspace { column: String },
    /// Data belonging to the authenticated account.
    Account { account: bool },
}

/// Table definition supplied by the host catalog.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TableSpec {
    /// Table name matching the wire envelope.
    pub name: String,
    /// Name of the UUID primary key column.
    pub primary_key: String,
    /// Optional workspace scope column name.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workspace_column: Option<String>,
    /// Whether local writes are permitted on this table.
    pub writable: bool,
    /// Whether the server grants deletion; enforced when delete operations exist.
    pub deletable: bool,
    /// Declared account, direct-workspace or inherited-workspace scope.
    pub scope: TableScope,
    /// Ordered column definitions.
    pub columns: Vec<ColumnSpec>,
}

impl TableSpec {
    /// Finds a column specification by name.
    #[must_use]
    pub fn column(&self, name: &str) -> Option<&ColumnSpec> {
        self.columns.iter().find(|col| col.name == name)
    }
}

/// Host-supplied schema and identity scope for a local workspace database.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    /// Wire contract version.
    pub contract: u32,
    /// Workspace scope owned by this database.
    pub workspace_id: Uuid,
    /// Authenticated person scope owned by this database.
    pub person_id: Uuid,
    /// Synced table definitions.
    pub tables: Vec<TableSpec>,
}

impl Catalog {
    /// Decodes generated schema bytes and binds the runtime identity separately.
    ///
    /// # Errors
    /// Returns `InvalidCatalog` for malformed schema facts or unsupported defaults.
    pub fn parse(bytes: &[u8], workspace_id: Uuid, person_id: Uuid) -> Result<Self, SyncError> {
        let generated: GeneratedCatalog =
            serde_json::from_slice(bytes).map_err(|error| SyncError::InvalidCatalog {
                detail: error.to_string(),
            })?;
        let mut tables = generated.tables;
        tables.extend(generated.views);
        for table in &mut tables {
            table.workspace_column = match &table.scope {
                TableScope::Workspace { column } => Some(column.clone()),
                TableScope::Through { .. } | TableScope::Account { .. } => None,
            };
        }
        let mut catalog = Self::new(workspace_id, person_id, tables);
        catalog.contract = generated.contract;
        validate_and_normalize_catalog(&mut catalog)?;
        Ok(catalog)
    }

    /// Creates a contract v1 catalog for a workspace and person.
    #[must_use]
    pub const fn new(workspace_id: Uuid, person_id: Uuid, tables: Vec<TableSpec>) -> Self {
        Self {
            contract: 1,
            workspace_id,
            person_id,
            tables,
        }
    }

    /// Looks up a table specification by name.
    #[must_use]
    pub fn table(&self, name: &str) -> Option<&TableSpec> {
        self.tables.iter().find(|table| table.name == name)
    }
}

#[derive(Deserialize)]
struct GeneratedCatalog {
    contract: u32,
    tables: Vec<TableSpec>,
    #[serde(default)]
    views: Vec<TableSpec>,
}

pub(crate) fn validate_and_normalize_catalog(catalog: &mut Catalog) -> Result<(), SyncError> {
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

        if let Some(ws_col_name) = &table.workspace_column {
            let ws_col = table
                .column(ws_col_name)
                .ok_or_else(|| SyncError::InvalidCatalog {
                    detail: format!(
                        "table {} missing workspace column {ws_col_name}",
                        table.name
                    ),
                })?;
            if ws_col.column_type != ColumnType::Uuid || ws_col.nullable {
                return Err(SyncError::InvalidCatalog {
                    detail: format!(
                        "workspace column {}.{ws_col_name} must be a non-null UUID",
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
    }

    Ok(())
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
        if let Some(values) = &col.enum_values {
            if col.column_type != ColumnType::Text
                || values.is_empty()
                || values.iter().collect::<BTreeSet<_>>().len() != values.len()
            {
                return Err(SyncError::InvalidCatalog {
                    detail: format!("invalid enum for {}.{}", table.name, col.name),
                });
            }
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
            let normalized = validate_and_normalize_value(
                table_name,
                col,
                default_val,
                TimestampValidation::StrictRfc3339,
            )?;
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

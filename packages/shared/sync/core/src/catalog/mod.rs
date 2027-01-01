//! Generated schema contracts and validation, with identities bound at runtime.

use std::collections::BTreeSet;

use crate::store::SyncError;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

mod validation;

pub(crate) use validation::{validate_and_normalize_catalog, validate_store_scope};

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
    /// Clients may modify it on update, never set it on insert.
    UpdateOnly,
}

impl ColumnWritePolicy {
    /// Returns whether clients may supply this column on insert.
    #[must_use]
    pub const fn is_writable_on_insert(self) -> bool {
        match self {
            Self::ReadOnly | Self::UpdateOnly => false,
            Self::InsertOptional
            | Self::InsertRequired
            | Self::InsertOptionalUpdatable
            | Self::InsertRequiredUpdatable => true,
        }
    }

    /// Returns whether clients may modify this column on update.
    #[must_use]
    pub const fn is_writable_on_update(self) -> bool {
        match self {
            Self::ReadOnly | Self::InsertOptional | Self::InsertRequired => false,
            Self::InsertOptionalUpdatable | Self::InsertRequiredUpdatable | Self::UpdateOnly => {
                true
            }
        }
    }

    /// Returns whether clients must supply this column on insert.
    #[must_use]
    pub const fn is_required_on_insert(self) -> bool {
        match self {
            Self::ReadOnly
            | Self::InsertOptional
            | Self::InsertOptionalUpdatable
            | Self::UpdateOnly => false,
            Self::InsertRequired | Self::InsertRequiredUpdatable => true,
        }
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

/// What happens to a row when the row that it refers to is deleted.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum OnDelete {
    /// The row is deleted too.
    #[serde(rename = "cascade")]
    Cascade,
    /// The referring columns become null.
    #[serde(rename = "set null")]
    SetNull,
    /// The referring columns get their default.
    #[serde(rename = "set default")]
    SetDefault,
    /// The delete fails.
    #[serde(rename = "restrict")]
    Restrict,
    /// The delete fails unless the same transaction removes the reference.
    #[default]
    #[serde(rename = "no action")]
    NoAction,
}

/// Columns of one table that hold the key of a row in another.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ForeignKeySpec {
    /// Referring columns, in the order of `references`.
    pub columns: Vec<String>,
    /// Database schema of the other table.
    pub schema: String,
    /// Name of the other table.
    pub table: String,
    /// Columns of the other table that they refer to.
    pub references: Vec<String>,
    /// What happens to a referring row when the other one is deleted.
    #[serde(default)]
    pub on_delete: OnDelete,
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
    /// Whether local deletes are permitted on this table.
    pub deletable: bool,
    /// Column that the server sets to the time of every update, if there is one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub change_time_column: Option<String>,
    /// Declared account, direct-workspace or inherited-workspace scope.
    pub scope: TableScope,
    /// Ordered column definitions.
    pub columns: Vec<ColumnSpec>,
    /// Foreign keys, also those to tables outside this catalog.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub foreign_keys: Vec<ForeignKeySpec>,
}

impl TableSpec {
    /// Finds a column specification by name.
    #[must_use]
    pub fn column(&self, name: &str) -> Option<&ColumnSpec> {
        self.columns.iter().find(|col| col.name == name)
    }

    /// Returns whether the table holds account data instead of workspace data.
    #[must_use]
    pub const fn is_account(&self) -> bool {
        matches!(self.scope, TableScope::Account { .. })
    }
}

/// Host-supplied schema and identity scope for a local workspace database.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    /// Wire contract version.
    pub contract: u32,
    /// Workspace scope owned by this database, or `None` for account data.
    #[serde(default)]
    pub workspace_id: Option<Uuid>,
    /// Authenticated person scope owned by this database.
    pub person_id: Uuid,
    /// Synced table definitions.
    pub tables: Vec<TableSpec>,
    /// Names in `tables` that are views on the server.
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    views: BTreeSet<String>,
}

impl Catalog {
    /// Decodes generated schema bytes and binds the runtime identity separately.
    ///
    /// # Errors
    /// Returns `InvalidCatalog` for malformed schema facts or unsupported default kinds,
    /// and `InvalidValue` for a literal default that fails column validation.
    pub fn parse(bytes: &[u8], workspace_id: Uuid, person_id: Uuid) -> Result<Self, SyncError> {
        let generated: GeneratedCatalog =
            serde_json::from_slice(bytes).map_err(|error| SyncError::InvalidCatalog {
                detail: error.to_string(),
            })?;
        let views = generated.views.iter().map(|view| view.name.clone());
        let views: BTreeSet<_> = views.collect();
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
        catalog.views = views;
        validate_and_normalize_catalog(&mut catalog)?;
        Ok(catalog)
    }

    /// Creates a contract v1 catalog for a workspace and person.
    #[must_use]
    pub const fn new(workspace_id: Uuid, person_id: Uuid, tables: Vec<TableSpec>) -> Self {
        Self {
            contract: 1,
            workspace_id: Some(workspace_id),
            person_id,
            tables,
            views: BTreeSet::new(),
        }
    }

    /// Returns the part of a generated catalog that belongs in the person's
    /// account store, which no workspace owns.
    #[must_use]
    pub fn for_account(&self) -> Self {
        self.with_tables(None, TableSpec::is_account)
    }

    /// Returns the part of a generated catalog that belongs in the store of
    /// its workspace.
    #[must_use]
    pub fn for_workspace(&self) -> Self {
        self.with_tables(self.workspace_id, |table| !table.is_account())
    }

    fn with_tables(&self, workspace_id: Option<Uuid>, keep: fn(&TableSpec) -> bool) -> Self {
        let tables = self.tables.iter().filter(|table| keep(table));
        Self {
            contract: self.contract,
            workspace_id,
            person_id: self.person_id,
            tables: tables.cloned().collect(),
            views: self.views.clone(),
        }
    }

    /// Returns whether a relation is a view on the server.
    pub(crate) fn is_view(&self, name: &str) -> bool {
        self.views.contains(name)
    }

    /// Returns each column of `table` that holds the primary key of a row in
    /// this catalog, with the table of that row.
    ///
    /// The other columns of a key, and keys to anything else, name no row that
    /// an operation can create.
    pub(crate) fn row_references<'a>(
        &'a self,
        table: &'a TableSpec,
    ) -> impl Iterator<Item = (&'a str, &'a TableSpec)> {
        table
            .foreign_keys
            .iter()
            .filter_map(|key| self.row_reference(key))
    }

    /// Returns each column by which rows of another table are deleted with a row of
    /// `parent`, with that table. Two keys can share a column.
    pub(crate) fn child_links<'a>(
        &'a self,
        parent: &'a TableSpec,
    ) -> impl Iterator<Item = (&'a TableSpec, &'a str)> {
        self.tables.iter().flat_map(|child| {
            let keys = child.foreign_keys.iter();
            let cascading = keys.filter(|key| key.on_delete == OnDelete::Cascade);
            let links = cascading
                .filter_map(|key| self.row_reference(key))
                .filter(|(_, target)| target.name == parent.name);
            let columns: BTreeSet<_> = links.map(|(column, _)| column).collect();
            columns.into_iter().map(move |column| (child, column))
        })
    }

    /// Returns the column of a key that holds the primary key of a row in this
    /// catalog, with the table of that row.
    fn row_reference<'a>(&'a self, key: &'a ForeignKeySpec) -> Option<(&'a str, &'a TableSpec)> {
        let target = self.table(&key.table).filter(|_| key.schema == "public")?;
        let position = key
            .references
            .iter()
            .position(|column| *column == target.primary_key)?;
        Some((key.columns.get(position)?.as_str(), target))
    }

    /// Looks up a table specification by name.
    #[must_use]
    pub fn table(&self, name: &str) -> Option<&TableSpec> {
        self.tables.iter().find(|table| table.name == name)
    }

    /// Finds a table that a change names.
    pub(crate) fn require_table(&self, name: &str) -> Result<&TableSpec, SyncError> {
        self.table(name).ok_or_else(|| SyncError::UnknownTable {
            table: name.to_owned(),
        })
    }
}

#[derive(Deserialize)]
struct GeneratedCatalog {
    contract: u32,
    tables: Vec<TableSpec>,
    #[serde(default)]
    views: Vec<TableSpec>,
}

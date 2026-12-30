//! Catalog-driven local `SQLite` store and atomic operation persistence.

use std::cmp::Ordering;
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{Connection, OptionalExtension, Transaction, TransactionBehavior, params_from_iter};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Number, Value};
use thiserror::Error;
use uuid::Uuid;

use crate::ports::{DeliveryError, Host, HostStatus};

/// JSON object representing a single typed table row.
pub type Row = Map<String, Value>;

const MAX_RETAINED_CHANGE_EVENTS: usize = 256;

const RESERVED_TABLES: &[&str] = &[
    "operations",
    "operation_keys",
    "base_rows",
    "state",
    "answers",
    "files",
];

const RFC3339_UTC_COLLATION: &str = "RFC3339_UTC";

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
    /// Writeability rules for insert and update operations.
    pub write_policy: ColumnWritePolicy,
    /// Optional local default applied on insert when omitted.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_value: Option<ColumnDefault>,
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

/// Row mutation kind inside a sync operation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ChangeKind {
    /// Creates a new row with a client-assigned UUID key.
    Insert,
    /// Patches writable columns on an existing row.
    Update,
}

impl ChangeKind {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Insert => "insert",
            Self::Update => "update",
        }
    }
}

/// Single row change within an [`Operation`].
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Change {
    /// Catalog table name.
    pub table: String,
    /// Pre-assigned UUID primary key string.
    #[serde(default)]
    pub key: String,
    /// Mutation kind.
    pub kind: ChangeKind,
    /// Column values supplied by the caller.
    pub data: Row,
}

impl Change {
    /// Builds an insert change with a pre-assigned UUID key.
    #[must_use]
    pub fn insert(table: impl Into<String>, key: Uuid, data: Row) -> Self {
        Self {
            table: table.into(),
            key: key.to_string(),
            kind: ChangeKind::Insert,
            data,
        }
    }

    /// Builds an update change for an existing row UUID key.
    #[must_use]
    pub fn update(table: impl Into<String>, key: Uuid, data: Row) -> Self {
        Self {
            table: table.into(),
            key: key.to_string(),
            kind: ChangeKind::Update,
            data,
        }
    }
}

/// Atomic local mutation unit submitted by a host or client binding.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Operation {
    /// Pre-assigned UUID identifying this intention across retries.
    #[serde(default)]
    pub operation_id: String,
    /// Target workspace UUID string.
    #[serde(default)]
    pub workspace_id: String,
    /// Ordered row changes applied together.
    pub changes: Vec<Change>,
}

impl Operation {
    /// Builds an operation with pre-assigned UUIDs.
    #[must_use]
    pub fn new(operation_id: Uuid, workspace_id: Uuid, changes: Vec<Change>) -> Self {
        Self {
            operation_id: operation_id.to_string(),
            workspace_id: workspace_id.to_string(),
            changes,
        }
    }
}

/// Lifecycle state of a persisted operation in the local queue.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OperationState {
    /// Saved locally and waiting for its turn to send.
    Waiting,
    /// Dispatched or uncertain delivery; exact bytes must retry before any pull.
    Sending,
    /// Confirmed accepted by the server; retired on the following successful pull.
    Accepted,
    /// Refused by the server; visible rows reverted and record retained.
    Refused,
    /// Blocked behind an earlier refused operation on a shared record.
    Blocked,
}

impl OperationState {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Waiting => "waiting",
            Self::Sending => "sending",
            Self::Accepted => "accepted",
            Self::Refused => "refused",
            Self::Blocked => "blocked",
        }
    }

    fn parse(raw: &str) -> Result<Self, SyncError> {
        match raw {
            "waiting" => Ok(Self::Waiting),
            "sending" => Ok(Self::Sending),
            "accepted" => Ok(Self::Accepted),
            "refused" => Ok(Self::Refused),
            "blocked" => Ok(Self::Blocked),
            other => Err(SyncError::CorruptState {
                detail: format!("unknown operation state: {other}"),
            }),
        }
    }
}

/// Persisted operation record exposed for inspection and sending.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OperationRecord {
    /// Monotonic local queue sequence number.
    pub seq: i64,
    /// Operation UUID.
    pub operation_id: Uuid,
    /// Workspace UUID.
    pub workspace_id: Uuid,
    /// Current queue state.
    pub state: OperationState,
    /// Immutable wire request JSON bytes stored at submit time.
    pub request_bytes: Vec<u8>,
    /// Number of send attempts started.
    pub attempts: i64,
    /// Last transient transport or protocol error detail, if any.
    pub last_error: Option<String>,
    /// Server refusal reason, if refused or blocked.
    pub refusal_reason: Option<String>,
}

/// Receipt returned only after the local `SQLite` commit succeeds.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Receipt {
    /// Operation UUID.
    pub operation_id: Uuid,
    /// Assigned local queue sequence number.
    pub seq: i64,
    /// Queue state after commit.
    pub state: OperationState,
    /// Monotonic local change sequence produced by this commit.
    pub change_seq: u64,
    /// Resulting visible rows produced by the operation's changes.
    pub rows: Vec<Row>,
}

/// Change notification event emitted after local commits, refusals, or pulls.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangeEvent {
    /// Monotonic sequence number of this change.
    pub seq: u64,
    /// Sorted list of catalog tables whose visible rows changed.
    pub tables: Vec<String>,
}

/// Comparison operator for a typed read filter.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", content = "value", rename_all = "snake_case")]
pub enum FilterOp {
    /// Column equals value.
    Eq(Value),
    /// Column does not equal value.
    Neq(Value),
    /// Column is strictly less than value.
    Lt(Value),
    /// Column is less than or equal to value.
    Lte(Value),
    /// Column is strictly greater than value.
    Gt(Value),
    /// Column is greater than or equal to value.
    Gte(Value),
    /// Column matches one of the listed values.
    In(Vec<Value>),
    /// Column is SQL NULL.
    IsNull,
    /// Column is not SQL NULL.
    IsNotNull,
}

/// Column filter predicate inside a [`Read`] query.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Filter {
    /// Catalog column name.
    pub column: String,
    /// Comparison predicate.
    pub op: FilterOp,
}

/// Sort direction for a [`Read`] query.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SortDirection {
    /// Ascending order.
    Asc,
    /// Descending order.
    Desc,
}

/// Ordering clause inside a [`Read`] query.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderBy {
    /// Catalog column name.
    pub column: String,
    /// Sort direction.
    pub direction: SortDirection,
}

/// Catalog-validated read query over local visible rows.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Read {
    /// Target catalog table name.
    pub table: String,
    /// Conjunctive filter predicates.
    #[serde(default)]
    pub filters: Vec<Filter>,
    /// Ordering clauses.
    #[serde(default)]
    pub order_by: Vec<OrderBy>,
    /// Maximum number of rows to return.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub limit: Option<u64>,
    /// Number of rows to skip before returning results.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub offset: Option<u64>,
}

impl Read {
    /// Starts a query selecting from `table`.
    #[must_use]
    pub fn table(table: impl Into<String>) -> Self {
        Self {
            table: table.into(),
            filters: Vec::new(),
            order_by: Vec::new(),
            limit: None,
            offset: None,
        }
    }

    /// Appends an equality filter predicate.
    #[must_use]
    pub fn filter_eq(mut self, column: impl Into<String>, value: Value) -> Self {
        self.filters.push(Filter {
            column: column.into(),
            op: FilterOp::Eq(value),
        });
        self
    }

    /// Appends a typed filter predicate.
    #[must_use]
    pub fn filter(mut self, filter: Filter) -> Self {
        self.filters.push(filter);
        self
    }

    /// Appends an ordering clause.
    #[must_use]
    pub fn order_by(mut self, column: impl Into<String>, direction: SortDirection) -> Self {
        self.order_by.push(OrderBy {
            column: column.into(),
            direction,
        });
        self
    }

    /// Sets the maximum row count.
    #[must_use]
    pub const fn limit(mut self, limit: u64) -> Self {
        self.limit = Some(limit);
        self
    }

    /// Sets the row offset.
    #[must_use]
    pub const fn offset(mut self, offset: u64) -> Self {
        self.offset = Some(offset);
        self
    }
}

/// Typed error domain returned by the sync core.
#[derive(Debug, Error)]
pub enum SyncError {
    /// Catalog definition is invalid.
    #[error("invalid catalog: {detail}")]
    InvalidCatalog {
        /// Validation failure description.
        detail: String,
    },
    /// Database state metadata does not match the catalog identity or contract.
    #[error("database identity mismatch: {detail}")]
    IdentityMismatch {
        /// Mismatch description.
        detail: String,
    },
    /// Persisted local database state is corrupted or inconsistent.
    #[error("corrupt local state: {detail}")]
    CorruptState {
        /// Corruption detail.
        detail: String,
    },
    /// Required UUID was missing or malformed.
    #[error("invalid UUID in {field}: {detail}")]
    InvalidUuid {
        /// Field carrying the invalid UUID.
        field: String,
        /// Validation failure description.
        detail: String,
    },
    /// Operation workspace ID did not match the open database workspace.
    #[error("workspace mismatch: expected {expected}, got {actual}")]
    WorkspaceMismatch {
        /// Database workspace UUID.
        expected: Uuid,
        /// Provided workspace UUID.
        actual: Uuid,
    },
    /// Operation contained no changes.
    #[error("operation must include at least one change")]
    EmptyChanges,
    /// Update change contained no columns to update.
    #[error("update change must specify at least one writable column")]
    EmptyUpdate,
    /// Referenced table is not declared in the catalog.
    #[error("unknown table: {table}")]
    UnknownTable {
        /// Unknown table name.
        table: String,
    },
    /// Target table is read-only in the catalog.
    #[error("table is not writable: {table}")]
    TableNotWritable {
        /// Read-only table name.
        table: String,
    },
    /// Referenced column is not declared on the table.
    #[error("unknown column {table}.{column}")]
    UnknownColumn {
        /// Table name.
        table: String,
        /// Unknown column name.
        column: String,
    },
    /// Column is not writable for the requested mutation kind.
    #[error("column {table}.{column} is not writable for {kind}")]
    ColumnNotWritable {
        /// Table name.
        table: String,
        /// Column name.
        column: String,
        /// Mutation kind label.
        kind: &'static str,
    },
    /// Required insert column was omitted.
    #[error("missing required column {table}.{column}")]
    MissingRequiredColumn {
        /// Table name.
        table: String,
        /// Missing column name.
        column: String,
    },
    /// Column value violated its catalog type or nullability constraint.
    #[error("invalid value for {table}.{column}: {detail}")]
    InvalidValue {
        /// Table name.
        table: String,
        /// Column name.
        column: String,
        /// Validation failure description.
        detail: String,
    },
    /// Primary key inside change data disagreed with the change key.
    #[error("change key mismatch for {table}: key {expected} != data {actual}")]
    KeyMismatch {
        /// Table name.
        table: String,
        /// Change key UUID.
        expected: Uuid,
        /// Data primary key value.
        actual: String,
    },
    /// Insert attempted to overwrite an existing primary key.
    #[error("row already exists: {table}({key})")]
    RowAlreadyExists {
        /// Table name.
        table: String,
        /// Existing key.
        key: Uuid,
    },
    /// Update targeted a missing row.
    #[error("row not found: {table}({key})")]
    RowNotFound {
        /// Table name.
        table: String,
        /// Missing key.
        key: Uuid,
    },
    /// Operation ID was previously used with different request bytes.
    #[error("operation ID {operation_id} reused with different request payload")]
    OperationIdReused {
        /// Conflicting operation ID.
        operation_id: Uuid,
    },
    /// Pull cannot install while an operation has an unknown delivery outcome.
    #[error("cannot pull while operation {operation_id} has unknown delivery state")]
    UnknownOperationInFlight {
        /// In-flight operation UUID.
        operation_id: Uuid,
    },
    /// Pull response was incomplete (`complete != true`) or omitted catalog tables.
    #[error("incomplete pull response: {detail}")]
    IncompletePull {
        /// Reason the pull could not be installed.
        detail: String,
    },
    /// Transport delivery failed.
    #[error("transport delivery failed: {0}")]
    Delivery(#[from] DeliveryError),
    /// Remote server returned a malformed or mismatched wire response.
    #[error("invalid server response: {detail}")]
    InvalidResponse {
        /// Response validation error detail.
        detail: String,
    },
    /// Underlying `SQLite` storage error.
    #[error("sqlite storage error ({})", sqlite_error_label(.0))]
    Storage(#[from] rusqlite::Error),
    /// JSON serialization or deserialization error.
    #[error(
        "json encoding error ({:?} at line {}, column {})",
        .0.classify(),
        .0.line(),
        .0.column()
    )]
    Json(#[from] serde_json::Error),
}

fn sqlite_error_label(err: &rusqlite::Error) -> String {
    match err {
        rusqlite::Error::SqliteFailure(ffi_err, _) => {
            format!("{:?}:{}", ffi_err.code, ffi_err.extended_code)
        }
        rusqlite::Error::QueryReturnedNoRows => "query_returned_no_rows".to_owned(),
        rusqlite::Error::QueryReturnedMoreThanOneRow => {
            "query_returned_more_than_one_row".to_owned()
        }
        rusqlite::Error::InvalidColumnType(..) => "invalid_column_type".to_owned(),
        rusqlite::Error::FromSqlConversionFailure(..) => "from_sql_conversion_failure".to_owned(),
        rusqlite::Error::ToSqlConversionFailure(..) => "to_sql_conversion_failure".to_owned(),
        rusqlite::Error::InvalidParameterCount(..) => "invalid_parameter_count".to_owned(),
        rusqlite::Error::InvalidParameterName(..) => "invalid_parameter_name".to_owned(),
        rusqlite::Error::InvalidPath(..) => "invalid_path".to_owned(),
        rusqlite::Error::NulError(..) => "nul_error".to_owned(),
        rusqlite::Error::Utf8Error(..) => "utf8_error".to_owned(),
        _ => "sqlite_error".to_owned(),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WireApplyRequest {
    pub(crate) contract: u32,
    pub(crate) workspace_id: String,
    pub(crate) operation_id: String,
    pub(crate) changes: Vec<WireChange>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WireChange {
    pub(crate) table: String,
    pub(crate) key: String,
    pub(crate) kind: ChangeKind,
    pub(crate) data: Row,
}

pub(crate) struct ClaimedSend {
    pub(crate) record: OperationRecord,
    pub(crate) was_already_sending: bool,
}

struct ValidatedChange {
    table: String,
    key: Uuid,
    kind: ChangeKind,
    data: Row,
}

struct ValidatedOperation {
    operation_id: Uuid,
    workspace_id: Uuid,
    changes: Vec<ValidatedChange>,
    request_bytes: Vec<u8>,
}

/// Local `SQLite`-backed sync engine owning visible rows and the ordered operation queue.
pub struct Core {
    conn: Connection,
    catalog: Catalog,
    change_seq: u64,
    events: VecDeque<ChangeEvent>,
}

impl Core {
    /// Opens or initializes the workspace `SQLite` database with the supplied catalog.
    ///
    /// Enables WAL journaling, `FULL` synchronous commits with `fullfsync`, and foreign key
    /// enforcement.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if the catalog is invalid, persisted identity metadata
    /// mismatches, or `SQLite` initialization fails.
    pub fn open(path: &Path, mut catalog: Catalog) -> Result<Self, SyncError> {
        validate_and_normalize_catalog(&mut catalog)?;

        let mut conn = Connection::open(path)?;
        configure_connection(&conn)?;

        let change_seq = {
            let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
            initialize_schema(&tx, &catalog)?;
            let seq = initialize_or_verify_state(&tx, &catalog)?;
            tx.commit()?;
            seq
        };

        Ok(Self {
            conn,
            catalog,
            change_seq,
            events: VecDeque::new(),
        })
    }

    /// Returns the catalog bound to this core instance.
    #[must_use]
    pub const fn catalog(&self) -> &Catalog {
        &self.catalog
    }

    /// Commits an operation atomically with its visible row updates, base row snapshots,
    /// operation keys, and immutable wire bytes in a single `SQLite` transaction.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if validation fails or the `SQLite` commit rolls back.
    pub fn submit(&mut self, op: Operation) -> Result<Receipt, SyncError> {
        let validated = validate_operation(&self.catalog, op)?;

        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;

        if let Some(existing) = load_operation_by_id(&tx, validated.operation_id)? {
            if existing.request_bytes != validated.request_bytes {
                return Err(SyncError::OperationIdReused {
                    operation_id: validated.operation_id,
                });
            }
            let rows = load_rows_for_changes(&tx, &self.catalog, &validated.changes)?;
            let change_seq = read_state_change_seq(&tx)?;
            tx.commit()?;
            return Ok(Receipt {
                operation_id: existing.operation_id,
                seq: existing.seq,
                state: existing.state,
                change_seq,
                rows,
            });
        }

        let submitted_at = next_submitted_at(&tx)?;

        tx.execute(
            "INSERT INTO operations (operation_id, workspace_id, state, request_bytes, submitted_at, attempts)
             VALUES (?1, ?2, ?3, ?4, ?5, 0)",
            (
                validated.operation_id.to_string(),
                validated.workspace_id.to_string(),
                OperationState::Waiting.as_str(),
                validated.request_bytes.as_slice(),
                submitted_at.as_str(),
            ),
        )?;
        let seq = tx.last_insert_rowid();

        let mut affected_tables = BTreeSet::new();
        for (idx, change) in validated.changes.iter().enumerate() {
            let change_index = i64::try_from(idx).map_err(|_| SyncError::CorruptState {
                detail: "change index overflow".to_owned(),
            })?;
            tx.execute(
                "INSERT INTO operation_keys (operation_seq, change_index, table_name, row_key, change_kind)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                (
                    seq,
                    change_index,
                    change.table.as_str(),
                    change.key.to_string(),
                    change.kind.as_str(),
                ),
            )?;

            let table_spec =
                self.catalog
                    .table(&change.table)
                    .ok_or_else(|| SyncError::UnknownTable {
                        table: change.table.clone(),
                    })?;

            snapshot_base_row_if_absent(&tx, table_spec, change.key)?;
            apply_change_strict(
                &tx,
                table_spec,
                self.catalog.workspace_id,
                change,
                &submitted_at,
            )?;
            affected_tables.insert(change.table.clone());
        }

        let rows = load_rows_for_changes(&tx, &self.catalog, &validated.changes)?;
        let change_seq = bump_state_change_seq(&tx)?;
        tx.commit()?;

        self.change_seq = change_seq;
        self.push_event(ChangeEvent {
            seq: change_seq,
            tables: affected_tables.into_iter().collect(),
        });

        Ok(Receipt {
            operation_id: validated.operation_id,
            seq,
            state: OperationState::Waiting,
            change_seq,
            rows,
        })
    }

    /// Reads visible rows matching a typed catalog query.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if the query references unknown tables/columns, passes
    /// ill-typed filter values, or storage fails.
    pub fn read(&self, query: Read) -> Result<Vec<Row>, SyncError> {
        let Read {
            table,
            filters,
            order_by,
            limit,
            offset,
        } = query;

        let table_spec = self
            .catalog
            .table(&table)
            .ok_or(SyncError::UnknownTable { table })?;

        let select_cols = quoted_column_list(table_spec);
        let mut sql = format!("SELECT {select_cols} FROM \"{}\"", table_spec.name);
        let mut params: Vec<SqlValue> = Vec::new();

        if !filters.is_empty() {
            let mut clauses = Vec::with_capacity(filters.len());
            for filter in filters {
                clauses.push(build_filter_clause(table_spec, &filter, &mut params)?);
            }
            sql.push_str(" WHERE ");
            sql.push_str(&clauses.join(" AND "));
        }

        if !order_by.is_empty() {
            let mut orders = Vec::with_capacity(order_by.len());
            for order in order_by {
                let col_spec =
                    table_spec
                        .column(&order.column)
                        .ok_or_else(|| SyncError::UnknownColumn {
                            table: table_spec.name.clone(),
                            column: order.column.clone(),
                        })?;
                let dir = match order.direction {
                    SortDirection::Asc => "ASC NULLS LAST",
                    SortDirection::Desc => "DESC NULLS FIRST",
                };
                if col_spec.column_type == ColumnType::Timestamp {
                    orders.push(format!(
                        "\"{}\" COLLATE {RFC3339_UTC_COLLATION} {dir}",
                        order.column
                    ));
                } else {
                    orders.push(format!("\"{}\" {dir}", order.column));
                }
            }
            sql.push_str(" ORDER BY ");
            sql.push_str(&orders.join(", "));
        }

        append_limit_offset(&table_spec.name, limit, offset, &mut sql, &mut params)?;

        let mut stmt = self.conn.prepare(&sql)?;
        let mut rows = Vec::new();
        let mut raw_rows = stmt.query(params_from_iter(params))?;
        while let Some(raw) = raw_rows.next()? {
            rows.push(decode_sql_row(table_spec, raw)?);
        }
        Ok(rows)
    }

    /// Lists all persisted operations in local queue order.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if reading persisted operations fails.
    pub fn operations(&self) -> Result<Vec<OperationRecord>, SyncError> {
        let mut stmt = self.conn.prepare(
            "SELECT seq, operation_id, workspace_id, state, request_bytes, attempts, last_error, refusal_reason
             FROM operations
             ORDER BY seq ASC",
        )?;
        let mut out = Vec::new();
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            out.push(decode_operation_record(row)?);
        }
        Ok(out)
    }

    /// Returns the immutable wire bytes of the next operation to send (`sending` or `waiting`).
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if reading persisted operations fails.
    pub fn next_pending_bytes(&self) -> Result<Option<Vec<u8>>, SyncError> {
        let bytes: Option<Vec<u8>> = self
            .conn
            .query_row(
                "SELECT request_bytes
                 FROM operations
                 WHERE state IN ('sending', 'waiting')
                 ORDER BY CASE state WHEN 'sending' THEN 0 ELSE 1 END, seq ASC
                 LIMIT 1",
                [],
                |row| row.get(0),
            )
            .optional()?;
        Ok(bytes)
    }

    /// Returns the current local change sequence number.
    #[must_use]
    pub const fn change_seq(&self) -> u64 {
        self.change_seq
    }

    fn push_event(&mut self, event: ChangeEvent) {
        if self.events.len() >= MAX_RETAINED_CHANGE_EVENTS {
            self.events.pop_front();
        }
        self.events.push_back(event);
    }

    /// Returns retained local change events strictly after `seq`.
    #[must_use]
    pub fn changes_since(&self, seq: u64) -> Vec<ChangeEvent> {
        self.events
            .iter()
            .filter(|event| event.seq > seq)
            .cloned()
            .collect()
    }

    /// Returns a summary of queue counts and pull status.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if reading persisted state fails.
    pub fn status(&self) -> Result<HostStatus, SyncError> {
        let ops = self.operations()?;
        let mut waiting_count = 0usize;
        let mut sending_count = 0usize;
        let mut accepted_count = 0usize;
        let mut refused_count = 0usize;
        let mut blocked_count = 0usize;

        for op in ops {
            match op.state {
                OperationState::Waiting => waiting_count += 1,
                OperationState::Sending => sending_count += 1,
                OperationState::Accepted => accepted_count += 1,
                OperationState::Refused => refused_count += 1,
                OperationState::Blocked => blocked_count += 1,
            }
        }

        let last_pull_complete: i64 = self.conn.query_row(
            "SELECT last_pull_complete FROM state WHERE id = 1",
            [],
            |r| r.get(0),
        )?;

        Ok(HostStatus {
            waiting_count,
            sending_count,
            accepted_count,
            refused_count,
            blocked_count,
            change_seq: self.change_seq,
            last_pull_complete: last_pull_complete != 0,
        })
    }

    pub(crate) fn claim_next_for_send(&mut self) -> Result<Option<ClaimedSend>, SyncError> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;

        let next = tx
            .query_row(
                "SELECT seq, operation_id, workspace_id, state, request_bytes, attempts, last_error, refusal_reason
                 FROM operations
                 WHERE state IN ('sending', 'waiting')
                 ORDER BY CASE state WHEN 'sending' THEN 0 ELSE 1 END, seq ASC
                 LIMIT 1",
                [],
                |row| Ok(decode_operation_record(row)),
            )
            .optional()?
            .transpose()?;

        let Some(mut record) = next else {
            tx.commit()?;
            return Ok(None);
        };

        let was_already_sending = record.state == OperationState::Sending;
        tx.execute(
            "UPDATE operations
             SET state = 'sending', attempts = attempts + 1, last_error = NULL
             WHERE seq = ?1",
            [record.seq],
        )?;
        tx.commit()?;

        record.state = OperationState::Sending;
        record.attempts += 1;
        record.last_error = None;

        Ok(Some(ClaimedSend {
            record,
            was_already_sending,
        }))
    }

    pub(crate) fn record_never_sent(
        &mut self,
        seq: i64,
        was_already_sending: bool,
        detail: &str,
    ) -> Result<(), SyncError> {
        let next_state = if was_already_sending {
            OperationState::Sending
        } else {
            OperationState::Waiting
        };
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.execute(
            "UPDATE operations SET state = ?1, last_error = ?2 WHERE seq = ?3",
            (next_state.as_str(), detail, seq),
        )?;
        tx.commit()?;
        Ok(())
    }

    pub(crate) fn record_unknown_delivery(
        &mut self,
        seq: i64,
        detail: &str,
    ) -> Result<(), SyncError> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.execute(
            "UPDATE operations SET state = 'sending', last_error = ?1 WHERE seq = ?2",
            (detail, seq),
        )?;
        tx.commit()?;
        Ok(())
    }

    pub(crate) fn mark_operation_accepted(&mut self, seq: i64) -> Result<(), SyncError> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.execute(
            "UPDATE operations
             SET state = 'accepted', last_error = NULL, refusal_reason = NULL
             WHERE seq = ?1",
            [seq],
        )?;
        tx.commit()?;
        Ok(())
    }

    pub(crate) fn settle_operation_refused(
        &mut self,
        seq: i64,
        operation_id: Uuid,
        reason: &str,
    ) -> Result<(), SyncError> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;

        tx.execute(
            "UPDATE operations
             SET state = 'refused', refusal_reason = ?1, last_error = NULL
             WHERE seq = ?2",
            (reason, seq),
        )?;

        let mut affected_keys = load_operation_key_pairs(&tx, seq)?;
        let later_waiting = load_later_waiting_seqs(&tx, seq)?;
        let block_reason = format!("blocked_by:{operation_id}");

        for later_seq in later_waiting {
            let later_keys = load_operation_key_pairs(&tx, later_seq)?;
            if later_keys.iter().any(|pair| affected_keys.contains(pair)) {
                tx.execute(
                    "UPDATE operations
                     SET state = 'blocked', refusal_reason = ?1, last_error = NULL
                     WHERE seq = ?2",
                    (block_reason.as_str(), later_seq),
                )?;
                affected_keys.extend(later_keys);
            }
        }

        let mut affected_tables = BTreeSet::new();
        for (table_name, row_key_str) in &affected_keys {
            let table_spec =
                self.catalog
                    .table(table_name)
                    .ok_or_else(|| SyncError::UnknownTable {
                        table: table_name.clone(),
                    })?;
            let row_key = parse_uuid("row_key", row_key_str)?;

            restore_visible_row_from_base(&tx, table_spec, row_key)?;

            let remaining_ops = load_active_ops_for_key(&tx, table_name, row_key_str)?;
            for (req_bytes, submitted_at) in &remaining_ops {
                let wire: WireApplyRequest = serde_json::from_slice(req_bytes)?;
                for wire_change in &wire.changes {
                    if wire_change.table == *table_name && wire_change.key == *row_key_str {
                        let change_key = parse_uuid("key", &wire_change.key)?;
                        apply_overlay_change(
                            &tx,
                            table_spec,
                            self.catalog.workspace_id,
                            change_key,
                            wire_change.kind,
                            &wire_change.data,
                            submitted_at,
                        )?;
                    }
                }
            }

            if remaining_ops.is_empty() {
                tx.execute(
                    "DELETE FROM base_rows WHERE table_name = ?1 AND row_key = ?2",
                    (table_name.as_str(), row_key_str.as_str()),
                )?;
            }

            affected_tables.insert(table_name.clone());
        }

        let change_seq = bump_state_change_seq(&tx)?;
        tx.commit()?;

        self.change_seq = change_seq;
        if !affected_tables.is_empty() {
            self.push_event(ChangeEvent {
                seq: change_seq,
                tables: affected_tables.into_iter().collect(),
            });
        }
        Ok(())
    }

    pub(crate) fn in_flight_operation_id(&self) -> Result<Option<Uuid>, SyncError> {
        let raw: Option<String> = self
            .conn
            .query_row(
                "SELECT operation_id FROM operations WHERE state = 'sending' ORDER BY seq ASC LIMIT 1",
                [],
                |row| row.get(0),
            )
            .optional()?;
        raw.map(|id| parse_uuid("operation_id", &id)).transpose()
    }

    pub(crate) fn accepted_operation_seqs(&self) -> Result<Vec<i64>, SyncError> {
        let mut stmt = self
            .conn
            .prepare("SELECT seq FROM operations WHERE state = 'accepted' ORDER BY seq ASC")?;
        let mut seqs = Vec::new();
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            seqs.push(row.get(0)?);
        }
        Ok(seqs)
    }

    pub(crate) fn install_pull_snapshot(
        &mut self,
        validated_tables: &BTreeMap<String, Vec<Row>>,
        retire_accepted_seqs: &[i64],
    ) -> Result<(), SyncError> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;

        if let Some(in_flight) = tx
            .query_row(
                "SELECT operation_id FROM operations WHERE state = 'sending' ORDER BY seq ASC LIMIT 1",
                [],
                |row| row.get::<_, String>(0),
            )
            .optional()?
        {
            return Err(SyncError::UnknownOperationInFlight {
                operation_id: parse_uuid("operation_id", &in_flight)?,
            });
        }

        let before_rows = self
            .catalog
            .tables
            .iter()
            .map(|table| load_all_rows_by_pk(&tx, table))
            .collect::<Result<Vec<_>, _>>()?;

        for seq in retire_accepted_seqs {
            tx.execute(
                "DELETE FROM operations WHERE seq = ?1 AND state = 'accepted'",
                [seq],
            )?;
        }

        replace_pull_snapshot_rows(&tx, &self.catalog, validated_tables)?;
        let changed_tables = diff_snapshot_tables(&tx, &self.catalog.tables, before_rows)?;

        tx.execute("UPDATE state SET last_pull_complete = 1 WHERE id = 1", [])?;
        let event = if changed_tables.is_empty() {
            None
        } else {
            Some(ChangeEvent {
                seq: bump_state_change_seq(&tx)?,
                tables: changed_tables,
            })
        };
        tx.commit()?;

        if let Some(event) = event {
            self.change_seq = event.seq;
            self.push_event(event);
        }
        Ok(())
    }
}

impl Host for Core {
    fn read(&self, query: Read) -> Result<Vec<Row>, SyncError> {
        Self::read(self, query)
    }

    fn submit(&mut self, op: Operation) -> Result<Receipt, SyncError> {
        Self::submit(self, op)
    }

    fn change_seq(&self) -> u64 {
        Self::change_seq(self)
    }

    fn changes_since(&self, seq: u64) -> Vec<ChangeEvent> {
        Self::changes_since(self, seq)
    }

    fn status(&self) -> Result<HostStatus, SyncError> {
        Self::status(self)
    }

    fn list_operations(&self) -> Result<Vec<OperationRecord>, SyncError> {
        Self::operations(self)
    }
}

fn configure_connection(conn: &Connection) -> Result<(), SyncError> {
    conn.pragma_update(None, "busy_timeout", 5_000_i64)?;
    let mode: String = conn.query_row("PRAGMA journal_mode = WAL", [], |row| row.get(0))?;
    if !mode.eq_ignore_ascii_case("wal") && !mode.eq_ignore_ascii_case("memory") {
        return Err(SyncError::CorruptState {
            detail: format!("failed to enable WAL mode, got {mode}"),
        });
    }
    conn.pragma_update(None, "synchronous", "FULL")?;
    conn.pragma_update(None, "fullfsync", "ON")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    conn.create_collation(RFC3339_UTC_COLLATION, compare_rfc3339_utc)?;
    Ok(())
}

fn initialize_schema(tx: &Transaction<'_>, catalog: &Catalog) -> Result<(), SyncError> {
    tx.execute_batch(
        "CREATE TABLE IF NOT EXISTS state (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            contract INTEGER NOT NULL,
            workspace_id TEXT NOT NULL,
            person_id TEXT NOT NULL,
            change_seq INTEGER NOT NULL DEFAULT 0,
            last_pull_complete INTEGER NOT NULL DEFAULT 0,
            last_submitted_at TEXT
        ) STRICT;

        CREATE TABLE IF NOT EXISTS operations (
            seq INTEGER PRIMARY KEY AUTOINCREMENT,
            operation_id TEXT NOT NULL UNIQUE,
            workspace_id TEXT NOT NULL,
            state TEXT NOT NULL CHECK (state IN ('waiting', 'sending', 'accepted', 'refused', 'blocked')),
            request_bytes BLOB NOT NULL,
            submitted_at TEXT NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0,
            last_error TEXT,
            refusal_reason TEXT
        ) STRICT;

        CREATE TABLE IF NOT EXISTS operation_keys (
            operation_seq INTEGER NOT NULL REFERENCES operations(seq) ON DELETE CASCADE,
            change_index INTEGER NOT NULL,
            table_name TEXT NOT NULL,
            row_key TEXT NOT NULL,
            change_kind TEXT NOT NULL CHECK (change_kind IN ('insert', 'update')),
            PRIMARY KEY (operation_seq, change_index)
        ) STRICT;

        CREATE INDEX IF NOT EXISTS idx_operation_keys__table_key
            ON operation_keys (table_name, row_key);

        CREATE TABLE IF NOT EXISTS base_rows (
            table_name TEXT NOT NULL,
            row_key TEXT NOT NULL,
            existed INTEGER NOT NULL CHECK (existed IN (0, 1)),
            row_json TEXT,
            PRIMARY KEY (table_name, row_key)
        ) STRICT;",
    )?;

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
            let idx_ddl = format!(
                "CREATE INDEX IF NOT EXISTS \"idx_{}__{ws_col}\" ON \"{}\" (\"{ws_col}\");",
                table.name, table.name
            );
            tx.execute_batch(&idx_ddl)?;
        }
    }

    Ok(())
}

fn initialize_or_verify_state(tx: &Transaction<'_>, catalog: &Catalog) -> Result<u64, SyncError> {
    let existing: Option<(i64, String, String, i64)> = tx
        .query_row(
            "SELECT contract, workspace_id, person_id, change_seq FROM state WHERE id = 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
        )
        .optional()?;

    let expected_contract = i64::from(catalog.contract);
    let expected_ws = catalog.workspace_id.to_string();
    let expected_person = catalog.person_id.to_string();

    if let Some((contract, ws, person, seq)) = existing {
        if contract != expected_contract || ws != expected_ws || person != expected_person {
            return Err(SyncError::IdentityMismatch {
                detail: format!(
                    "stored (contract={contract}, workspace={ws}, person={person}) != catalog (contract={expected_contract}, workspace={expected_ws}, person={expected_person})"
                ),
            });
        }
        return u64::try_from(seq).map_err(|_| SyncError::CorruptState {
            detail: format!("negative change_seq: {seq}"),
        });
    }

    tx.execute(
        "INSERT INTO state (id, contract, workspace_id, person_id, change_seq, last_pull_complete)
         VALUES (1, ?1, ?2, ?3, 0, 0)",
        (expected_contract, expected_ws, expected_person),
    )?;
    Ok(0)
}

fn validate_and_normalize_catalog(catalog: &mut Catalog) -> Result<(), SyncError> {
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
            validate_and_normalize_column_default(&table.name, col)?;
        }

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
        Some(ColumnDefault::SubmittedAt) | None => {}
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

pub(crate) fn parse_uuid(field: &str, raw: &str) -> Result<Uuid, SyncError> {
    if raw.is_empty() {
        return Err(SyncError::InvalidUuid {
            field: field.to_owned(),
            detail: "UUID must be pre-assigned before submit".to_owned(),
        });
    }
    Uuid::parse_str(raw).map_err(|_| SyncError::InvalidUuid {
        field: field.to_owned(),
        detail: "expected valid RFC 4122 UUID".to_owned(),
    })
}

fn validate_operation(catalog: &Catalog, op: Operation) -> Result<ValidatedOperation, SyncError> {
    let operation_id = parse_uuid("operation_id", &op.operation_id)?;
    let workspace_id = parse_uuid("workspace_id", &op.workspace_id)?;

    if workspace_id != catalog.workspace_id {
        return Err(SyncError::WorkspaceMismatch {
            expected: catalog.workspace_id,
            actual: workspace_id,
        });
    }
    if op.changes.is_empty() {
        return Err(SyncError::EmptyChanges);
    }

    let mut validated_changes = Vec::with_capacity(op.changes.len());
    let mut wire_changes = Vec::with_capacity(op.changes.len());

    for change in op.changes {
        let table_spec = catalog
            .table(&change.table)
            .ok_or(SyncError::UnknownTable {
                table: change.table,
            })?;
        if !table_spec.writable {
            return Err(SyncError::TableNotWritable {
                table: table_spec.name.clone(),
            });
        }

        let key = parse_uuid("key", &change.key)?;
        let normalized_data =
            validate_change_data(table_spec, workspace_id, key, change.kind, &change.data)?;

        wire_changes.push(WireChange {
            table: table_spec.name.clone(),
            key: key.to_string(),
            kind: change.kind,
            data: normalized_data.clone(),
        });
        validated_changes.push(ValidatedChange {
            table: table_spec.name.clone(),
            key,
            kind: change.kind,
            data: normalized_data,
        });
    }

    let wire_request = WireApplyRequest {
        contract: catalog.contract,
        workspace_id: workspace_id.to_string(),
        operation_id: operation_id.to_string(),
        changes: wire_changes,
    };
    let canonical_value = serde_json::to_value(&wire_request)?;
    let request_bytes = serde_json::to_vec(&canonical_value)?;

    Ok(ValidatedOperation {
        operation_id,
        workspace_id,
        changes: validated_changes,
        request_bytes,
    })
}

fn validate_change_data(
    table_spec: &TableSpec,
    workspace_id: Uuid,
    key: Uuid,
    kind: ChangeKind,
    data: &Row,
) -> Result<Row, SyncError> {
    if kind == ChangeKind::Update && data.is_empty() {
        return Err(SyncError::EmptyUpdate);
    }

    let mut normalized = Row::new();
    for (col_name, value) in data {
        let col_spec = table_spec
            .column(col_name)
            .ok_or_else(|| SyncError::UnknownColumn {
                table: table_spec.name.clone(),
                column: col_name.clone(),
            })?;

        if kind == ChangeKind::Update
            && (col_name == &table_spec.primary_key
                || table_spec.workspace_column.as_deref() == Some(col_name.as_str()))
        {
            return Err(SyncError::ColumnNotWritable {
                table: table_spec.name.clone(),
                column: col_name.clone(),
                kind: kind.as_str(),
            });
        }

        let writable = match kind {
            ChangeKind::Insert => col_spec.write_policy.is_writable_on_insert(),
            ChangeKind::Update => col_spec.write_policy.is_writable_on_update(),
        };
        if !writable {
            return Err(SyncError::ColumnNotWritable {
                table: table_spec.name.clone(),
                column: col_name.clone(),
                kind: kind.as_str(),
            });
        }

        let clean = validate_and_normalize_value(
            &table_spec.name,
            col_spec,
            value,
            TimestampValidation::StrictRfc3339,
        )?;

        if kind == ChangeKind::Insert {
            if col_name == &table_spec.primary_key {
                let data_key_str = clean.as_str().unwrap_or_default();
                let data_key = parse_uuid(col_name, data_key_str)?;
                if data_key != key {
                    return Err(SyncError::KeyMismatch {
                        table: table_spec.name.clone(),
                        expected: key,
                        actual: data_key_str.to_owned(),
                    });
                }
            }
            if table_spec.workspace_column.as_deref() == Some(col_name.as_str()) {
                let data_ws_str = clean.as_str().unwrap_or_default();
                let data_ws = parse_uuid(col_name, data_ws_str)?;
                if data_ws != workspace_id {
                    return Err(SyncError::WorkspaceMismatch {
                        expected: workspace_id,
                        actual: data_ws,
                    });
                }
            }
        }

        normalized.insert(col_name.clone(), clean);
    }

    if kind == ChangeKind::Insert {
        for col in &table_spec.columns {
            if !col.write_policy.is_required_on_insert() {
                continue;
            }
            if col.name == table_spec.primary_key
                || table_spec.workspace_column.as_deref() == Some(col.name.as_str())
            {
                continue;
            }
            if !normalized.contains_key(&col.name) {
                return Err(SyncError::MissingRequiredColumn {
                    table: table_spec.name.clone(),
                    column: col.name.clone(),
                });
            }
        }
    }

    Ok(normalized)
}

pub(crate) fn validate_pulled_row(
    table_spec: &TableSpec,
    expected_workspace_id: Uuid,
    raw: &Row,
) -> Result<Row, SyncError> {
    let mut normalized = Row::new();
    for (col_name, value) in raw {
        let col_spec = table_spec
            .column(col_name)
            .ok_or_else(|| SyncError::UnknownColumn {
                table: table_spec.name.clone(),
                column: col_name.clone(),
            })?;
        let clean = validate_and_normalize_value(
            &table_spec.name,
            col_spec,
            value,
            TimestampValidation::AllowServerStored,
        )?;
        normalized.insert(col_name.clone(), clean);
    }

    if !normalized.contains_key(&table_spec.primary_key) {
        return Err(SyncError::InvalidValue {
            table: table_spec.name.clone(),
            column: table_spec.primary_key.clone(),
            detail: "pulled row missing primary key".to_owned(),
        });
    }

    for col in &table_spec.columns {
        if !normalized.contains_key(&col.name) {
            if col.nullable {
                normalized.insert(col.name.clone(), Value::Null);
            } else {
                return Err(SyncError::InvalidValue {
                    table: table_spec.name.clone(),
                    column: col.name.clone(),
                    detail: "pulled row missing non-null column".to_owned(),
                });
            }
        }
    }

    if let Some(ws_col_name) = &table_spec.workspace_column {
        let ws_val = normalized
            .get(ws_col_name)
            .and_then(Value::as_str)
            .ok_or_else(|| SyncError::InvalidValue {
                table: table_spec.name.clone(),
                column: ws_col_name.clone(),
                detail: "pulled row missing workspace UUID".to_owned(),
            })?;
        let actual_ws = parse_uuid(ws_col_name, ws_val)?;
        if actual_ws != expected_workspace_id {
            return Err(SyncError::WorkspaceMismatch {
                expected: expected_workspace_id,
                actual: actual_ws,
            });
        }
    }

    Ok(normalized)
}

#[derive(Clone, Copy)]
enum TimestampValidation {
    StrictRfc3339,
    AllowServerStored,
}

fn validate_and_normalize_value(
    table_name: &str,
    col: &ColumnSpec,
    value: &Value,
    timestamp_validation: TimestampValidation,
) -> Result<Value, SyncError> {
    if value.is_null() {
        if col.nullable {
            return Ok(Value::Null);
        }
        return Err(SyncError::InvalidValue {
            table: table_name.to_owned(),
            column: col.name.clone(),
            detail: "null is not allowed for non-nullable column".to_owned(),
        });
    }

    match col.column_type {
        ColumnType::Uuid => {
            let s = value.as_str().ok_or_else(|| SyncError::InvalidValue {
                table: table_name.to_owned(),
                column: col.name.clone(),
                detail: "expected UUID string".to_owned(),
            })?;
            let parsed = Uuid::parse_str(s).map_err(|_| SyncError::InvalidValue {
                table: table_name.to_owned(),
                column: col.name.clone(),
                detail: "expected valid RFC 4122 UUID".to_owned(),
            })?;
            Ok(Value::String(parsed.to_string()))
        }
        ColumnType::Text => {
            let s = value.as_str().ok_or_else(|| SyncError::InvalidValue {
                table: table_name.to_owned(),
                column: col.name.clone(),
                detail: "expected string".to_owned(),
            })?;
            if s.contains('\0') {
                return Err(SyncError::InvalidValue {
                    table: table_name.to_owned(),
                    column: col.name.clone(),
                    detail: "null character (U+0000) is not allowed".to_owned(),
                });
            }
            Ok(Value::String(s.to_owned()))
        }
        ColumnType::Integer => {
            let n = value.as_i64().ok_or_else(|| SyncError::InvalidValue {
                table: table_name.to_owned(),
                column: col.name.clone(),
                detail: "expected signed 64-bit integer".to_owned(),
            })?;
            Ok(Value::Number(Number::from(n)))
        }
        ColumnType::Boolean => {
            let b = value.as_bool().ok_or_else(|| SyncError::InvalidValue {
                table: table_name.to_owned(),
                column: col.name.clone(),
                detail: "expected boolean".to_owned(),
            })?;
            Ok(Value::Bool(b))
        }
        ColumnType::Timestamp => {
            validate_timestamp_value(table_name, col, value, timestamp_validation)
        }
        ColumnType::Json => {
            if contains_nul_in_json(value) {
                return Err(SyncError::InvalidValue {
                    table: table_name.to_owned(),
                    column: col.name.clone(),
                    detail: "null character (U+0000) is not allowed".to_owned(),
                });
            }
            Ok(value.clone())
        }
        ColumnType::JsonObject => {
            if !value.is_object() {
                return Err(SyncError::InvalidValue {
                    table: table_name.to_owned(),
                    column: col.name.clone(),
                    detail: "expected JSON object".to_owned(),
                });
            }
            if contains_nul_in_json(value) {
                return Err(SyncError::InvalidValue {
                    table: table_name.to_owned(),
                    column: col.name.clone(),
                    detail: "null character (U+0000) is not allowed".to_owned(),
                });
            }
            Ok(value.clone())
        }
    }
}

fn validate_timestamp_value(
    table_name: &str,
    col: &ColumnSpec,
    value: &Value,
    timestamp_validation: TimestampValidation,
) -> Result<Value, SyncError> {
    let invalid_timestamp = |detail: &str| SyncError::InvalidValue {
        table: table_name.to_owned(),
        column: col.name.clone(),
        detail: detail.to_owned(),
    };
    let s = value
        .as_str()
        .ok_or_else(|| invalid_timestamp("expected timestamp string"))?;
    if s.contains('\0') {
        return Err(invalid_timestamp("null character (U+0000) is not allowed"));
    }
    match timestamp_validation {
        TimestampValidation::StrictRfc3339 if parse_rfc3339_utc_nanos(s).is_none() => {
            return Err(invalid_timestamp(
                "expected RFC 3339 timestamp with timezone offset",
            ));
        }
        TimestampValidation::AllowServerStored if s.is_empty() => {
            return Err(invalid_timestamp("expected nonempty timestamp string"));
        }
        _ => {}
    }
    Ok(Value::String(s.to_owned()))
}

fn contains_nul_in_json(value: &Value) -> bool {
    match value {
        Value::String(s) => s.contains('\0'),
        Value::Array(items) => items.iter().any(contains_nul_in_json),
        Value::Object(map) => map
            .iter()
            .any(|(k, v)| k.contains('\0') || contains_nul_in_json(v)),
        Value::Null | Value::Bool(_) | Value::Number(_) => false,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum TimestampSortKey<'a> {
    NegInfinity,
    Finite(i128, u32),
    PosInfinity,
    Unparsed(&'a str),
}

fn timestamp_sort_key(input: &str) -> TimestampSortKey<'_> {
    match input {
        "-infinity" => TimestampSortKey::NegInfinity,
        "infinity" => TimestampSortKey::PosInfinity,
        _ => match parse_postgres_timestamp_utc_nanos(input) {
            Some((seconds, nanos)) => TimestampSortKey::Finite(seconds, nanos),
            None => TimestampSortKey::Unparsed(input),
        },
    }
}

fn compare_rfc3339_utc(left: &str, right: &str) -> Ordering {
    timestamp_sort_key(left).cmp(&timestamp_sort_key(right))
}

fn parse_rfc3339_utc_nanos(input: &str) -> Option<(i64, u32)> {
    let bytes = input.as_bytes();
    let year = parse_ascii_u32(bytes.get(..4)?)?;
    let tail = bytes.get(4..)?.strip_prefix(b"-")?;
    parse_timestamp_utc_nanos(i64::from(year), tail, false)
}

fn parse_postgres_timestamp_utc_nanos(input: &str) -> Option<(i128, u32)> {
    let (date_time, is_bc) = input
        .strip_suffix(" BC")
        .map_or((input, false), |date_time| (date_time, true));
    let (year, tail) = date_time.split_once('-')?;
    if !(4..=6).contains(&year.len()) {
        return None;
    }
    let year = match (is_bc, parse_ascii_u32(year.as_bytes())?) {
        (true, year @ 1..=4_714) => 1 - i64::from(year),
        (false, year @ 0..=294_276) => i64::from(year),
        _ => return None,
    };
    let (seconds, nanos) = parse_timestamp_utc_nanos(year, tail.as_bytes(), true)?;
    Some((i128::from(seconds), nanos))
}

fn parse_timestamp_utc_nanos(
    year: i64,
    bytes: &[u8],
    allow_postgres_format: bool,
) -> Option<(i64, u32)> {
    let rest = bytes.get(14..)?;
    if bytes[2] != b'-'
        || (bytes[5] != b'T' && !(allow_postgres_format && bytes[5] == b' '))
        || bytes[8] != b':'
        || bytes[11] != b':'
    {
        return None;
    }

    let month = parse_ascii_u32(&bytes[0..2])?;
    let day = parse_ascii_u32(&bytes[3..5])?;
    let hour = parse_ascii_u32(&bytes[6..8])?;
    let minute = parse_ascii_u32(&bytes[9..11])?;
    let second = parse_ascii_u32(&bytes[12..14])?;
    if !(1..=12).contains(&month)
        || day < 1
        || day > days_in_month(year, month)
        || hour > 23
        || minute > 59
        || second > 59
    {
        return None;
    }

    let mut pos = 0;
    let mut subsec_nanos = 0u32;
    if rest.first() == Some(&b'.') {
        pos = 1;
        let mut scale = 100_000_000u32;
        while pos < rest.len() && rest[pos].is_ascii_digit() {
            if scale == 0 {
                return None;
            }
            subsec_nanos += u32::from(rest[pos] - b'0') * scale;
            scale /= 10;
            pos += 1;
        }
        if pos == 1 {
            return None;
        }
    }

    let offset_seconds = parse_timestamp_offset(&rest[pos..], allow_postgres_format)?;
    let days = days_from_civil(year, i64::from(month), i64::from(day));
    let local_seconds =
        days * 86_400 + i64::from(hour) * 3_600 + i64::from(minute) * 60 + i64::from(second);
    Some((local_seconds - offset_seconds, subsec_nanos))
}

fn parse_timestamp_offset(bytes: &[u8], allow_postgres_format: bool) -> Option<i64> {
    if bytes == b"Z" {
        return Some(0);
    }
    let (&sign @ (b'+' | b'-'), offset) = bytes.split_first()? else {
        return None;
    };
    let hours = parse_ascii_u32(offset.get(..2)?)?;
    let (minutes, seconds) = match offset {
        [_, _, b':', _, _] => (parse_ascii_u32(&offset[3..5])?, 0),
        [_, _, b':', _, _, b':', _, _] if allow_postgres_format => (
            parse_ascii_u32(&offset[3..5])?,
            parse_ascii_u32(&offset[6..8])?,
        ),
        [_, _] if allow_postgres_format => (0, 0),
        _ => return None,
    };
    if hours > 23 || minutes > 59 || seconds > 59 {
        return None;
    }
    let magnitude = i64::from(hours) * 3_600 + i64::from(minutes) * 60 + i64::from(seconds);
    Some(if sign == b'+' { magnitude } else { -magnitude })
}

const fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let adjusted_year = if month <= 2 { year - 1 } else { year };
    let era = if adjusted_year >= 0 {
        adjusted_year
    } else {
        adjusted_year - 399
    } / 400;
    let yoe = adjusted_year - era * 400;
    let shifted_month = if month > 2 { month - 3 } else { month + 9 };
    let doy = (153 * shifted_month + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };
    (
        year,
        u32::try_from(m).unwrap_or(1),
        u32::try_from(d).unwrap_or(1),
    )
}

fn format_rfc3339_utc_micros(epoch_micros: i128) -> Result<String, SyncError> {
    let total_secs =
        i64::try_from(epoch_micros.div_euclid(1_000_000)).map_err(|_| SyncError::CorruptState {
            detail: "timestamp seconds overflow".to_owned(),
        })?;
    let micros =
        u32::try_from(epoch_micros.rem_euclid(1_000_000)).map_err(|_| SyncError::CorruptState {
            detail: "timestamp microseconds overflow".to_owned(),
        })?;
    let days = total_secs.div_euclid(86_400);
    let secs_of_day = total_secs.rem_euclid(86_400);
    let (year, month, day) = civil_from_days(days);
    if !(0..=9_999).contains(&year) {
        return Err(SyncError::CorruptState {
            detail: "timestamp year out of RFC 3339 range".to_owned(),
        });
    }
    let hour = secs_of_day / 3_600;
    let minute = (secs_of_day % 3_600) / 60;
    let second = secs_of_day % 60;
    Ok(format!(
        "{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{micros:06}+00:00"
    ))
}

fn next_submitted_at(tx: &Transaction<'_>) -> Result<String, SyncError> {
    let dur = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let now_micros = i128::from(dur.as_secs()) * 1_000_000 + i128::from(dur.subsec_micros());

    let prev_raw: Option<String> = tx.query_row(
        "SELECT last_submitted_at FROM state WHERE id = 1",
        [],
        |row| row.get(0),
    )?;
    let prev_micros = prev_raw
        .as_deref()
        .map(|raw| {
            parse_rfc3339_utc_nanos(raw)
                .map(|(secs, nanos)| i128::from(secs) * 1_000_000 + i128::from(nanos / 1_000))
                .ok_or_else(|| SyncError::CorruptState {
                    detail: "invalid last_submitted_at timestamp".to_owned(),
                })
        })
        .transpose()?;

    let chosen_micros = prev_micros.map_or(now_micros, |prev| now_micros.max(prev + 1));
    let formatted = format_rfc3339_utc_micros(chosen_micros)?;

    tx.execute(
        "UPDATE state SET last_submitted_at = ?1 WHERE id = 1",
        [formatted.as_str()],
    )?;

    Ok(formatted)
}

fn parse_ascii_u32(slice: &[u8]) -> Option<u32> {
    let mut acc = 0u32;
    for &b in slice {
        if !b.is_ascii_digit() {
            return None;
        }
        acc = acc * 10 + u32::from(b - b'0');
    }
    Some(acc)
}

const fn days_in_month(year: i64, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if (year % 4 == 0 && year % 100 != 0) || year % 400 == 0 {
                29
            } else {
                28
            }
        }
        _ => 0,
    }
}

fn encode_sql_value(col: &ColumnSpec, value: &Value) -> Result<SqlValue, SyncError> {
    if value.is_null() {
        return Ok(SqlValue::Null);
    }
    match col.column_type {
        ColumnType::Uuid | ColumnType::Text | ColumnType::Timestamp => Ok(SqlValue::Text(
            value
                .as_str()
                .ok_or_else(|| SyncError::CorruptState {
                    detail: format!("expected text value for column {}", col.name),
                })?
                .to_owned(),
        )),
        ColumnType::Integer => Ok(SqlValue::Integer(value.as_i64().ok_or_else(|| {
            SyncError::CorruptState {
                detail: format!("expected integer value for column {}", col.name),
            }
        })?)),
        ColumnType::Boolean => {
            let b = value.as_bool().ok_or_else(|| SyncError::CorruptState {
                detail: format!("expected boolean value for column {}", col.name),
            })?;
            Ok(SqlValue::Integer(i64::from(b)))
        }
        ColumnType::Json | ColumnType::JsonObject => {
            Ok(SqlValue::Text(serde_json::to_string(value)?))
        }
    }
}

fn decode_sql_row(table_spec: &TableSpec, raw: &rusqlite::Row<'_>) -> Result<Row, SyncError> {
    let mut row = Row::new();
    for (idx, col) in table_spec.columns.iter().enumerate() {
        let cell = raw.get_ref(idx)?;
        let json_val = match cell {
            ValueRef::Null => Value::Null,
            ValueRef::Integer(i) => match col.column_type {
                ColumnType::Integer => Value::Number(Number::from(i)),
                ColumnType::Boolean => Value::Bool(i != 0),
                _ => {
                    return Err(SyncError::CorruptState {
                        detail: format!("unexpected integer in {}.{}", table_spec.name, col.name),
                    });
                }
            },
            ValueRef::Text(bytes) => {
                let s = std::str::from_utf8(bytes).map_err(|err| SyncError::CorruptState {
                    detail: format!("invalid UTF-8 in {}.{}: {err}", table_spec.name, col.name),
                })?;
                match col.column_type {
                    ColumnType::Uuid | ColumnType::Text | ColumnType::Timestamp => {
                        Value::String(s.to_owned())
                    }
                    ColumnType::Json | ColumnType::JsonObject => serde_json::from_str(s)?,
                    ColumnType::Integer | ColumnType::Boolean => {
                        return Err(SyncError::CorruptState {
                            detail: format!("unexpected text in {}.{}", table_spec.name, col.name),
                        });
                    }
                }
            }
            ValueRef::Real(_) | ValueRef::Blob(_) => {
                return Err(SyncError::CorruptState {
                    detail: format!(
                        "unsupported SQLite storage type in {}.{}",
                        table_spec.name, col.name
                    ),
                });
            }
        };
        row.insert(col.name.clone(), json_val);
    }
    Ok(row)
}

fn quoted_column_list(table_spec: &TableSpec) -> String {
    table_spec
        .columns
        .iter()
        .map(|col| format!("\"{}\"", col.name))
        .collect::<Vec<_>>()
        .join(", ")
}

fn append_limit_offset(
    table_name: &str,
    limit: Option<u64>,
    offset: Option<u64>,
    sql: &mut String,
    params: &mut Vec<SqlValue>,
) -> Result<(), SyncError> {
    let parse_u64 = |label: &str, value: u64| {
        i64::try_from(value).map_err(|_| SyncError::InvalidValue {
            table: table_name.to_owned(),
            column: label.to_owned(),
            detail: format!("{label} exceeds i64"),
        })
    };

    match (limit, offset) {
        (Some(lim), Some(off)) => {
            sql.push_str(" LIMIT ? OFFSET ?");
            params.push(SqlValue::Integer(parse_u64("limit", lim)?));
            params.push(SqlValue::Integer(parse_u64("offset", off)?));
        }
        (Some(lim), None) => {
            sql.push_str(" LIMIT ?");
            params.push(SqlValue::Integer(parse_u64("limit", lim)?));
        }
        (None, Some(off)) => {
            sql.push_str(" LIMIT -1 OFFSET ?");
            params.push(SqlValue::Integer(parse_u64("offset", off)?));
        }
        (None, None) => {}
    }
    Ok(())
}

fn build_filter_clause(
    table_spec: &TableSpec,
    filter: &Filter,
    params: &mut Vec<SqlValue>,
) -> Result<String, SyncError> {
    let col = table_spec
        .column(&filter.column)
        .ok_or_else(|| SyncError::UnknownColumn {
            table: table_spec.name.clone(),
            column: filter.column.clone(),
        })?;
    let col_ident = format!("\"{}\"", col.name);
    let col_expr = if col.column_type == ColumnType::Timestamp {
        format!("{col_ident} COLLATE {RFC3339_UTC_COLLATION}")
    } else {
        col_ident.clone()
    };

    match &filter.op {
        FilterOp::IsNull => Ok(format!("{col_ident} IS NULL")),
        FilterOp::IsNotNull => Ok(format!("{col_ident} IS NOT NULL")),
        FilterOp::Eq(v) => {
            params.push(encode_filter_value(&table_spec.name, col, v)?);
            Ok(format!("{col_expr} = ?"))
        }
        FilterOp::Neq(v) => {
            params.push(encode_filter_value(&table_spec.name, col, v)?);
            Ok(format!("{col_expr} <> ?"))
        }
        FilterOp::Lt(v) => {
            params.push(encode_filter_value(&table_spec.name, col, v)?);
            Ok(format!("{col_expr} < ?"))
        }
        FilterOp::Lte(v) => {
            params.push(encode_filter_value(&table_spec.name, col, v)?);
            Ok(format!("{col_expr} <= ?"))
        }
        FilterOp::Gt(v) => {
            params.push(encode_filter_value(&table_spec.name, col, v)?);
            Ok(format!("{col_expr} > ?"))
        }
        FilterOp::Gte(v) => {
            params.push(encode_filter_value(&table_spec.name, col, v)?);
            Ok(format!("{col_expr} >= ?"))
        }
        FilterOp::In(values) => {
            if values.is_empty() {
                return Ok("1 = 0".to_owned());
            }
            let mut placeholders = Vec::with_capacity(values.len());
            for v in values {
                params.push(encode_filter_value(&table_spec.name, col, v)?);
                placeholders.push("?");
            }
            Ok(format!("{col_expr} IN ({})", placeholders.join(", ")))
        }
    }
}

fn encode_filter_value(
    table_name: &str,
    col: &ColumnSpec,
    value: &Value,
) -> Result<SqlValue, SyncError> {
    if value.is_null() {
        return Err(SyncError::InvalidValue {
            table: table_name.to_owned(),
            column: col.name.clone(),
            detail: "use IsNull or IsNotNull filter for NULL comparisons".to_owned(),
        });
    }
    let normalized =
        validate_and_normalize_value(table_name, col, value, TimestampValidation::StrictRfc3339)?;
    encode_sql_value(col, &normalized)
}

fn replace_pull_snapshot_rows(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    validated_tables: &BTreeMap<String, Vec<Row>>,
) -> Result<(), SyncError> {
    tx.execute("DELETE FROM base_rows", [])?;

    for table_spec in &catalog.tables {
        tx.execute(&format!("DELETE FROM \"{}\"", table_spec.name), [])?;
        let rows =
            validated_tables
                .get(&table_spec.name)
                .ok_or_else(|| SyncError::IncompletePull {
                    detail: format!("missing table {} in pull snapshot", table_spec.name),
                })?;
        for row in rows {
            insert_full_row(tx, table_spec, row)?;
        }
    }

    let overlay_ops = load_overlay_operations(tx)?;
    for (req_bytes, submitted_at) in overlay_ops {
        let wire: WireApplyRequest = serde_json::from_slice(&req_bytes)?;
        for wire_change in &wire.changes {
            let table_spec =
                catalog
                    .table(&wire_change.table)
                    .ok_or_else(|| SyncError::UnknownTable {
                        table: wire_change.table.clone(),
                    })?;
            let row_key = parse_uuid("key", &wire_change.key)?;
            snapshot_base_row_if_absent(tx, table_spec, row_key)?;
            apply_overlay_change(
                tx,
                table_spec,
                catalog.workspace_id,
                row_key,
                wire_change.kind,
                &wire_change.data,
                &submitted_at,
            )?;
        }
    }
    Ok(())
}

fn diff_snapshot_tables(
    tx: &Transaction<'_>,
    tables: &[TableSpec],
    before_rows: Vec<Vec<Row>>,
) -> Result<Vec<String>, SyncError> {
    let mut changed_tables = Vec::new();
    for (table, before) in tables.iter().zip(before_rows) {
        if load_all_rows_by_pk(tx, table)? != before {
            changed_tables.push(table.name.clone());
        }
    }
    changed_tables.sort();
    Ok(changed_tables)
}

fn load_all_rows_by_pk(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
) -> Result<Vec<Row>, SyncError> {
    let sql = format!(
        "SELECT {} FROM \"{}\" ORDER BY \"{}\" ASC",
        quoted_column_list(table_spec),
        table_spec.name,
        table_spec.primary_key
    );
    let mut stmt = tx.prepare(&sql)?;
    let mut raw_rows = stmt.query([])?;
    let mut rows = Vec::new();
    while let Some(raw) = raw_rows.next()? {
        rows.push(decode_sql_row(table_spec, raw)?);
    }
    Ok(rows)
}

fn load_row_by_pk(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    key: Uuid,
) -> Result<Option<Row>, SyncError> {
    let sql = format!(
        "SELECT {} FROM \"{}\" WHERE \"{}\" = ?1",
        quoted_column_list(table_spec),
        table_spec.name,
        table_spec.primary_key
    );
    let mut stmt = tx.prepare(&sql)?;
    let mut rows = stmt.query([key.to_string()])?;
    match rows.next()? {
        Some(raw) => Ok(Some(decode_sql_row(table_spec, raw)?)),
        None => Ok(None),
    }
}

fn snapshot_base_row_if_absent(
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

    match load_row_by_pk(tx, table_spec, key)? {
        Some(existing) => {
            let row_json = serde_json::to_string(&existing)?;
            tx.execute(
                "INSERT INTO base_rows (table_name, row_key, existed, row_json)
                 VALUES (?1, ?2, 1, ?3)",
                (table_spec.name.as_str(), key_str, row_json),
            )?;
        }
        None => {
            tx.execute(
                "INSERT INTO base_rows (table_name, row_key, existed, row_json)
                 VALUES (?1, ?2, 0, NULL)",
                (table_spec.name.as_str(), key_str),
            )?;
        }
    }

    Ok(())
}

fn apply_change_strict(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    workspace_id: Uuid,
    change: &ValidatedChange,
    submitted_at: &str,
) -> Result<(), SyncError> {
    match change.kind {
        ChangeKind::Insert => {
            if load_row_by_pk(tx, table_spec, change.key)?.is_some() {
                return Err(SyncError::RowAlreadyExists {
                    table: table_spec.name.clone(),
                    key: change.key,
                });
            }
            let row = build_local_insert_row(
                table_spec,
                workspace_id,
                change.key,
                &change.data,
                submitted_at,
            );
            insert_full_row(tx, table_spec, &row)
        }
        ChangeKind::Update => {
            if load_row_by_pk(tx, table_spec, change.key)?.is_none() {
                return Err(SyncError::RowNotFound {
                    table: table_spec.name.clone(),
                    key: change.key,
                });
            }
            update_partial_row(tx, table_spec, change.key, &change.data)
        }
    }
}

fn apply_overlay_change(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    workspace_id: Uuid,
    key: Uuid,
    kind: ChangeKind,
    data: &Row,
    submitted_at: &str,
) -> Result<(), SyncError> {
    match kind {
        ChangeKind::Insert => {
            if load_row_by_pk(tx, table_spec, key)?.is_some() {
                update_partial_row(tx, table_spec, key, data)
            } else {
                let row = build_local_insert_row(table_spec, workspace_id, key, data, submitted_at);
                insert_full_row(tx, table_spec, &row)
            }
        }
        ChangeKind::Update => {
            // Do not resurrect rows removed or hidden by the server snapshot.
            if load_row_by_pk(tx, table_spec, key)?.is_none() {
                return Ok(());
            }
            update_partial_row(tx, table_spec, key, data)
        }
    }
}

fn build_local_insert_row(
    table_spec: &TableSpec,
    workspace_id: Uuid,
    key: Uuid,
    data: &Row,
    submitted_at: &str,
) -> Row {
    let mut row = Row::new();
    for col in &table_spec.columns {
        let value = if col.name == table_spec.primary_key {
            Value::String(key.to_string())
        } else if table_spec.workspace_column.as_deref() == Some(col.name.as_str()) {
            Value::String(workspace_id.to_string())
        } else if let Some(provided) = data.get(&col.name) {
            provided.clone()
        } else {
            match &col.default_value {
                Some(ColumnDefault::Literal(default_val)) => default_val.clone(),
                Some(ColumnDefault::SubmittedAt) => Value::String(submitted_at.to_owned()),
                None => Value::Null,
            }
        };
        row.insert(col.name.clone(), value);
    }
    row
}

fn insert_full_row(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    row: &Row,
) -> Result<(), SyncError> {
    let cols = quoted_column_list(table_spec);
    let placeholders = vec!["?"; table_spec.columns.len()].join(", ");
    let sql = format!(
        "INSERT OR REPLACE INTO \"{}\" ({cols}) VALUES ({placeholders})",
        table_spec.name
    );

    let mut params = Vec::with_capacity(table_spec.columns.len());
    for col in &table_spec.columns {
        let val = row.get(&col.name).unwrap_or(&Value::Null);
        params.push(encode_sql_value(col, val)?);
    }
    tx.execute(&sql, params_from_iter(params))?;
    Ok(())
}

fn update_partial_row(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    key: Uuid,
    patch: &Row,
) -> Result<(), SyncError> {
    if patch.is_empty() {
        return Ok(());
    }
    let mut assignments = Vec::with_capacity(patch.len());
    let mut params = Vec::with_capacity(patch.len() + 1);
    for (col_name, val) in patch {
        let col = table_spec
            .column(col_name)
            .ok_or_else(|| SyncError::UnknownColumn {
                table: table_spec.name.clone(),
                column: col_name.clone(),
            })?;
        assignments.push(format!("\"{}\" = ?", col.name));
        params.push(encode_sql_value(col, val)?);
    }
    params.push(SqlValue::Text(key.to_string()));

    let sql = format!(
        "UPDATE \"{}\" SET {} WHERE \"{}\" = ?",
        table_spec.name,
        assignments.join(", "),
        table_spec.primary_key
    );
    tx.execute(&sql, params_from_iter(params))?;
    Ok(())
}

fn restore_visible_row_from_base(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    key: Uuid,
) -> Result<(), SyncError> {
    let key_str = key.to_string();
    let base: Option<(i64, Option<String>)> = tx
        .query_row(
            "SELECT existed, row_json FROM base_rows WHERE table_name = ?1 AND row_key = ?2",
            (table_spec.name.as_str(), key_str.as_str()),
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;

    match base {
        Some((0, _)) => {
            tx.execute(
                &format!(
                    "DELETE FROM \"{}\" WHERE \"{}\" = ?1",
                    table_spec.name, table_spec.primary_key
                ),
                [key_str],
            )?;
        }
        Some((1, Some(row_json))) => {
            let row: Row = serde_json::from_str(&row_json)?;
            insert_full_row(tx, table_spec, &row)?;
        }
        Some(_) => {
            return Err(SyncError::CorruptState {
                detail: format!("invalid base_rows entry for {}({key})", table_spec.name),
            });
        }
        None => {}
    }
    Ok(())
}

fn load_rows_for_changes(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    changes: &[ValidatedChange],
) -> Result<Vec<Row>, SyncError> {
    let mut rows = Vec::with_capacity(changes.len());
    for change in changes {
        let table_spec = catalog
            .table(&change.table)
            .ok_or_else(|| SyncError::UnknownTable {
                table: change.table.clone(),
            })?;
        if let Some(row) = load_row_by_pk(tx, table_spec, change.key)? {
            rows.push(row);
        }
    }
    Ok(rows)
}

fn load_operation_by_id(
    tx: &Transaction<'_>,
    operation_id: Uuid,
) -> Result<Option<OperationRecord>, SyncError> {
    tx.query_row(
        "SELECT seq, operation_id, workspace_id, state, request_bytes, attempts, last_error, refusal_reason
         FROM operations
         WHERE operation_id = ?1",
        [operation_id.to_string()],
        |row| Ok(decode_operation_record(row)),
    )
    .optional()?
    .transpose()
}

fn decode_operation_record(row: &rusqlite::Row<'_>) -> Result<OperationRecord, SyncError> {
    let seq: i64 = row.get(0)?;
    let op_id_str: String = row.get(1)?;
    let ws_id_str: String = row.get(2)?;
    let state_str: String = row.get(3)?;
    let request_bytes: Vec<u8> = row.get(4)?;
    let attempts: i64 = row.get(5)?;
    let last_error: Option<String> = row.get(6)?;
    let refusal_reason: Option<String> = row.get(7)?;

    Ok(OperationRecord {
        seq,
        operation_id: parse_uuid("operation_id", &op_id_str)?,
        workspace_id: parse_uuid("workspace_id", &ws_id_str)?,
        state: OperationState::parse(&state_str)?,
        request_bytes,
        attempts,
        last_error,
        refusal_reason,
    })
}

fn load_operation_key_pairs(
    tx: &Transaction<'_>,
    seq: i64,
) -> Result<BTreeSet<(String, String)>, SyncError> {
    let mut stmt = tx.prepare(
        "SELECT table_name, row_key FROM operation_keys WHERE operation_seq = ?1 ORDER BY change_index ASC",
    )?;
    let mut pairs = BTreeSet::new();
    let mut rows = stmt.query([seq])?;
    while let Some(row) = rows.next()? {
        pairs.insert((row.get(0)?, row.get(1)?));
    }
    Ok(pairs)
}

fn load_later_waiting_seqs(tx: &Transaction<'_>, after_seq: i64) -> Result<Vec<i64>, SyncError> {
    let mut stmt = tx.prepare(
        "SELECT seq FROM operations WHERE seq > ?1 AND state = 'waiting' ORDER BY seq ASC",
    )?;
    let mut seqs = Vec::new();
    let mut rows = stmt.query([after_seq])?;
    while let Some(row) = rows.next()? {
        seqs.push(row.get(0)?);
    }
    Ok(seqs)
}

fn load_active_ops_for_key(
    tx: &Transaction<'_>,
    table_name: &str,
    row_key: &str,
) -> Result<Vec<(Vec<u8>, String)>, SyncError> {
    let mut stmt = tx.prepare(
        "SELECT DISTINCT o.seq, o.request_bytes, o.submitted_at
         FROM operations o
         INNER JOIN operation_keys k ON k.operation_seq = o.seq
         WHERE k.table_name = ?1
           AND k.row_key = ?2
           AND o.state IN ('sending', 'accepted', 'waiting')
         ORDER BY o.seq ASC",
    )?;
    let mut ops = Vec::new();
    let mut rows = stmt.query((table_name, row_key))?;
    while let Some(row) = rows.next()? {
        ops.push((row.get(1)?, row.get(2)?));
    }
    Ok(ops)
}

fn load_overlay_operations(tx: &Transaction<'_>) -> Result<Vec<(Vec<u8>, String)>, SyncError> {
    let mut stmt = tx.prepare(
        "SELECT request_bytes, submitted_at
         FROM operations
         WHERE state IN ('accepted', 'waiting')
         ORDER BY seq ASC",
    )?;
    let mut ops = Vec::new();
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        ops.push((row.get(0)?, row.get(1)?));
    }
    Ok(ops)
}

fn read_state_change_seq(tx: &Transaction<'_>) -> Result<u64, SyncError> {
    let seq: i64 = tx.query_row("SELECT change_seq FROM state WHERE id = 1", [], |r| {
        r.get(0)
    })?;
    u64::try_from(seq).map_err(|_| SyncError::CorruptState {
        detail: format!("negative change_seq: {seq}"),
    })
}

fn bump_state_change_seq(tx: &Transaction<'_>) -> Result<u64, SyncError> {
    tx.execute(
        "UPDATE state SET change_seq = change_seq + 1 WHERE id = 1",
        [],
    )?;
    read_state_change_seq(tx)
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;
    use uuid::Uuid;

    use super::{
        Catalog, ColumnSpec, ColumnType, ColumnWritePolicy, Core, TableSpec, TimestampSortKey,
        compare_rfc3339_utc, parse_rfc3339_utc_nanos, timestamp_sort_key,
    };

    #[test]
    fn timestamp_collation_orders_the_earliest_postgres_timestamp() {
        let minimum = "4714-11-24T00:00:00+00:00 BC";
        assert!(compare_rfc3339_utc("-infinity", minimum).is_lt());
        assert!(compare_rfc3339_utc(minimum, "0001-01-01T00:00:00+00:00 BC").is_lt());
        assert!(compare_rfc3339_utc(minimum, "infinity").is_lt());
    }

    #[test]
    fn timestamp_collation_validates_bc_leap_days() {
        for leap_date in [
            "0001-02-29T00:00:00+00:00 BC",
            "0005-02-29T00:00:00+00:00 BC",
        ] {
            assert!(matches!(
                timestamp_sort_key(leap_date),
                TimestampSortKey::Finite(..)
            ));
        }
        let invalid_date = "0004-02-29T00:00:00+00:00 BC";
        assert_eq!(
            timestamp_sort_key(invalid_date),
            TimestampSortKey::Unparsed(invalid_date)
        );
    }

    #[test]
    fn timestamp_collation_applies_postgres_offset_seconds() {
        for timestamp in [
            "1900-01-01T00:09:21+00:09:21",
            "1899-12-31T19:03:58-04:56:02",
        ] {
            assert!(compare_rfc3339_utc(timestamp, "1900-01-01T00:00:00Z").is_eq());
            assert!(compare_rfc3339_utc(timestamp, "1900-01-01T00:00:01Z").is_lt());
            assert!(compare_rfc3339_utc(timestamp, "infinity").is_lt());
            assert!(parse_rfc3339_utc_nanos(timestamp).is_none());
        }
        let invalid_offset = "1900-01-01T00:00:00+00:00:60";
        assert_eq!(
            timestamp_sort_key(invalid_offset),
            TimestampSortKey::Unparsed(invalid_offset)
        );
    }

    #[test]
    fn timestamp_collation_is_a_strict_total_order_across_parsed_and_unparsed_values() {
        let timestamps = [
            "-infinity",
            "4714-11-24T00:00:00+00:00 BC",
            "0001-01-01T00:00:00+00:00 BC",
            "0001-02-29T00:00:00+00:00 BC",
            "0004-02-29T00:00:00+00:00 BC",
            "0005-02-29T00:00:00+00:00 BC",
            "1899-12-31T19:03:58-04:56:02",
            "1900-01-01T00:00:00Z",
            "1900-01-01T00:00:01Z",
            "1900-01-01T00:00:00+00:00:60",
            "1900-01-01T00:09:21+00:09:21",
            "2026-12-29T11:00:00Z",
            "2026-12-29T07:00:00-05:00",
            "10000-01-01T00:00:00+00:00",
            "infinity",
            "2026-12-29T08:00:00",
            "not-a-timestamp",
        ];

        for a in timestamps {
            assert_eq!(compare_rfc3339_utc(a, a), std::cmp::Ordering::Equal);
            for b in timestamps {
                let ab = compare_rfc3339_utc(a, b);
                assert_eq!(ab, compare_rfc3339_utc(b, a).reverse(), "{a:?}, {b:?}");
                for c in timestamps {
                    if ab.is_le() && compare_rfc3339_utc(b, c).is_le() {
                        assert!(compare_rfc3339_utc(a, c).is_le(), "{a:?} <= {b:?} <= {c:?}");
                    }
                }
            }
        }
    }

    fn minimal_catalog() -> Catalog {
        Catalog::new(
            Uuid::new_v4(),
            Uuid::new_v4(),
            vec![TableSpec {
                name: "items".to_owned(),
                primary_key: "id".to_owned(),
                workspace_column: Some("workspace_id".to_owned()),
                writable: true,
                columns: vec![
                    ColumnSpec {
                        name: "id".to_owned(),
                        column_type: ColumnType::Uuid,
                        nullable: false,
                        write_policy: ColumnWritePolicy::InsertOptional,
                        default_value: None,
                    },
                    ColumnSpec {
                        name: "workspace_id".to_owned(),
                        column_type: ColumnType::Uuid,
                        nullable: false,
                        write_policy: ColumnWritePolicy::InsertOptional,
                        default_value: None,
                    },
                ],
            }],
        )
    }

    #[test]
    fn open_enables_wal_full_synchronous_fullfsync_foreign_keys_and_busy_timeout() {
        let dir = TempDir::new().expect("create tempdir");
        let db_path = dir.path().join("workspace.sqlite");
        let core = Core::open(&db_path, minimal_catalog()).expect("open core");

        let journal_mode: String = core
            .conn
            .pragma_query_value(None, "journal_mode", |row| row.get(0))
            .expect("query journal_mode");
        let synchronous: i64 = core
            .conn
            .pragma_query_value(None, "synchronous", |row| row.get(0))
            .expect("query synchronous");
        let fullfsync: i64 = core
            .conn
            .pragma_query_value(None, "fullfsync", |row| row.get(0))
            .expect("query fullfsync");
        let foreign_keys: i64 = core
            .conn
            .pragma_query_value(None, "foreign_keys", |row| row.get(0))
            .expect("query foreign_keys");
        let busy_timeout: i64 = core
            .conn
            .pragma_query_value(None, "busy_timeout", |row| row.get(0))
            .expect("query busy_timeout");

        assert_eq!(journal_mode, "wal");
        assert_eq!(synchronous, 2);
        assert_eq!(fullfsync, 1);
        assert_eq!(foreign_keys, 1);
        assert_eq!(busy_timeout, 5_000);
    }
}

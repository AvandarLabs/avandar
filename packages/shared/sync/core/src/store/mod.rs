//! Catalog-driven local `SQLite` store and atomic operation persistence.

use std::collections::{BTreeSet, VecDeque};
use std::path::Path;
use std::str::FromStr;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{
    Connection, ErrorCode, OptionalExtension, Transaction, TransactionBehavior, params_from_iter,
};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Number, Value};
use thiserror::Error;
use uuid::Uuid;

pub use crate::catalog::{
    Catalog, ColumnDefault, ColumnSpec, ColumnType, ColumnWritePolicy, TableScope, TableSpec,
};
use crate::catalog::{validate_and_normalize_catalog, validate_store_scope};
use crate::conflicts::{ChildDigest, digest_children, store_request};
pub use crate::conflicts::{MissingReason, MissingRecord, RefusedDraft};
use crate::ports::{DeliveryError, Host, HostStatus};
use crate::pull::staging;
use crate::send::scheduler::SendLine;

/// JSON object representing a single typed table row.
pub type Row = Map<String, Value>;

mod dependencies;
mod overlay;
mod queue;
mod repair;
mod stored;
mod timestamps;

use dependencies::find_changed_records;
pub(crate) use overlay::replay_operations;
use overlay::{load_rows_of_blocked, show_hidden_edits, show_remaining_edits};
pub(crate) use queue::{ClaimedOperation, RecordKey, in_flight_operation_id};
use queue::{enqueue, record_change};
pub use repair::Resolution;
pub(crate) use repair::release_blocked;
use stored::load_operation_by_id;
pub(crate) use stored::{decode_request, encode_request};
pub(crate) use timestamps::format_like_postgres;
use timestamps::{compare_rfc3339_utc, format_rfc3339_utc_micros, parse_rfc3339_utc_nanos};

const MAX_RETAINED_CHANGE_EVENTS: usize = 256;

/// Largest pull request that the server accepts, in bytes.
const MAX_PULL_REQUEST_BYTES: usize = 16 * 1024 * 1024;

const RFC3339_UTC_COLLATION: &str = "RFC3339_UTC";

/// Row mutation kind inside a sync operation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ChangeKind {
    /// Creates a new row with a client-assigned UUID key.
    Insert,
    /// Patches writable columns on an existing row.
    Update,
    /// Removes an existing row. The server removes its child rows with it.
    Delete,
}

impl ChangeKind {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Insert => "insert",
            Self::Update => "update",
            Self::Delete => "delete",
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
    /// Column values supplied by the caller. A delete has none.
    #[serde(default)]
    pub data: Row,
    /// Column values that the person saw before an update or a delete. The server
    /// keeps a value that it replaces if it is another one than named here.
    ///
    /// A delete names every column of the row, and so does an edit with
    /// `only_if_unchanged`. For both the core leaves out what this computer cannot
    /// know: values that the server computes while an own edit of the record is
    /// in the line, and the times that the server sets for a record that was
    /// created here and that no pull has brought yet. For a delete it also leaves
    /// out the time of the last change, which an earlier edit of the same person
    /// changes too.
    #[serde(default, skip_serializing_if = "Row::is_empty")]
    pub from: Row,
    /// Whether the server refuses the change if a value in `from` has changed.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub only_if_unchanged: bool,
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
            from: Row::new(),
            only_if_unchanged: false,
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
            from: Row::new(),
            only_if_unchanged: false,
        }
    }

    /// Builds a delete of the row that the person saw as `from`.
    #[must_use]
    pub fn delete(table: impl Into<String>, key: Uuid, from: Row) -> Self {
        Self {
            table: table.into(),
            key: key.to_string(),
            kind: ChangeKind::Delete,
            data: Row::new(),
            from,
            only_if_unchanged: false,
        }
    }

    /// Names the values that the person saw before this update.
    #[must_use]
    pub fn with_from(mut self, from: Row) -> Self {
        self.from = from;
        self
    }

    /// Makes the server refuse the change if a value in `from` has changed.
    #[must_use]
    pub const fn only_if_unchanged(mut self) -> Self {
        self.only_if_unchanged = true;
        self
    }
}

/// Atomic local mutation unit submitted by a host or client binding.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Operation {
    /// Pre-assigned UUID identifying this intention across retries.
    #[serde(default)]
    pub operation_id: String,
    /// Target workspace UUID string, or `None` for an edit of account data.
    #[serde(default)]
    pub workspace_id: Option<String>,
    /// Ordered row changes applied together.
    pub changes: Vec<Change>,
}

impl Operation {
    /// Builds an operation with pre-assigned UUIDs. An edit of account data has
    /// no workspace.
    #[must_use]
    pub fn new(operation_id: Uuid, workspace_id: Option<Uuid>, changes: Vec<Change>) -> Self {
        Self {
            operation_id: operation_id.to_string(),
            workspace_id: workspace_id.map(|id| id.to_string()),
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
    /// Uses a record that a refused operation would have created. Not shown and
    /// not sent.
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

    pub(crate) fn parse(raw: &str) -> Result<Self, SyncError> {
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
    /// Workspace UUID, or `None` for an edit of account data.
    pub workspace_id: Option<Uuid>,
    /// Current queue state.
    pub state: OperationState,
    /// Immutable wire request JSON bytes stored at submit time.
    pub request_bytes: Vec<u8>,
    /// Number of send attempts started.
    pub attempts: i64,
    /// Last transient transport or protocol error detail, if any.
    pub last_error: Option<String>,
    /// Server refusal reason, if refused.
    pub refusal_reason: Option<String>,
    /// Position of the refused change in the operation, from 0, if the server
    /// named one.
    pub refused_change: Option<u32>,
    /// Message of the database rule that refused it, if the server sent one. The
    /// database wrote it, in English.
    pub refusal_message: Option<String>,
    /// Hint of that rule.
    pub refusal_hint: Option<String>,
    /// The records that the server did not find for this person, if it refused the
    /// operation for one of them.
    pub missing: Vec<MissingRecord>,
    /// The refused operation that blocked this one, if blocked.
    pub blocked_by: Option<Uuid>,
    /// Whether sending keeps failing. A request that got no answer does not
    /// count, and neither does a reply that asks for a newer app. The operation
    /// is never dropped.
    pub has_repeated_failures: bool,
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
    /// Current local change sequence when the receipt is returned.
    pub change_seq: u64,
    /// Current rows for the keys affected by the operation. A blocked operation
    /// returns the rows as it leaves them, although reads do not show them.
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
    #[error(
        "workspace mismatch: expected {}, got {actual}",
        .expected.map_or_else(|| "none".to_owned(), |id| id.to_string())
    )]
    WorkspaceMismatch {
        /// Database workspace UUID, or `None` for account data.
        expected: Option<Uuid>,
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
    /// Rows of the target table cannot be deleted.
    #[error("table does not allow deletes: {table}")]
    TableNotDeletable {
        /// Table name.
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
    /// Update or delete targeted a missing row.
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
    /// The list of dependent edits is not the current one. Show the person the
    /// new list before asking again.
    #[error("the edits that depend on this one have changed")]
    DependentsChanged,
    /// Only a waiting edit can be undone. A blocked one is discarded instead,
    /// and the server may have any other or has answered it.
    #[error("edit is not waiting to be sent")]
    NotUndoable,
    /// Only a refused edit can be corrected, and only a refused or blocked one
    /// discarded.
    #[error("edit was not refused")]
    NotRefused,
    /// A correction must change the same records in the same way as the refused
    /// edit.
    #[error("correction changes other records than the refused edit")]
    CorrectionMismatch,
    /// Pull cannot install while an operation has an unknown delivery outcome.
    #[error("cannot pull while operation {operation_id} has unknown delivery state")]
    UnknownOperationInFlight {
        /// In-flight operation UUID.
        operation_id: Uuid,
    },
    /// No complete pull has been installed yet, so a read has no answer.
    #[error("workspace data is not downloaded yet")]
    NotDownloaded,
    /// The person removed this workspace from the computer.
    #[error("workspace was removed from this computer")]
    StoreRemoved,
    /// Removal would discard edits that the server has not accepted.
    #[error("{count} edits have not reached the server")]
    UnsentEdits {
        /// Number of edits that would be lost.
        count: u32,
    },
    /// The server no longer accepts this app's sync contract.
    #[error("server requires a newer version of the app")]
    UpdateRequired,
    /// A table kept changing for as long as the pull compared it.
    #[error("table changed too often to finish the pull: {table}")]
    TableBusy {
        /// Table that did not settle.
        table: String,
    },
    /// The comparison cannot fit in the largest request the server accepts.
    #[error("pull request exceeds the size limit")]
    RequestTooLarge,
    /// The attempt this result belongs to is over, for example because the app
    /// was restarted.
    #[error("send attempt is no longer open")]
    SendSuperseded,
    /// A newer pull replaced the one this reply belongs to.
    #[error("pull was replaced by a newer one")]
    PullSuperseded,
    /// Comparison with the server ended without a complete snapshot.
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
    /// The disk has no space left. Nothing was stored.
    #[error("no space left to store data")]
    StorageFull(#[source] rusqlite::Error),
    /// The database file is damaged or is not a database.
    #[error("stored data is damaged")]
    StorageDamaged(#[source] rusqlite::Error),
    /// Any other `SQLite` storage error.
    #[error("sqlite storage error ({})", sqlite_error_label(.0))]
    Storage(#[source] rusqlite::Error),
    /// JSON serialization or deserialization error.
    #[error(
        "json encoding error ({:?} at line {}, column {})",
        .0.classify(),
        .0.line(),
        .0.column()
    )]
    Json(#[from] serde_json::Error),
}

impl From<rusqlite::Error> for SyncError {
    fn from(error: rusqlite::Error) -> Self {
        match error.sqlite_error_code() {
            Some(ErrorCode::DiskFull) => Self::StorageFull(error),
            Some(ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase) => {
                Self::StorageDamaged(error)
            }
            _ => Self::Storage(error),
        }
    }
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
pub(crate) struct WireApplyRequest<Data = Row> {
    pub(crate) contract: u32,
    /// `null` for account data.
    pub(crate) workspace_id: Option<String>,
    pub(crate) operation_id: String,
    pub(crate) changes: Vec<WireChange<Data>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WireChange<Data> {
    pub(crate) table: String,
    pub(crate) key: String,
    pub(crate) kind: ChangeKind,
    pub(crate) data: Data,
    #[serde(default, skip_serializing_if = "Row::is_empty")]
    pub(crate) from: Row,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub(crate) only_if_unchanged: bool,
    /// Child records that a delete removes too.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub(crate) children: Vec<ChildDigest>,
}

struct ValidatedChange {
    table: String,
    key: Uuid,
    kind: ChangeKind,
    data: Row,
    from: Row,
    only_if_unchanged: bool,
    children: Vec<ChildDigest>,
}

impl ValidatedChange {
    /// Returns whether the change says how the person saw all of the record, and
    /// not only the fields that it changes.
    fn names_whole_record(&self) -> bool {
        self.kind == ChangeKind::Delete || self.only_if_unchanged
    }
}

/// An operation for the store that checked it.
struct ValidatedOperation {
    operation_id: Uuid,
    changes: Vec<ValidatedChange>,
    request_bytes: Vec<u8>,
}

impl ValidatedOperation {
    fn new(
        catalog: &Catalog,
        operation_id: Uuid,
        changes: Vec<ValidatedChange>,
    ) -> Result<Self, SyncError> {
        let mut operation = Self {
            operation_id,
            changes,
            request_bytes: Vec::new(),
        };
        operation.write_request(catalog)?;
        Ok(operation)
    }

    /// Makes the request bytes say what the changes are now.
    fn write_request(&mut self, catalog: &Catalog) -> Result<(), SyncError> {
        let changes = self.changes.iter().map(|change| WireChange {
            table: change.table.clone(),
            key: change.key.to_string(),
            kind: change.kind,
            data: &change.data,
            from: change.from.clone(),
            only_if_unchanged: change.only_if_unchanged,
            children: change.children.clone(),
        });
        self.request_bytes = encode_request(&WireApplyRequest {
            contract: catalog.contract,
            workspace_id: catalog.workspace_id.map(|id| id.to_string()),
            operation_id: self.operation_id.to_string(),
            changes: changes.collect(),
        })?;
        Ok(())
    }

    /// Returns whether a saved operation makes the same changes. What both say
    /// about the state before them does not count, because the core corrects that
    /// while the saved one waits.
    fn is_repeat_of(&self, saved: &OperationRecord) -> Result<bool, SyncError> {
        let saved = decode_request::<Row>(saved.seq, &saved.request_bytes)?;
        let is_same = |(new, saved): (&ValidatedChange, &WireChange<Row>)| {
            (&new.table, &new.key.to_string(), new.kind) == (&saved.table, &saved.key, saved.kind)
                && new.data == saved.data
                && new.only_if_unchanged == saved.only_if_unchanged
        };
        Ok(self.changes.len() == saved.changes.len()
            && self.changes.iter().zip(&saved.changes).all(is_same))
    }
}

/// What a new save left at the end of the line.
struct SavedOperation {
    seq: i64,
    state: OperationState,
    rows: Vec<Row>,
}

/// Local `SQLite`-backed sync engine owning visible rows and the ordered operation queue.
pub struct Core {
    conn: Connection,
    catalog: Catalog,
    change_seq: u64,
    events: VecDeque<ChangeEvent>,
    pub(crate) pull_attempt: Option<Uuid>,
    /// Largest pull request to send. It shrinks when the server refuses one.
    pub(crate) pull_request_limit: usize,
    pub(crate) send_line: SendLine,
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
    pub fn open(path: &Path, catalog: Catalog) -> Result<Self, SyncError> {
        Self::open_with(path, catalog, Flushing::EveryCommit)
    }

    /// Opens a store like [`Core::open`], but never waits until data has reached
    /// the disk. Losing power can lose or damage everything in it, so only tests
    /// that open thousands of stores may use it.
    ///
    /// # Errors
    ///
    /// Returns the [`SyncError`] of [`Core::open`].
    #[cfg(feature = "simulation")]
    pub fn open_without_flushing(path: &Path, catalog: Catalog) -> Result<Self, SyncError> {
        Self::open_with(path, catalog, Flushing::Never)
    }

    fn open_with(path: &Path, mut catalog: Catalog, flushing: Flushing) -> Result<Self, SyncError> {
        validate_and_normalize_catalog(&mut catalog)?;
        validate_store_scope(&catalog)?;

        let mut conn = Connection::open(path)?;
        configure_connection(&conn, flushing)?;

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
            pull_attempt: None,
            pull_request_limit: MAX_PULL_REQUEST_BYTES,
            send_line: SendLine::default(),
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
    /// An operation that uses a record of a refused one is stored as blocked and
    /// is not shown.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if validation fails or the `SQLite` commit rolls back.
    pub fn submit(&mut self, op: Operation) -> Result<Receipt, SyncError> {
        self.save(op, false)
    }

    /// Saves an operation like [`Core::submit`], but sends it only after
    /// [`Core::file_ready`], because it needs a file that is still uploading.
    ///
    /// It is shown at once. Later operations that change or refer to a record
    /// that it changes wait with it, and all others pass it.
    ///
    /// # Errors
    ///
    /// Returns the [`SyncError`] of [`Core::submit`].
    pub fn submit_waiting_for_file(&mut self, op: Operation) -> Result<Receipt, SyncError> {
        self.save(op, true)
    }

    fn save(&mut self, op: Operation, waits_for_file: bool) -> Result<Receipt, SyncError> {
        let mut validated = validate_operation(&self.catalog, op)?;

        let (tx, catalog) = self.write_transaction()?;

        if let Some(existing) = load_operation_by_id(&tx, validated.operation_id)? {
            if !validated.is_repeat_of(&existing)? {
                return Err(SyncError::OperationIdReused {
                    operation_id: validated.operation_id,
                });
            }
            let rows = if existing.state == OperationState::Blocked {
                load_rows_of_blocked(&tx, catalog, &validated.changes, existing.seq)?
            } else {
                load_rows_for_changes(&tx, catalog, &validated.changes)?
            };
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

        let saved = save_operation(&tx, catalog, &mut validated, waits_for_file)?;
        let event = record_change(&tx, &find_changed_records(&validated.changes))?;
        tx.commit()?;
        self.send_line.note_free_space();

        let change_seq = event.seq;
        self.publish_change(Some(event));
        Ok(Receipt {
            operation_id: validated.operation_id,
            seq: saved.seq,
            state: saved.state,
            change_seq,
            rows: saved.rows,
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
            let clauses = filters
                .iter()
                .map(|filter| build_filter_clause(table_spec, filter, &mut params))
                .collect::<Result<Vec<_>, _>>()?;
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

        ensure_not_removed(&self.conn)?;
        if !is_downloaded(&self.conn)? {
            return Err(SyncError::NotDownloaded);
        }
        let mut stmt = self.conn.prepare(&sql)?;
        let mut rows = Vec::new();
        let mut raw_rows = stmt.query(params_from_iter(params))?;
        while let Some(raw) = raw_rows.next()? {
            rows.push(decode_sql_row(table_spec, raw)?);
        }
        Ok(rows)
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
    ///
    /// Only the latest events are kept, and none survive a restart. A caller
    /// behind [`Core::change_seq`] whose first event is not `seq + 1` has missed
    /// some and must reload everything.
    #[must_use]
    pub fn changes_since(&self, seq: u64) -> Vec<ChangeEvent> {
        self.events
            .iter()
            .filter(|event| event.seq > seq)
            .cloned()
            .collect()
    }

    /// Ends all use of this store, so that the host can delete its files.
    ///
    /// Every later read, save, send and pull returns
    /// [`SyncError::StoreRemoved`], also in another process or after a restart.
    /// Calling it again succeeds, so an interrupted removal can be finished.
    /// Once it returns, the main database file records the removal without the
    /// help of its write-ahead log.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::UnsentEdits`] and changes nothing if edits have not
    /// reached the server, unless `discard_unsent` is true. Returns another
    /// [`SyncError`] if storage fails, for example because another connection
    /// is still reading. A removal recorded by then stands, but the files must
    /// stay until a repeated call succeeds.
    pub fn prepare_removal(&mut self, discard_unsent: bool) -> Result<(), SyncError> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        if !is_removed(&tx)? {
            let num_unsent: u32 = tx.query_row(
                "SELECT count(*) FROM operations WHERE state <> 'accepted'",
                [],
                |row| row.get(0),
            )?;
            if num_unsent > 0 && !discard_unsent {
                return Err(SyncError::UnsentEdits { count: num_unsent });
            }
            tx.execute("UPDATE state SET removed = 1 WHERE id = 1", [])?;
        }
        tx.commit()?;
        empty_write_ahead_log(&self.conn)
    }

    /// Returns [`SyncError::StoreRemoved`] once the person removed the store.
    pub(crate) fn ensure_in_use(&self) -> Result<(), SyncError> {
        ensure_not_removed(&self.conn)
    }

    /// Returns what a read needs. Call [`Core::ensure_in_use`] first.
    pub(crate) const fn reader(&self) -> (&Connection, &Catalog) {
        (&self.conn, &self.catalog)
    }

    /// Starts a write that commits as a unit or leaves the store unchanged.
    pub(crate) fn write_transaction(&mut self) -> Result<(Transaction<'_>, &Catalog), SyncError> {
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        ensure_not_removed(&tx)?;
        Ok((tx, &self.catalog))
    }

    /// Announces a change that has been committed.
    pub(crate) fn publish_change(&mut self, event: Option<ChangeEvent>) {
        if let Some(event) = event {
            self.change_seq = event.seq;
            self.push_event(event);
        }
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

/// When `SQLite` waits until its writes have reached the disk.
#[derive(Clone, Copy)]
enum Flushing {
    EveryCommit,
    #[cfg(feature = "simulation")]
    Never,
}

fn configure_connection(conn: &Connection, flushing: Flushing) -> Result<(), SyncError> {
    let (synchronous, fullfsync) = match flushing {
        Flushing::EveryCommit => ("FULL", "ON"),
        #[cfg(feature = "simulation")]
        Flushing::Never => ("OFF", "OFF"),
    };
    conn.pragma_update(None, "busy_timeout", 5_000_i64)?;
    let mode: String = conn.query_row("PRAGMA journal_mode = WAL", [], |row| row.get(0))?;
    if !mode.eq_ignore_ascii_case("wal") && !mode.eq_ignore_ascii_case("memory") {
        return Err(SyncError::CorruptState {
            detail: format!("failed to enable WAL mode, got {mode}"),
        });
    }
    conn.pragma_update(None, "synchronous", synchronous)?;
    conn.pragma_update(None, "fullfsync", fullfsync)?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    conn.create_collation(RFC3339_UTC_COLLATION, compare_rfc3339_utc)?;
    Ok(())
}

/// Moves every committed change into the main database file.
fn empty_write_ahead_log(conn: &Connection) -> Result<(), SyncError> {
    let is_blocked: bool =
        conn.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |row| row.get(0))?;
    if is_blocked {
        // SQLite reports this in the result row instead of as an error.
        let busy = rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_BUSY);
        return Err(rusqlite::Error::SqliteFailure(busy, None).into());
    }
    Ok(())
}

fn initialize_schema(tx: &Transaction<'_>, catalog: &Catalog) -> Result<(), SyncError> {
    tx.execute_batch(
        "CREATE TABLE IF NOT EXISTS state (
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
        ) STRICT;",
    )?;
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

fn initialize_or_verify_state(tx: &Transaction<'_>, catalog: &Catalog) -> Result<u64, SyncError> {
    let existing: Option<(i64, Option<String>, String, i64)> = tx
        .query_row(
            "SELECT contract, workspace_id, person_id, change_seq FROM state WHERE id = 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
        )
        .optional()?;

    let expected_contract = i64::from(catalog.contract);
    let expected_ws = catalog.workspace_id.map(|id| id.to_string());
    let expected_person = catalog.person_id.to_string();

    if let Some((contract, ws, person, seq)) = existing {
        if contract != expected_contract || ws != expected_ws || person != expected_person {
            return Err(SyncError::IdentityMismatch {
                detail: format!(
                    "stored (contract={contract}, workspace={ws:?}, person={person}) != catalog (contract={expected_contract}, workspace={expected_ws:?}, person={expected_person})"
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
    ensure_same_workspace(catalog, op.workspace_id.as_deref())?;
    if op.changes.is_empty() {
        return Err(SyncError::EmptyChanges);
    }

    let mut validated_changes = Vec::with_capacity(op.changes.len());

    for change in op.changes {
        let table_spec = catalog
            .table(&change.table)
            .ok_or(SyncError::UnknownTable {
                table: change.table,
            })?;
        let table = || table_spec.name.clone();
        match change.kind {
            ChangeKind::Delete if !table_spec.deletable => {
                return Err(SyncError::TableNotDeletable { table: table() });
            }
            ChangeKind::Insert | ChangeKind::Update if !table_spec.writable => {
                return Err(SyncError::TableNotWritable { table: table() });
            }
            ChangeKind::Insert | ChangeKind::Update | ChangeKind::Delete => {}
        }

        let key = parse_uuid("key", &change.key)?;
        let normalized_data = validate_change_data(
            table_spec,
            catalog.workspace_id,
            key,
            change.kind,
            &change.data,
        )?;

        validated_changes.push(ValidatedChange {
            table: table_spec.name.clone(),
            key,
            kind: change.kind,
            data: normalized_data,
            from: validate_seen_values(table_spec, change.kind, &change.from)?,
            only_if_unchanged: change.only_if_unchanged,
            children: Vec::new(),
        });
    }
    ValidatedOperation::new(catalog, operation_id, validated_changes)
}

/// Checks the values that the person saw before a change. A create has none, and
/// a delete must name all of them except the time of the last change.
fn validate_seen_values(
    table_spec: &TableSpec,
    kind: ChangeKind,
    from: &Row,
) -> Result<Row, SyncError> {
    let mut seen = Row::new();
    if kind == ChangeKind::Insert {
        return Ok(seen);
    }
    for (name, value) in from {
        let col_spec = table_spec
            .column(name)
            .ok_or_else(|| SyncError::UnknownColumn {
                table: table_spec.name.clone(),
                column: name.clone(),
            })?;
        // A record that is still waiting shows no value where the server fills one
        // in, also in a column that cannot be empty there.
        let value = if value.is_null() {
            Value::Null
        } else {
            validate_and_normalize_value(&table_spec.name, col_spec, value, ValueOrigin::Server)?
        };
        seen.insert(name.clone(), value);
    }
    if kind == ChangeKind::Delete {
        let change_time = table_spec.change_time_column.as_ref();
        if let Some(name) = change_time {
            seen.remove(name);
        }
        let mut columns = table_spec.columns.iter().map(|col| &col.name);
        if let Some(missing) =
            columns.find(|name| Some(*name) != change_time && !seen.contains_key(*name))
        {
            return Err(SyncError::MissingRequiredColumn {
                table: table_spec.name.clone(),
                column: missing.clone(),
            });
        }
    }
    Ok(seen)
}

/// Refuses an operation for another workspace than the one of the store. An
/// operation in the account store names none.
fn ensure_same_workspace(catalog: &Catalog, workspace_id: Option<&str>) -> Result<(), SyncError> {
    let expected = catalog.workspace_id;
    if workspace_id.is_none() && expected.is_none() {
        return Ok(());
    }
    // A missing ID fails here, like an empty one.
    let actual = parse_uuid("workspace_id", workspace_id.unwrap_or_default())?;
    if expected != Some(actual) {
        return Err(SyncError::WorkspaceMismatch { expected, actual });
    }
    Ok(())
}

fn validate_change_data(
    table_spec: &TableSpec,
    workspace_id: Option<Uuid>,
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
            ChangeKind::Delete => false,
        };
        if !writable {
            return Err(SyncError::ColumnNotWritable {
                table: table_spec.name.clone(),
                column: col_name.clone(),
                kind: kind.as_str(),
            });
        }

        let clean =
            validate_and_normalize_value(&table_spec.name, col_spec, value, ValueOrigin::Local)?;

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
                if workspace_id != Some(data_ws) {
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
    expected_workspace_id: Option<Uuid>,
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
        let clean =
            validate_and_normalize_value(&table_spec.name, col_spec, value, ValueOrigin::Server)?;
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
        if expected_workspace_id.is_some_and(|id| id != actual_ws) {
            return Err(SyncError::WorkspaceMismatch {
                expected: expected_workspace_id,
                actual: actual_ws,
            });
        }
    }

    Ok(normalized)
}

/// Source of a value, which decides how strictly it is checked.
///
/// A server can be newer than this app. Its values are stored as they arrive
/// when the column type can hold them, so that one new enum value does not
/// stop the whole workspace from updating.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum ValueOrigin {
    /// Local edit or catalog default. It must satisfy every catalog rule.
    Local,
    /// Value to compare with stored ones, which may be newer than the catalog.
    Filter,
    /// Row that the server already accepted.
    Server,
}

pub(crate) fn validate_and_normalize_value(
    table_name: &str,
    col: &ColumnSpec,
    value: &Value,
    origin: ValueOrigin,
) -> Result<Value, SyncError> {
    if value.is_null() {
        // An empty JSON value is a value, which Postgres also stores in a column
        // that cannot be empty.
        let is_json_value = col.column_type == ColumnType::Json && origin == ValueOrigin::Server;
        if col.nullable || is_json_value {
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
        ColumnType::Text => validate_text_value(table_name, col, value, origin),
        ColumnType::Real => {
            let number = value
                .as_f64()
                .or_else(|| parse_server_number(value, origin))
                .and_then(Number::from_f64)
                .ok_or_else(|| SyncError::InvalidValue {
                    table: table_name.to_owned(),
                    column: col.name.clone(),
                    detail: "expected finite number".to_owned(),
                })?;
            // A saved number keeps its spelling, because it is sent as written.
            Ok(match origin {
                ValueOrigin::Server => Value::Number(number),
                ValueOrigin::Local | ValueOrigin::Filter => value.clone(),
            })
        }
        ColumnType::Integer => {
            let number = value
                .as_i64()
                .or_else(|| parse_server_number(value, origin));
            let integer = number.ok_or_else(|| SyncError::InvalidValue {
                table: table_name.to_owned(),
                column: col.name.clone(),
                detail: "expected signed 64-bit integer".to_owned(),
            })?;
            Ok(Value::Number(Number::from(integer)))
        }
        ColumnType::Boolean => {
            let b = value.as_bool().ok_or_else(|| SyncError::InvalidValue {
                table: table_name.to_owned(),
                column: col.name.clone(),
                detail: "expected boolean".to_owned(),
            })?;
            Ok(Value::Bool(b))
        }
        ColumnType::Timestamp => validate_timestamp_value(table_name, col, value, origin),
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

/// Reads a number that the server sent as text to keep every digit.
fn parse_server_number<N: FromStr>(value: &Value, origin: ValueOrigin) -> Option<N> {
    match origin {
        ValueOrigin::Server => value.as_str()?.parse().ok(),
        ValueOrigin::Local | ValueOrigin::Filter => None,
    }
}

fn validate_text_value(
    table_name: &str,
    col: &ColumnSpec,
    value: &Value,
    origin: ValueOrigin,
) -> Result<Value, SyncError> {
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
    let is_outside_enum = col
        .enum_values
        .as_ref()
        .is_some_and(|values| !values.iter().any(|value| value == s));
    if origin == ValueOrigin::Local && is_outside_enum {
        return Err(SyncError::InvalidValue {
            table: table_name.to_owned(),
            column: col.name.clone(),
            detail: "value is outside the catalog enum".to_owned(),
        });
    }
    Ok(Value::String(s.to_owned()))
}

fn validate_timestamp_value(
    table_name: &str,
    col: &ColumnSpec,
    value: &Value,
    origin: ValueOrigin,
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
    match origin {
        ValueOrigin::Local | ValueOrigin::Filter if parse_rfc3339_utc_nanos(s).is_none() => {
            return Err(invalid_timestamp(
                "expected RFC 3339 timestamp with timezone offset",
            ));
        }
        ValueOrigin::Server if s.is_empty() => {
            return Err(invalid_timestamp("expected nonempty timestamp string"));
        }
        ValueOrigin::Local | ValueOrigin::Filter | ValueOrigin::Server => {}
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
        ColumnType::Real => Ok(SqlValue::Real(value.as_f64().ok_or_else(|| {
            SyncError::CorruptState {
                detail: format!("expected number for column {}", col.name),
            }
        })?)),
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
                    ColumnType::Integer | ColumnType::Boolean | ColumnType::Real => {
                        return Err(SyncError::CorruptState {
                            detail: format!("unexpected text in {}.{}", table_spec.name, col.name),
                        });
                    }
                }
            }
            ValueRef::Real(number) if col.column_type == ColumnType::Real => Value::Number(
                Number::from_f64(number).ok_or_else(|| SyncError::CorruptState {
                    detail: format!("non-finite number in {}.{}", table_spec.name, col.name),
                })?,
            ),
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
    let normalized = validate_and_normalize_value(table_name, col, value, ValueOrigin::Filter)?;
    encode_sql_value(col, &normalized)
}

pub(crate) fn load_row_by_pk(
    conn: &Connection,
    table_spec: &TableSpec,
    key: Uuid,
) -> Result<Option<Row>, SyncError> {
    let sql = format!(
        "SELECT {} FROM \"{}\" WHERE \"{}\" = ?1",
        quoted_column_list(table_spec),
        table_spec.name,
        table_spec.primary_key
    );
    let mut stmt = conn.prepare_cached(&sql)?;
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

/// Adds a new operation at the end of the line and makes its changes visible,
/// unless a refused operation blocks it.
fn save_operation(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    operation: &mut ValidatedOperation,
    waits_for_file: bool,
) -> Result<SavedOperation, SyncError> {
    ensure_records_are_new(tx, catalog, &operation.changes)?;
    let submitted_at = next_submitted_at(tx)?;
    let (seq, state) = enqueue(tx, catalog, operation, &submitted_at, waits_for_file)?;
    let is_blocked = state == OperationState::Blocked;
    let records = find_changed_records(&operation.changes);
    if is_blocked {
        // It can edit records that reads do not show.
        show_hidden_edits(tx, catalog, &records, seq - 1)?;
    }
    for (change_index, change) in (0..).zip(&mut operation.changes) {
        let table_spec = catalog.require_table(&change.table)?;
        if change.names_whole_record() {
            leave_out_unknown_values(tx, table_spec, change, (seq, change_index))?;
        }
        snapshot_base_row_if_absent(tx, table_spec, change.key)?;
        if change.kind == ChangeKind::Delete {
            // The server compares after the changes before this one, too.
            change.children = digest_children(tx, catalog, table_spec, change.key)?;
        }
        apply_new_change(tx, table_spec, catalog, change, &submitted_at)?;
    }
    if operation
        .changes
        .iter()
        .any(ValidatedChange::names_whole_record)
    {
        operation.write_request(catalog)?;
        store_request(tx, seq, &operation.request_bytes)?;
    }
    let rows = load_rows_for_changes(tx, catalog, &operation.changes)?;
    if is_blocked {
        show_remaining_edits(tx, catalog, &records)?;
    }
    Ok(SavedOperation { seq, state, rows })
}

/// Leaves out of a change what this computer cannot know about the record. The
/// server would take the difference for a change by somebody else.
///
/// An own edit that the last pull did not bring can change the values that the
/// server computes. A record that was created here shows the time of this
/// computer where the server sets its own. `place` is the operation and the
/// position of the change in it.
fn leave_out_unknown_values(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    change: &mut ValidatedChange,
    place: (i64, i64),
) -> Result<(), SyncError> {
    let base_row = load_base_row(tx, table_spec, change.key)?;
    let is_created_here = matches!(base_row, BaseRow::Missing);
    if !is_created_here && !has_earlier_edit(tx, change, place)? {
        return Ok(());
    }
    let is_known = |col: &ColumnSpec| {
        let has_server_time = col.default_value == Some(ColumnDefault::SubmittedAt);
        col.write_policy != ColumnWritePolicy::ReadOnly && !(is_created_here && has_server_time)
    };
    change
        .from
        .retain(|name, _| table_spec.column(name).is_some_and(is_known));
    Ok(())
}

/// Returns whether the line holds an edit of the same record before this place. A
/// base row does not tell, because a blocked edit takes its own one first.
fn has_earlier_edit(
    tx: &Transaction<'_>,
    change: &ValidatedChange,
    (seq, change_index): (i64, i64),
) -> Result<bool, SyncError> {
    let mut statement = tx.prepare_cached(
        "SELECT EXISTS (
           SELECT 1 FROM operation_keys k JOIN operations o ON o.seq = k.operation_seq
           WHERE k.table_name = ?1 AND k.row_key = ?2 AND o.state <> 'refused'
             AND (k.operation_seq, k.change_index) < (?3, ?4))",
    )?;
    let params = (&change.table, change.key.to_string(), seq, change_index);
    Ok(statement.query_row(params, |row| row.get(0))?)
}

/// Refuses an operation that creates a record which reads show, or creates one
/// twice.
fn ensure_records_are_new(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    changes: &[ValidatedChange],
) -> Result<(), SyncError> {
    let mut created = BTreeSet::new();
    for change in changes {
        if change.kind != ChangeKind::Insert {
            continue;
        }
        let table_spec = catalog.require_table(&change.table)?;
        let is_repeated = !created.insert((&change.table, change.key));
        if is_repeated || load_row_by_pk(tx, table_spec, change.key)?.is_some() {
            return Err(SyncError::RowAlreadyExists {
                table: change.table.clone(),
                key: change.key,
            });
        }
    }
    Ok(())
}

/// Applies a change of an operation that is being saved. The records it creates
/// were checked by [`ensure_records_are_new`].
fn apply_new_change(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    catalog: &Catalog,
    change: &ValidatedChange,
    submitted_at: &str,
) -> Result<(), SyncError> {
    if change.kind != ChangeKind::Insert && load_row_by_pk(tx, table_spec, change.key)?.is_none() {
        return Err(SyncError::RowNotFound {
            table: table_spec.name.clone(),
            key: change.key,
        });
    }
    apply_overlay_change(
        tx,
        table_spec,
        catalog,
        change.key,
        change.kind,
        &change.data,
        submitted_at,
    )
}

fn apply_overlay_change(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    catalog: &Catalog,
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
                let row = build_local_insert_row(table_spec, catalog, key, data, submitted_at);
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
        // Its child rows stay until the next pull, which brings their removal.
        ChangeKind::Delete => delete_row(tx, table_spec, key),
    }
}

pub(crate) fn build_local_insert_row(
    table_spec: &TableSpec,
    catalog: &Catalog,
    key: Uuid,
    data: &Row,
    submitted_at: &str,
) -> Row {
    let mut row = Row::new();
    for col in &table_spec.columns {
        let value = if col.name == table_spec.primary_key {
            Value::String(key.to_string())
        } else if table_spec.workspace_column.as_deref() == Some(col.name.as_str()) {
            catalog
                .workspace_id
                .map_or(Value::Null, |id| Value::String(id.to_string()))
        } else if let Some(provided) = data.get(&col.name) {
            provided.clone()
        } else {
            match &col.default_value {
                Some(ColumnDefault::Literal(default_val)) => default_val.clone(),
                Some(ColumnDefault::SubmittedAt) => Value::String(submitted_at.to_owned()),
                Some(ColumnDefault::PersonId) => Value::String(catalog.person_id.to_string()),
                Some(ColumnDefault::GeneratedUuid) => Value::String(key.to_string()),
                None => Value::Null,
            }
        };
        row.insert(col.name.clone(), value);
    }
    row
}

pub(crate) fn insert_full_row(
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
    tx.prepare_cached(&sql)?.execute(params_from_iter(params))?;
    Ok(())
}

pub(crate) fn delete_row(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    key: Uuid,
) -> Result<(), SyncError> {
    tx.prepare_cached(&format!(
        "DELETE FROM \"{}\" WHERE \"{}\" = ?1",
        table_spec.name, table_spec.primary_key
    ))?
    .execute([key.to_string()])?;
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
    match load_base_row(tx, table_spec, key)? {
        BaseRow::Present(row) => insert_full_row(tx, table_spec, &row),
        BaseRow::Missing => delete_row(tx, table_spec, key),
        BaseRow::Unedited => Ok(()),
    }
}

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

fn load_rows_for_changes(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    changes: &[ValidatedChange],
) -> Result<Vec<Row>, SyncError> {
    let mut rows = Vec::with_capacity(changes.len());
    for change in changes {
        let table_spec = catalog.require_table(&change.table)?;
        if let Some(row) = load_row_by_pk(tx, table_spec, change.key)? {
            rows.push(row);
        }
    }
    Ok(rows)
}

fn is_removed(conn: &Connection) -> Result<bool, SyncError> {
    Ok(
        conn.query_row("SELECT removed FROM state WHERE id = 1", [], |row| {
            row.get(0)
        })?,
    )
}

fn ensure_not_removed(conn: &Connection) -> Result<(), SyncError> {
    if is_removed(conn)? {
        return Err(SyncError::StoreRemoved);
    }
    Ok(())
}

pub(crate) fn is_downloaded(conn: &Connection) -> Result<bool, SyncError> {
    Ok(conn.query_row(
        "SELECT last_pull_complete FROM state WHERE id = 1",
        [],
        |row| row.get(0),
    )?)
}

fn read_state_change_seq(tx: &Transaction<'_>) -> Result<u64, SyncError> {
    let seq: i64 = tx.query_row("SELECT change_seq FROM state WHERE id = 1", [], |r| {
        r.get(0)
    })?;
    u64::try_from(seq).map_err(|_| SyncError::CorruptState {
        detail: format!("negative change_seq: {seq}"),
    })
}

pub(crate) fn bump_state_change_seq(tx: &Transaction<'_>) -> Result<u64, SyncError> {
    tx.execute(
        "UPDATE state SET change_seq = change_seq + 1 WHERE id = 1",
        [],
    )?;
    read_state_change_seq(tx)
}

#[cfg(test)]
mod tests {
    use std::time::Instant;

    use rusqlite::ffi;
    use serde_json::json;
    use tempfile::TempDir;
    use uuid::Uuid;

    use super::{
        Catalog, Change, ColumnSpec, ColumnType, ColumnWritePolicy, Core, Operation,
        OperationState, Row, SyncError, TableScope, TableSpec,
    };
    use crate::ports::PauseReason;
    use crate::send::{claim, retry_now, settle};

    fn minimal_catalog() -> Catalog {
        Catalog::new(
            Uuid::new_v4(),
            Uuid::new_v4(),
            vec![TableSpec {
                name: "items".to_owned(),
                primary_key: "id".to_owned(),
                workspace_column: Some("workspace_id".to_owned()),
                scope: TableScope::Workspace {
                    column: "workspace_id".to_owned(),
                },
                deletable: false,
                change_time_column: None,
                writable: true,
                foreign_keys: Vec::new(),
                columns: vec![
                    ColumnSpec {
                        enum_values: None,
                        name: "id".to_owned(),
                        column_type: ColumnType::Uuid,
                        nullable: false,
                        write_policy: ColumnWritePolicy::InsertOptional,
                        default_value: None,
                    },
                    ColumnSpec {
                        enum_values: None,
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

    /// How a connection stores data: journal mode, `synchronous`, `fullfsync`,
    /// `foreign_keys` and `busy_timeout`.
    fn connection_settings(core: &Core) -> (String, [i64; 4]) {
        let journal_mode = core
            .conn
            .pragma_query_value(None, "journal_mode", |row| row.get(0))
            .expect("query journal_mode");
        let names = ["synchronous", "fullfsync", "foreign_keys", "busy_timeout"];
        let values = names.map(|name| {
            core.conn
                .pragma_query_value(None, name, |row| row.get(0))
                .expect("query a setting")
        });
        (journal_mode, values)
    }

    #[test]
    fn open_enables_wal_full_synchronous_fullfsync_foreign_keys_and_busy_timeout() {
        let dir = TempDir::new().expect("create tempdir");
        let db_path = dir.path().join("workspace.sqlite");
        let core = Core::open(&db_path, minimal_catalog()).expect("open core");
        assert_eq!(
            connection_settings(&core),
            ("wal".to_owned(), [2, 1, 1, 5_000])
        );
    }

    #[cfg(feature = "simulation")]
    #[test]
    fn opening_without_flushing_changes_only_synchronous_and_fullfsync() {
        let dir = TempDir::new().expect("create tempdir");
        let db_path = dir.path().join("workspace.sqlite");
        let core = Core::open_without_flushing(&db_path, minimal_catalog()).expect("open core");
        assert_eq!(
            connection_settings(&core),
            ("wal".to_owned(), [0, 0, 1, 5_000])
        );
    }

    /// A new store with one saved edit.
    fn core_with_one_edit(dir: &TempDir) -> (Core, Uuid) {
        let catalog = minimal_catalog();
        let mut core = Core::open(&dir.path().join("data.sqlite"), catalog).expect("open core");
        let operation_id = Uuid::new_v4();
        core.submit(create_items(&core, operation_id, 1))
            .expect("save");
        (core, operation_id)
    }

    fn create_items(core: &Core, operation_id: Uuid, count: usize) -> Operation {
        let create = || Change::insert("items", Uuid::new_v4(), Row::new());
        let changes = std::iter::repeat_with(create).take(count).collect();
        Operation::new(operation_id, core.catalog.workspace_id, changes)
    }

    /// Leaves room for this many pages of data more than the store has now.
    fn limit_disk(core: &Core, num_free_pages: i64) {
        let num_pages: i64 = core
            .conn
            .pragma_query_value(None, "page_count", |row| row.get(0))
            .expect("query page_count");
        let limit = num_pages + num_free_pages;
        core.conn
            .pragma_update_and_check(None, "max_page_count", limit, |_| Ok(()))
            .expect("limit the size of the store");
    }

    /// Tries to send the next edit on a disk without room to record the attempt.
    fn claim_on_a_full_disk(core: &mut Core) {
        core.conn
            .execute_batch(
                "CREATE TABLE progress (data BLOB);
                 CREATE TRIGGER grow AFTER UPDATE ON operations
                 BEGIN INSERT INTO progress VALUES (zeroblob(100000)); END",
            )
            .expect("make every attempt grow the store");
        limit_disk(core, 0);
        let result = claim(core, Instant::now());
        assert!(
            matches!(result, Err(SyncError::StorageFull(_))),
            "{result:?}"
        );
        assert_eq!(pause(core), Some(PauseReason::NoSpace));
    }

    fn pause(core: &Core) -> Option<PauseReason> {
        core.status().expect("status").pause
    }

    #[test]
    fn a_full_disk_pauses_the_line_until_an_attempt_can_be_recorded_again() {
        let dir = TempDir::new().expect("create tempdir");
        let (mut core, operation_id) = core_with_one_edit(&dir);
        // The reason needs pages that the full disk does not have.
        let refusal = json!({"operationId": operation_id, "status": "refused",
            "reason": "x".repeat(100_000)});
        let refusal = refusal.to_string().into_bytes();

        let attempt = claim(&mut core, Instant::now()).expect("claim");
        let attempt = attempt.expect("an edit to send");
        let bytes = attempt.request_bytes().to_vec();
        limit_disk(&core, 0);
        let result = settle(&mut core, attempt, Ok(refusal.clone()), Instant::now());
        assert!(
            matches!(result, Err(SyncError::StorageFull(_))),
            "{result:?}"
        );
        assert_eq!(pause(&core), Some(PauseReason::NoSpace));

        limit_disk(&core, 1000);
        retry_now(&mut core);
        let attempt = claim(&mut core, Instant::now()).expect("claim");
        let attempt = attempt.expect("the same edit");
        assert_eq!(attempt.request_bytes(), bytes);
        assert_eq!(pause(&core), None);
        settle(&mut core, attempt, Ok(refusal), Instant::now()).expect("store the refusal");
        let operations = core.operations().expect("operations");
        assert_eq!(operations[0].state, OperationState::Refused);
    }

    #[test]
    fn undoing_the_edit_that_a_full_disk_kept_from_being_sent_ends_the_pause() {
        let dir = TempDir::new().expect("create tempdir");
        let (mut core, operation_id) = core_with_one_edit(&dir);
        claim_on_a_full_disk(&mut core);

        core.undo(operation_id, &[]).expect("undo");

        assert_eq!(pause(&core), None);
    }

    #[test]
    fn only_a_save_that_stores_something_ends_the_pause_for_a_full_disk() {
        let dir = TempDir::new().expect("create tempdir");
        let (mut core, _) = core_with_one_edit(&dir);
        let saved = create_items(&core, Uuid::new_v4(), 1);
        core.submit(saved.clone()).expect("save");
        claim_on_a_full_disk(&mut core);

        core.submit(saved).expect("repeat the save");
        assert_eq!(pause(&core), Some(PauseReason::NoSpace));

        limit_disk(&core, 1000);
        core.submit(create_items(&core, Uuid::new_v4(), 1))
            .expect("save");
        assert_eq!(pause(&core), None);
    }

    #[test]
    fn an_outdated_app_stays_paused_after_a_full_disk_has_space_again() {
        let dir = TempDir::new().expect("create tempdir");
        let (mut core, operation_id) = core_with_one_edit(&dir);
        let outdated = json!({"operationId": operation_id, "status": "update_required"});
        let outdated = Ok(outdated.to_string().into_bytes());
        let attempt = claim(&mut core, Instant::now()).expect("claim");
        let attempt = attempt.expect("an edit to send");
        settle(&mut core, attempt, outdated, Instant::now()).expect_err("the app is outdated");
        retry_now(&mut core);
        claim_on_a_full_disk(&mut core);

        limit_disk(&core, 1000);
        let attempt = claim(&mut core, Instant::now()).expect("claim");

        assert!(attempt.is_some(), "the line asks the server again");
        assert_eq!(pause(&core), Some(PauseReason::UpdateRequired));
    }

    #[test]
    fn a_save_on_a_full_disk_stores_nothing_and_earlier_edits_can_be_sent() {
        let dir = TempDir::new().expect("create tempdir");
        let (mut core, operation_id) = core_with_one_edit(&dir);
        let before = core.operations().expect("operations");
        let change_seq = core.change_seq();
        limit_disk(&core, 0);

        let result = core.submit(create_items(&core, Uuid::new_v4(), 1000));

        assert!(
            matches!(result, Err(SyncError::StorageFull(_))),
            "{result:?}"
        );
        assert_eq!(core.operations().expect("operations"), before);
        assert_eq!(core.change_seq(), change_seq);
        let num_items: i64 = core
            .conn
            .query_row("SELECT count(*) FROM items", [], |row| row.get(0))
            .expect("count the items");
        assert_eq!(num_items, 1);

        let attempt = claim(&mut core, Instant::now()).expect("claim");
        let reply = json!({"operationId": operation_id, "status": "accepted"});
        let reply = Ok(reply.to_string().into_bytes());
        settle(
            &mut core,
            attempt.expect("the earlier edit"),
            reply,
            Instant::now(),
        )
        .expect("settle");
        let operations = core.operations().expect("operations");
        assert_eq!(operations[0].state, OperationState::Accepted);
    }

    #[test]
    fn only_a_full_disk_and_a_damaged_file_have_their_own_storage_errors() {
        let error = |code| {
            let error = ffi::Error::new(code);
            SyncError::from(rusqlite::Error::SqliteFailure(error, None))
        };
        assert!(matches!(error(ffi::SQLITE_FULL), SyncError::StorageFull(_)));
        for damaged in [
            ffi::SQLITE_CORRUPT,
            ffi::SQLITE_CORRUPT_INDEX,
            ffi::SQLITE_NOTADB,
        ] {
            assert!(matches!(error(damaged), SyncError::StorageDamaged(_)));
        }
        for other in [ffi::SQLITE_BUSY, ffi::SQLITE_IOERR, ffi::SQLITE_READONLY] {
            assert!(matches!(error(other), SyncError::Storage(_)));
        }
    }
}

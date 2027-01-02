//! Reads the operations of the queue as they are stored.

use rusqlite::{Connection, OptionalExtension, Params};
use serde::Serialize;
use serde::de::{DeserializeOwned, IgnoredAny};
use uuid::Uuid;

use super::queue::SELECT_OPERATIONS;
use super::{OperationRecord, OperationState, SyncError, WireApplyRequest};

/// Decodes the stored request of an operation, which was valid when it was saved.
pub(crate) fn decode_request<Data: DeserializeOwned>(
    seq: i64,
    request_bytes: &[u8],
) -> Result<WireApplyRequest<'static, Data>, SyncError> {
    // The serde message can repeat saved values, so only its place is kept.
    serde_json::from_slice(request_bytes).map_err(|error| SyncError::CorruptState {
        detail: format!(
            "operation {seq} has no readable request ({:?} at line {}, column {})",
            error.classify(),
            error.line(),
            error.column()
        ),
    })
}

/// Encodes a request with its names in a fixed order, so that the same request has
/// the same bytes.
pub(crate) fn encode_request(
    request: &WireApplyRequest<impl Serialize>,
) -> Result<Vec<u8>, SyncError> {
    Ok(serde_json::to_vec(&serde_json::to_value(request)?)?)
}

/// Loads the operation that a condition on [`SELECT_OPERATIONS`] selects.
pub(super) fn find_operation(
    conn: &Connection,
    condition: &str,
    params: impl Params,
) -> Result<Option<OperationRecord>, SyncError> {
    conn.query_row(
        &format!("{SELECT_OPERATIONS} WHERE {condition}"),
        params,
        |row| Ok(decode_operation_record(row)),
    )
    .optional()?
    .transpose()
}

/// Loads the operation with this ID, if the queue holds it.
pub(super) fn load_operation_by_id(
    conn: &Connection,
    operation_id: Uuid,
) -> Result<Option<OperationRecord>, SyncError> {
    find_operation(conn, "o.operation_id = ?1", [operation_id.to_string()])
}

/// Decodes a row of [`SELECT_OPERATIONS`]. Failures in a row are not stored, so
/// `has_repeated_failures` is `false` here.
pub(super) fn decode_operation_record(
    row: &rusqlite::Row<'_>,
) -> Result<OperationRecord, SyncError> {
    let stored_operation_id: String = row.get(1)?;
    let stored_workspace_id: Option<String> = row.get(2)?;
    let stored_state: String = row.get(3)?;
    let blocked_by: Option<String> = row.get(9)?;
    let missing: String = row.get(12)?;

    Ok(OperationRecord {
        seq: row.get(0)?,
        operation_id: parse_stored_id(&stored_operation_id)?,
        workspace_id: stored_workspace_id
            .as_deref()
            .map(parse_stored_id)
            .transpose()?,
        state: OperationState::parse(&stored_state)?,
        request_bytes: row.get(4)?,
        attempts: row.get(5)?,
        last_error: row.get(6)?,
        refusal_reason: row.get(7)?,
        refused_change: row.get(8)?,
        refusal_message: row.get(10)?,
        refusal_hint: row.get(11)?,
        missing: serde_json::from_str(&missing)?,
        blocked_by: blocked_by.as_deref().map(parse_stored_id).transpose()?,
        has_repeated_failures: false,
    })
}

/// Decodes an ID of the queue, which was valid when it was stored.
pub(super) fn parse_stored_id(raw: &str) -> Result<Uuid, SyncError> {
    Uuid::parse_str(raw).map_err(|_| SyncError::CorruptState {
        detail: "the queue holds an invalid ID".to_owned(),
    })
}

/// Fails if the stored bytes are not the request of this operation. Sending them
/// could not settle it.
pub(super) fn ensure_readable(operation: &OperationRecord) -> Result<(), SyncError> {
    let request = decode_request::<IgnoredAny>(operation.seq, &operation.request_bytes)?;
    if request.operation_id == operation.operation_id.to_string() {
        return Ok(());
    }
    Err(SyncError::CorruptState {
        detail: format!("operation {} holds the request of another", operation.seq),
    })
}

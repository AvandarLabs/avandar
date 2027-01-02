//! How the host describes saved operations and their failures to a page.

use serde::Serialize;
use sync_core::{DeliveryError, MissingRecord, OperationRecord, OperationState, SyncError};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OperationRecordPayload {
    seq: i64,
    operation_id: String,
    workspace_id: Option<String>,
    state: OperationState,
    outcome: &'static str,
    request_bytes: Vec<u8>,
    attempts: i64,
    last_error: Option<String>,
    refusal_reason: Option<String>,
    refused_change: Option<u32>,
    refusal_message: Option<String>,
    refusal_hint: Option<String>,
    missing: Vec<MissingRecord>,
    blocked_by: Option<String>,
    has_repeated_failures: bool,
}

pub const fn outcome_for_state(state: OperationState) -> &'static str {
    match state {
        OperationState::Waiting => "queued_local",
        OperationState::Sending => "unconfirmed_send",
        OperationState::Accepted => "confirmed_pending_pull",
        OperationState::Refused => "refused",
        OperationState::Blocked => "blocked",
    }
}

pub const fn safe_sync_error_detail(err: &SyncError) -> &'static str {
    match err {
        SyncError::InvalidCatalog { .. } => "invalid catalog",
        SyncError::IdentityMismatch { .. } => "database identity mismatch",
        SyncError::CorruptState { .. } => "corrupt local state",
        SyncError::InvalidUuid { .. } => "invalid UUID value",
        SyncError::WorkspaceMismatch { .. } => "operation workspace mismatch",
        SyncError::EmptyChanges => "operation must include at least one change",
        SyncError::EmptyUpdate => "update must include at least one writable column",
        SyncError::UnknownTable { .. } => "unknown catalog table",
        SyncError::TableNotWritable { .. } => "table is not writable",
        SyncError::TableNotDeletable { .. } => "table does not allow deletes",
        SyncError::UnknownColumn { .. } => "unknown catalog column",
        SyncError::ColumnNotWritable { .. } => "column is not writable",
        SyncError::MissingRequiredColumn { .. } => "missing required column",
        SyncError::InvalidValue { .. } => "invalid column value",
        SyncError::KeyMismatch { .. } => "change key mismatch",
        SyncError::RowAlreadyExists { .. } => "target row already exists",
        SyncError::RowNotFound { .. } => "target row not found",
        SyncError::OperationIdReused { .. } => "operation ID reused with different request payload",
        SyncError::DependentsChanged => "the edits that depend on this one have changed",
        SyncError::NotUndoable => "edit is not waiting to be sent",
        SyncError::NotRefused => "edit was not refused",
        SyncError::CorrectionMismatch => "correction changes other records than the refused edit",
        SyncError::UnknownOperationInFlight { .. } => {
            "cannot pull while an operation has an unconfirmed delivery outcome"
        }
        SyncError::NotDownloaded => "workspace data is not downloaded yet",
        SyncError::StoreRemoved => "workspace was removed from this computer",
        SyncError::UnsentEdits { .. } => "edits have not reached the server",
        SyncError::UpdateRequired => "server requires a newer version of the app",
        SyncError::TableBusy { .. } => "a table changed too often to finish the pull",
        SyncError::RequestTooLarge => "pull request exceeds the size limit",
        SyncError::SendSuperseded => "send attempt is no longer open",
        SyncError::PullSuperseded => "pull was replaced by a newer one",
        SyncError::IncompletePull { .. } => "incomplete pull response",
        SyncError::Delivery(DeliveryError::NeverSent { .. }) => "upstream stored nothing",
        SyncError::Delivery(DeliveryError::Unknown { .. }) => "upstream delivery outcome unknown",
        SyncError::InvalidResponse { .. } => "invalid server response",
        SyncError::StorageFull(_) => "no space left to store data",
        SyncError::StorageDamaged(_) => "stored data is damaged",
        SyncError::Storage(_) => "local storage error",
        SyncError::Json(_) => "JSON encoding error",
    }
}

impl From<OperationRecord> for OperationRecordPayload {
    fn from(record: OperationRecord) -> Self {
        Self {
            seq: record.seq,
            operation_id: record.operation_id.to_string(),
            workspace_id: record.workspace_id.map(|id| id.to_string()),
            state: record.state,
            outcome: outcome_for_state(record.state),
            request_bytes: record.request_bytes,
            attempts: record.attempts,
            last_error: record.last_error,
            refusal_reason: record.refusal_reason,
            refused_change: record.refused_change,
            refusal_message: record.refusal_message,
            refusal_hint: record.refusal_hint,
            missing: record.missing,
            blocked_by: record.blocked_by.map(|id| id.to_string()),
            has_repeated_failures: record.has_repeated_failures,
        }
    }
}

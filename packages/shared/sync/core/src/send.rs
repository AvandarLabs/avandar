//! Ordered single-operation sender using stored immutable wire bytes.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::ports::{DeliveryError, Route, Transport};
use crate::store::{Core, Row, SyncError};

/// Settlement status returned by the remote apply endpoint.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ApplyStatus {
    /// Operation was committed on the server.
    Accepted,
    /// Operation was deterministically refused and rolled back on the server.
    Refused,
}

/// Wire response returned by the remote apply route.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplyResponse {
    /// Settled operation UUID string.
    pub operation_id: String,
    /// Acceptance or refusal status.
    pub status: ApplyStatus,
    /// Machine-readable refusal reason when refused.
    #[serde(default)]
    pub reason: Option<String>,
    /// Current readable rows keyed by table name when accepted.
    #[serde(default)]
    pub rows: Option<BTreeMap<String, Vec<Row>>>,
}

/// Sends one in-flight (`sending`) or next `waiting` operation using its stored immutable
/// request bytes.
///
/// Any operation in `sending` state (unknown prior delivery) is always retried with its
/// exact stored bytes before any later waiting operation is sent. Accepted operations remain
/// recorded until retired by the following successful pull; refused operations revert their
/// visible rows from `base_rows` while keeping the refusal record intact.
///
/// # Errors
///
/// Returns [`SyncError`] on transport delivery failure, malformed or mismatched server
/// responses, or local `SQLite` storage failure.
pub fn send_next(core: &mut Core, transport: &dyn Transport) -> Result<(), SyncError> {
    let Some(claimed) = core.claim_next_for_send()? else {
        return Ok(());
    };

    let response_bytes = match transport.request(Route::Apply, &claimed.record.request_bytes) {
        Ok(bytes) => bytes,
        Err(DeliveryError::NeverSent { detail }) => {
            core.record_never_sent(claimed.record.seq, claimed.was_already_sending, &detail)?;
            return Err(SyncError::Delivery(DeliveryError::NeverSent { detail }));
        }
        Err(DeliveryError::Unknown { detail }) => {
            core.record_unknown_delivery(claimed.record.seq, &detail)?;
            return Err(SyncError::Delivery(DeliveryError::Unknown { detail }));
        }
    };

    let response: ApplyResponse = match serde_json::from_slice(&response_bytes) {
        Ok(parsed) => parsed,
        Err(err) => {
            let detail = format!(
                "malformed apply response ({:?} at line {}, column {})",
                err.classify(),
                err.line(),
                err.column(),
            );
            core.record_unknown_delivery(claimed.record.seq, &detail)?;
            return Err(SyncError::InvalidResponse { detail });
        }
    };

    let Ok(response_op_id) = Uuid::parse_str(&response.operation_id) else {
        let detail = "invalid operationId in apply response".to_owned();
        core.record_unknown_delivery(claimed.record.seq, &detail)?;
        return Err(SyncError::InvalidResponse { detail });
    };

    if response_op_id != claimed.record.operation_id {
        let detail = format!(
            "apply response operationId mismatch: expected {}, got {response_op_id}",
            claimed.record.operation_id
        );
        core.record_unknown_delivery(claimed.record.seq, &detail)?;
        return Err(SyncError::InvalidResponse { detail });
    }

    match response.status {
        ApplyStatus::Accepted => core.mark_operation_accepted(claimed.record.seq),
        ApplyStatus::Refused => {
            let reason = response.reason.as_deref().unwrap_or("refused");
            core.settle_operation_refused(claimed.record.seq, claimed.record.operation_id, reason)
        }
    }
}

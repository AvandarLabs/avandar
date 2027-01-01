//! Sends saved edits one at a time and settles each attempt once.
//!
//! [`claim`] records that an edit is being sent and hands out its bytes, and
//! [`settle`] records what the reply means. A host can therefore release the
//! core while the server answers. It must settle every attempt it claims, also
//! after an error, because the line waits for it.

use std::collections::BTreeMap;
use std::time::Instant;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::conflicts::{MissingReason, MissingRecord};
use crate::ports::{DeliveryError, Route, Transport};
use crate::store::{ClaimedOperation, Core, Row, SyncError};

pub(crate) mod scheduler;

/// Settlement status returned by the remote apply endpoint.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ApplyStatus {
    /// Operation was committed on the server.
    Accepted,
    /// Operation was deterministically refused and rolled back on the server.
    Refused,
    /// The server no longer accepts this contract. It stored nothing.
    UpdateRequired,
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
    /// Position of the refused change in the operation, from 0, if the server
    /// names one.
    #[serde(default)]
    pub change: Option<u32>,
    /// Every record of the operation that the server did not find for this
    /// person, when it refused the operation for one of them.
    #[serde(default)]
    pub missing: Vec<MissingRecord>,
    /// Message of the database rule that refused the operation. Only the first
    /// answer has it.
    #[serde(default)]
    pub message: Option<String>,
    /// Hint of that rule.
    #[serde(default)]
    pub hint: Option<String>,
    /// Current readable rows keyed by table name when accepted.
    #[serde(default)]
    pub rows: Option<BTreeMap<String, Vec<Row>>>,
}

/// One edit on its way to the server. It owns its bytes, so no core borrow is
/// held while the server answers.
///
/// It cannot be cloned, because each attempt is settled once.
#[derive(Debug)]
pub struct SendAttempt {
    /// Fresh for every attempt and kept only in the memory of the core that
    /// claimed it. A reply for an earlier process or attempt never matches.
    id: Uuid,
    operation: ClaimedOperation,
}

impl SendAttempt {
    /// Exact bytes to send on [`Route::Apply`]. A repeat sends the same ones.
    #[must_use]
    pub fn request_bytes(&self) -> &[u8] {
        &self.operation.request_bytes
    }

    /// ID of the operation being sent.
    #[must_use]
    pub const fn operation_id(&self) -> Uuid {
        self.operation.operation_id
    }
}

/// What a reply, or its absence, says about one attempt.
#[derive(Debug)]
pub(crate) enum Outcome {
    Accepted,
    Refused(Refusal),
    /// This attempt stored nothing on the server.
    NothingStored(SyncError),
    /// The server may have stored the edit.
    Unknown(SyncError),
}

/// What the server says about an operation that it refused.
#[derive(Debug)]
pub(crate) struct Refusal {
    pub(crate) reason: String,
    pub(crate) change: Option<u32>,
    pub(crate) missing: Vec<MissingRecord>,
    pub(crate) message: Option<String>,
    pub(crate) hint: Option<String>,
}

impl Refusal {
    fn from_reply(reply: ApplyResponse) -> Self {
        let reason = reply.reason.unwrap_or_else(|| "refused".to_owned());
        let mut missing = reply.missing;
        if missing.is_empty() {
            // The reason is the answer about the refused change.
            let reason = match reason.as_str() {
                "deleted" => Some(MissingReason::Deleted),
                "unavailable" => Some(MissingReason::Unavailable),
                _ => None,
            };
            let named = reply.change.zip(reason);
            missing.extend(named.map(|(change, reason)| MissingRecord { change, reason }));
        }
        Self {
            reason,
            change: reply.change,
            missing,
            message: reply.message,
            hint: reply.hint,
        }
    }
}

impl Outcome {
    fn from_result(operation_id: Uuid, result: Result<Vec<u8>, DeliveryError>) -> Self {
        match result {
            Ok(bytes) => Self::parse(operation_id, &bytes).unwrap_or_else(Self::Unknown),
            Err(error @ DeliveryError::NeverSent { .. }) => Self::NothingStored(error.into()),
            Err(error @ DeliveryError::Unknown { .. }) => Self::Unknown(error.into()),
        }
    }

    fn parse(operation_id: Uuid, bytes: &[u8]) -> Result<Self, SyncError> {
        let reply: ApplyResponse =
            serde_json::from_slice(bytes).map_err(|err| SyncError::InvalidResponse {
                detail: format!(
                    "malformed apply response ({:?} at line {}, column {})",
                    err.classify(),
                    err.line(),
                    err.column(),
                ),
            })?;
        let replied_id =
            Uuid::parse_str(&reply.operation_id).map_err(|_| SyncError::InvalidResponse {
                detail: "invalid operationId in apply response".to_owned(),
            })?;
        if replied_id != operation_id {
            return Err(SyncError::InvalidResponse {
                detail: format!(
                    "apply response operationId mismatch: expected {operation_id}, got {replied_id}"
                ),
            });
        }
        Ok(match reply.status {
            ApplyStatus::Accepted => Self::Accepted,
            ApplyStatus::Refused => Self::Refused(Refusal::from_reply(reply)),
            ApplyStatus::UpdateRequired => Self::NothingStored(SyncError::UpdateRequired),
        })
    }
}

/// Claims the next edit to send, or returns `None` if none may be sent now.
///
/// An edit whose delivery is unknown is always repeated before any other. None
/// may be sent while an earlier attempt of this core is not settled, or during
/// the wait after a failure.
///
/// # Errors
///
/// Returns [`SyncError::StoreRemoved`] if the workspace was removed, or another
/// [`SyncError`] if storage fails. Nothing may be sent then.
pub fn claim(core: &mut Core, now: Instant) -> Result<Option<SendAttempt>, SyncError> {
    core.ensure_in_use()?;
    if !core.send_line.finish_wait(now) {
        return Ok(None);
    }
    let claimed = core
        .claim_next_operation()
        .inspect_err(|error| core.send_line.note_full_disk(error))?;
    Ok(claimed.map(|operation| SendAttempt {
        id: core.send_line.start_attempt(),
        operation,
    }))
}

/// Records the result of an attempt.
///
/// An accepted edit stays visible until a pull contains it. A refused one keeps
/// its reason, and the rows show the server's version again. If the attempt
/// stored nothing, the edit waits for its next turn. If that is not certain, or
/// was not for an earlier attempt, the same bytes must be sent again before
/// anything else.
///
/// # Errors
///
/// Returns [`SyncError::SendSuperseded`] and changes nothing if the attempt is
/// not the open one of this core, or [`SyncError::StoreRemoved`] if the
/// workspace was removed meanwhile. Returns the failure of an edit that the
/// server neither accepted nor refused: [`SyncError::Delivery`],
/// [`SyncError::InvalidResponse`] or [`SyncError::UpdateRequired`]. If the
/// result cannot be stored, the same bytes are sent again. The attempt is over
/// in every case, so an error never keeps the line waiting for it.
pub fn settle(
    core: &mut Core,
    attempt: SendAttempt,
    result: Result<Vec<u8>, DeliveryError>,
    now: Instant,
) -> Result<(), SyncError> {
    let SendAttempt { id, operation } = attempt;
    // First, so that no later failure can keep the line waiting.
    let is_open = core.send_line.end_attempt(id);
    core.ensure_in_use()?;
    if !is_open {
        return Err(SyncError::SendSuperseded);
    }

    let outcome = Outcome::from_result(operation.operation_id, result);
    let stored = core.settle_operation(&operation, &outcome);
    if let Err(error @ (SyncError::StoreRemoved | SyncError::SendSuperseded)) = stored {
        return Err(error);
    }
    let failure = match outcome {
        Outcome::Accepted | Outcome::Refused(_) => {
            // Even if the store could not record the reply.
            core.send_line.note_accepted_version();
            None
        }
        Outcome::NothingStored(error) | Outcome::Unknown(error) => Some(error),
    };
    let line = &mut core.send_line;
    match (stored, failure) {
        (Ok(()), None) => {
            line.reset();
            Ok(())
        }
        (Ok(()), Some(error)) => {
            line.postpone(operation.seq, &error, now);
            Err(error)
        }
        (Err(error), failure) => {
            // What the server did decides the wait, not the failed write.
            line.postpone(operation.seq, failure.as_ref().unwrap_or(&error), now);
            line.note_full_disk(&error);
            Err(error)
        }
    }
}

/// Returns when the wait after a failure ends, or `None` if nothing delays the
/// next edit.
///
/// The time can be in the past until the next [`claim`].
#[must_use]
pub const fn next_send_at(core: &Core) -> Option<Instant> {
    core.send_line.wait_until()
}

/// Ends the wait after a failure, for example when the connection returns. A
/// longer time that the server asked for still applies.
pub const fn retry_now(core: &mut Core) {
    core.send_line.skip_wait();
}

/// Sends the next edit while holding the core for the whole exchange. It skips
/// the wait after an earlier failure, but not a longer one that the server asked
/// for.
///
/// Use it only where nothing else needs the core, such as in tests. Other hosts
/// call [`claim`] and [`settle`] around their own requests.
///
/// # Errors
///
/// Returns the [`SyncError`] of [`claim`] or [`settle`].
pub fn send_next(core: &mut Core, transport: &dyn Transport) -> Result<(), SyncError> {
    retry_now(core);
    let Some(attempt) = claim(core, Instant::now())? else {
        return Ok(());
    };
    let result = transport.request(Route::Apply, attempt.request_bytes());
    settle(core, attempt, result, Instant::now())
}

//! What the reply to an attempt does to the queue.

use std::collections::BTreeSet;

use rusqlite::Transaction;

use super::{ClaimedOperation, record_change};
use crate::conflicts::{Readers, keep_deleted_records, withdraw_values};
use crate::ports::DeliveryError;
use crate::send::{Outcome, Refusal};
use crate::store::dependencies::{find_dependents, load_changed_records};
use crate::store::overlay::show_remaining_edits;
use crate::store::{Catalog, ChangeEvent, Core, OperationState, SyncError, drop_unused_base_rows};

impl Core {
    /// Stores the outcome of an attempt, unless the operation is not the one
    /// being sent any more.
    pub(crate) fn settle_operation(
        &mut self,
        operation: &ClaimedOperation,
        outcome: &Outcome,
    ) -> Result<(), SyncError> {
        let (state, last_error) = settled_state(outcome, operation.is_repeat);
        let refusal = match outcome {
            Outcome::Refused(refusal) => Some(refusal),
            Outcome::Accepted | Outcome::NothingStored(_) | Outcome::Unknown(_) => None,
        };

        let (tx, catalog) = self.write_transaction()?;
        let num_settled = tx.execute(
            "UPDATE operations
             SET state = ?1, last_error = ?2, refusal_reason = ?3, refused_change = ?4,
                 refusal_message = ?5, refusal_hint = ?6
             WHERE seq = ?7 AND operation_id = ?8 AND state = 'sending'",
            (
                state.as_str(),
                last_error,
                refusal.map(|refusal| &refusal.reason),
                refusal.and_then(|refusal| refusal.change),
                refusal.and_then(|refusal| refusal.message.as_ref()),
                refusal.and_then(|refusal| refusal.hint.as_ref()),
                operation.seq,
                operation.operation_id.to_string(),
            ),
        )?;
        if num_settled == 0 {
            return Err(SyncError::SendSuperseded);
        }
        let event = refusal
            .map(|refusal| refuse(&tx, catalog, operation.seq, refusal))
            .transpose()?;
        tx.commit()?;
        self.publish_change(event);
        Ok(())
    }
}

/// Decides in which state an outcome leaves an operation, and what to note about
/// a failed attempt. `is_repeat` says that an earlier attempt may have reached the
/// server.
fn settled_state(outcome: &Outcome, is_repeat: bool) -> (OperationState, Option<String>) {
    match outcome {
        Outcome::Accepted => (OperationState::Accepted, None),
        Outcome::Refused(_) => (OperationState::Refused, None),
        Outcome::NothingStored(error) if !is_repeat => {
            (OperationState::Waiting, Some(error_detail(error)))
        }
        Outcome::NothingStored(error) | Outcome::Unknown(error) => {
            (OperationState::Sending, Some(error_detail(error)))
        }
    }
}

/// Records which records of a refused operation are missing and what a copy of them
/// needs, then takes the operation off the visible rows.
fn refuse(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    seq: i64,
    refusal: &Refusal,
) -> Result<ChangeEvent, SyncError> {
    for missing in &refusal.missing {
        tx.execute(
            "UPDATE operation_keys SET missing_reason = ?1
             WHERE operation_seq = ?2 AND change_index = ?3",
            (missing.reason.as_str(), seq, missing.change),
        )?;
    }
    // First, because afterwards the last version of a deleted record is gone.
    keep_deleted_records(tx, catalog, seq)?;
    revert_refused(tx, catalog, seq)
}

/// Takes the changes of a refused operation, and of all that depend on it, off
/// the visible rows. Edits that stay there start from the values before these.
fn revert_refused(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    refused_seq: i64,
) -> Result<ChangeEvent, SyncError> {
    let mut hidden = load_changed_records(tx, refused_seq)?;
    let mut blocked_seqs = Vec::new();
    for seq in find_dependents(tx, catalog, &BTreeSet::from([refused_seq]))? {
        let num_blocked = tx.execute(
            "UPDATE operations
             SET state = 'blocked', blocked_by_seq = ?1, last_error = NULL
             WHERE seq = ?2 AND state = 'waiting'",
            [refused_seq, seq],
        )?;
        if num_blocked > 0 {
            blocked_seqs.push(seq);
            hidden.extend(load_changed_records(tx, seq)?);
        }
    }
    for seq in blocked_seqs.into_iter().rev() {
        withdraw_values(tx, seq, Readers::Shown, &BTreeSet::new())?;
    }
    withdraw_values(tx, refused_seq, Readers::All, &BTreeSet::new())?;
    show_remaining_edits(tx, catalog, &hidden)?;
    drop_unused_base_rows(tx)?;
    record_change(tx, &hidden)
}

/// Describes a failed attempt for the operation record.
fn error_detail(error: &SyncError) -> String {
    match error {
        SyncError::Delivery(
            DeliveryError::NeverSent { detail, .. } | DeliveryError::Unknown { detail, .. },
        )
        | SyncError::InvalidResponse { detail } => detail.clone(),
        other => other.to_string(),
    }
}

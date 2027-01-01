//! The ordered queue of saved operations and what each reply does to it.

use std::collections::BTreeSet;

use rusqlite::{Connection, OptionalExtension, Params, Transaction};
use uuid::Uuid;

use super::dependencies::{
    find_blocker, find_dependents, find_references, load_changed_records, load_used_records,
};
use super::overlay::show_remaining_edits;
use super::stored::{decode_operation_record, ensure_readable, find_operation, parse_stored_id};
use super::{
    Catalog, ChangeEvent, Core, OperationRecord, OperationState, SyncError, ValidatedChange,
    ValidatedOperation, bump_state_change_seq, is_downloaded,
};
use crate::conflicts::{Readers, withdraw_values};
use crate::ports::{DeliveryError, HostStatus};
use crate::send::Outcome;

/// Every operation with the ID of the refused one that blocks it.
pub(super) const SELECT_OPERATIONS: &str = "
    SELECT o.seq, o.operation_id, o.workspace_id, o.state, o.request_bytes, o.attempts,
           o.last_error, o.refusal_reason, o.refused_change, blocker.operation_id
    FROM operations o
    LEFT JOIN operations blocker ON blocker.seq = o.blocked_by_seq";

/// A record, named as the queue stores it.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) struct RecordKey {
    pub(crate) table: String,
    pub(crate) key: String,
}

/// An operation whose state in the store is `sending`. [`claim_next_operation`]
/// returns it, and [`settle_operation`] takes it back with the outcome.
///
/// [`claim_next_operation`]: Core::claim_next_operation
/// [`settle_operation`]: Core::settle_operation
#[derive(Debug)]
pub struct ClaimedOperation {
    pub(crate) seq: i64,
    pub(crate) operation_id: Uuid,
    pub(crate) request_bytes: Vec<u8>,
    /// Whether an earlier attempt may have reached the server.
    pub(crate) is_repeat: bool,
}

impl Core {
    /// Lists all persisted operations in local queue order.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::StoreRemoved`] if the workspace was removed, or
    /// another [`SyncError`] if reading persisted operations fails.
    pub fn operations(&self) -> Result<Vec<OperationRecord>, SyncError> {
        self.ensure_in_use()?;
        let mut stmt = self
            .conn
            .prepare(&format!("{SELECT_OPERATIONS} ORDER BY o.seq"))?;
        let mut operations = Vec::new();
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let mut record = decode_operation_record(row)?;
            record.has_repeated_failures = self.send_line.has_repeated_failures(record.seq);
            operations.push(record);
        }
        Ok(operations)
    }

    /// Returns the immutable wire bytes of the next operation to send (`sending` or `waiting`).
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::StoreRemoved`] if the workspace was removed, or
    /// another [`SyncError`] if reading persisted operations fails.
    pub fn next_pending_bytes(&self) -> Result<Option<Vec<u8>>, SyncError> {
        self.ensure_in_use()?;
        let next_operation = load_next_operation(&self.conn)?;
        Ok(next_operation.map(|operation| operation.request_bytes))
    }

    /// Returns a summary of queue counts and pull status.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::StoreRemoved`] if the workspace was removed, or
    /// another [`SyncError`] if reading persisted state fails.
    pub fn status(&self) -> Result<HostStatus, SyncError> {
        let operations = self.operations()?;
        let mut waiting_count = 0usize;
        let mut sending_count = 0usize;
        let mut accepted_count = 0usize;
        let mut refused_count = 0usize;
        let mut blocked_count = 0usize;

        for operation in operations {
            match operation.state {
                OperationState::Waiting => waiting_count += 1,
                OperationState::Sending => sending_count += 1,
                OperationState::Accepted => accepted_count += 1,
                OperationState::Refused => refused_count += 1,
                OperationState::Blocked => blocked_count += 1,
            }
        }

        Ok(HostStatus {
            waiting_count,
            sending_count,
            accepted_count,
            refused_count,
            blocked_count,
            change_seq: self.change_seq,
            last_pull_complete: is_downloaded(&self.conn)?,
            pause: self.send_line.pause(),
        })
    }

    /// Ends the wait of an operation from [`Core::submit_waiting_for_file`]. Does
    /// nothing if it waits for no file any more, for example because it was
    /// undone.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::StoreRemoved`] if the workspace was removed, or
    /// another [`SyncError`] if storage fails.
    pub fn file_ready(&mut self, id: Uuid) -> Result<(), SyncError> {
        let (tx, _) = self.write_transaction()?;
        tx.execute(
            "UPDATE operations SET waits_for_file = 0 WHERE operation_id = ?1",
            [id.to_string()],
        )?;
        tx.commit()?;
        Ok(())
    }

    /// Records that the next operation is being sent, before any byte leaves.
    pub(crate) fn claim_next_operation(&mut self) -> Result<Option<ClaimedOperation>, SyncError> {
        let (tx, _) = self.write_transaction()?;
        let Some(next_operation) = load_next_operation(&tx)? else {
            return Ok(None);
        };
        ensure_readable(&next_operation)?;
        tx.execute(
            "UPDATE operations
             SET state = 'sending', attempts = attempts + 1, last_error = NULL
             WHERE seq = ?1",
            [next_operation.seq],
        )?;
        tx.commit()?;
        Ok(Some(ClaimedOperation {
            seq: next_operation.seq,
            operation_id: next_operation.operation_id,
            request_bytes: next_operation.request_bytes,
            is_repeat: next_operation.state == OperationState::Sending,
        }))
    }

    /// Stores the outcome of an attempt, unless the operation is not the one
    /// being sent any more.
    pub(crate) fn settle_operation(
        &mut self,
        operation: &ClaimedOperation,
        outcome: &Outcome,
    ) -> Result<(), SyncError> {
        let SettledColumns {
            state,
            last_error,
            reason,
            change,
        } = settled_columns(outcome, operation.is_repeat);

        let (tx, catalog) = self.write_transaction()?;
        let num_settled = tx.execute(
            "UPDATE operations
             SET state = ?1, last_error = ?2, refusal_reason = ?3, refused_change = ?4
             WHERE seq = ?5 AND operation_id = ?6 AND state = 'sending'",
            (
                state.as_str(),
                last_error,
                reason,
                change,
                operation.seq,
                operation.operation_id.to_string(),
            ),
        )?;
        if num_settled == 0 {
            return Err(SyncError::SendSuperseded);
        }
        let event = if state == OperationState::Refused {
            Some(revert_refused(&tx, catalog, operation.seq)?)
        } else {
            None
        };
        tx.commit()?;
        self.publish_change(event);
        Ok(())
    }
}

/// What the queue stores about an operation after an attempt.
struct SettledColumns<'a> {
    state: OperationState,
    last_error: Option<String>,
    reason: Option<&'a String>,
    change: Option<u32>,
}

/// Decides what an outcome leaves of an operation. `is_repeat` says that an
/// earlier attempt may have reached the server.
fn settled_columns(outcome: &Outcome, is_repeat: bool) -> SettledColumns<'_> {
    let (state, last_error, reason, change) = match outcome {
        Outcome::Accepted => (OperationState::Accepted, None, None, None),
        Outcome::Refused { reason, change } => {
            (OperationState::Refused, None, Some(reason), *change)
        }
        Outcome::NothingStored(error) if !is_repeat => {
            let detail = error_detail(error);
            (OperationState::Waiting, Some(detail), None, None)
        }
        Outcome::NothingStored(error) | Outcome::Unknown(error) => {
            let detail = error_detail(error);
            (OperationState::Sending, Some(detail), None, None)
        }
    };
    SettledColumns {
        state,
        last_error,
        reason,
        change,
    }
}

/// Adds an operation at the end of the line and returns its place and state.
pub(super) fn enqueue(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    operation: &ValidatedOperation,
    submitted_at: &str,
    waits_for_file: bool,
) -> Result<(i64, OperationState), SyncError> {
    let references = find_references(catalog, &operation.changes);
    let blocked_by_seq = find_blocker(tx, catalog, &operation.changes, &references)?;
    let state = if blocked_by_seq.is_some() {
        OperationState::Blocked
    } else {
        OperationState::Waiting
    };
    tx.execute(
        "INSERT INTO operations
           (operation_id, workspace_id, state, request_bytes, submitted_at, blocked_by_seq,
            waits_for_file)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        (
            operation.operation_id.to_string(),
            catalog.workspace_id.map(|id| id.to_string()),
            state.as_str(),
            operation.request_bytes.as_slice(),
            submitted_at,
            blocked_by_seq,
            waits_for_file,
        ),
    )?;
    let seq = tx.last_insert_rowid();

    insert_operation_keys(tx, seq, &operation.changes)?;
    insert_operation_references(tx, seq, &references)?;
    Ok((seq, state))
}

/// Records which rows an operation changes, in the order of its changes.
fn insert_operation_keys(
    tx: &Transaction<'_>,
    seq: i64,
    changes: &[ValidatedChange],
) -> Result<(), SyncError> {
    for (idx, change) in changes.iter().enumerate() {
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
    }
    Ok(())
}

/// Records which rows the new values of an operation refer to.
fn insert_operation_references(
    tx: &Transaction<'_>,
    seq: i64,
    references: &BTreeSet<RecordKey>,
) -> Result<(), SyncError> {
    for record in references {
        tx.execute(
            "INSERT INTO operation_references (operation_seq, table_name, row_key)
             VALUES (?1, ?2, ?3)",
            (seq, &record.table, &record.key),
        )?;
    }
    Ok(())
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
    record_change(tx, &hidden)
}

/// Numbers a change of these records, so that it can be announced.
pub(super) fn record_change(
    tx: &Transaction<'_>,
    records: &BTreeSet<RecordKey>,
) -> Result<ChangeEvent, SyncError> {
    let tables: BTreeSet<_> = records.iter().map(|record| record.table.clone()).collect();
    Ok(ChangeEvent {
        seq: bump_state_change_seq(tx)?,
        tables: tables.into_iter().collect(),
    })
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

/// Loads the operation to send next. One with an unknown delivery goes first,
/// because its bytes must be repeated before anything else happens.
///
/// An operation that waits for a file lets the later ones pass, except those
/// that use a record that it changes, and those that use a record of these.
fn load_next_operation(conn: &Connection) -> Result<Option<OperationRecord>, SyncError> {
    let unknown = find_operation(conn, "o.state = 'sending' ORDER BY o.seq LIMIT 1", [])?;
    if unknown.is_some() {
        return Ok(unknown);
    }
    let mut waiting = conn.prepare_cached(
        "SELECT seq, waits_for_file FROM operations WHERE state = 'waiting' ORDER BY seq",
    )?;
    let mut rows = waiting.query([])?;
    let mut held = BTreeSet::new();
    while let Some(row) = rows.next()? {
        let (seq, waits_for_file): (i64, bool) = (row.get(0)?, row.get(1)?);
        let is_held =
            waits_for_file || !held.is_empty() && !load_used_records(conn, seq)?.is_disjoint(&held);
        if !is_held {
            return find_operation(conn, "o.seq = ?1", [seq]);
        }
        held.extend(load_changed_records(conn, seq)?);
    }
    Ok(None)
}

/// Returns whether an operation waits to be sent or for the server's answer.
pub(super) fn has_unsettled_operation(conn: &Connection) -> Result<bool, SyncError> {
    let sql = "SELECT EXISTS (SELECT 1 FROM operations WHERE state IN ('waiting', 'sending'))";
    Ok(conn.query_row(sql, [], |row| row.get(0))?)
}

/// Later operations that the server cannot have.
pub(super) fn load_later_unsent_seqs(
    conn: &Connection,
    after_seq: i64,
) -> Result<Vec<i64>, SyncError> {
    load_seqs(
        conn,
        "SELECT seq FROM operations
         WHERE seq > ?1 AND state IN ('waiting', 'blocked') ORDER BY seq",
        [after_seq],
    )
}

/// Loads the places in the line that a query selects.
pub(super) fn load_seqs(
    conn: &Connection,
    sql: &str,
    params: impl Params,
) -> Result<Vec<i64>, SyncError> {
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map(params, |row| row.get(0))?;
    rows.collect::<Result<_, _>>().map_err(SyncError::from)
}

/// Returns the ID of the operation that has no answer yet, if any.
pub fn in_flight_operation_id(conn: &Connection) -> Result<Option<Uuid>, SyncError> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT operation_id FROM operations WHERE state = 'sending' ORDER BY seq ASC LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?;
    raw.as_deref().map(parse_stored_id).transpose()
}

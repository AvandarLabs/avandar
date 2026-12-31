//! The ordered queue of saved operations and what each reply does to it.

use std::collections::BTreeSet;

use rusqlite::{Connection, OptionalExtension, Transaction};
use serde_json::Value;
use uuid::Uuid;

use super::{
    Catalog, ChangeEvent, Core, OperationRecord, OperationState, Row, SyncError, TableSpec,
    ValidatedChange, ValidatedOperation, bump_state_change_seq, is_downloaded,
    load_rows_for_changes, parse_uuid, replay_edits, replay_operations,
    restore_visible_row_from_base, snapshot_base_row_if_absent,
};
use crate::ports::{DeliveryError, HostStatus};
use crate::send::Outcome;

/// Every operation with the ID of the refused one that blocks it.
const SELECT_OPERATIONS: &str = "
    SELECT o.seq, o.operation_id, o.workspace_id, o.state, o.request_bytes, o.attempts,
           o.last_error, o.refusal_reason, o.refused_change, blocker.operation_id
    FROM operations o
    LEFT JOIN operations blocker ON blocker.seq = o.blocked_by_seq";

/// Table name and key of a record, as the queue stores them.
type RecordKey = (String, String);

/// Request bytes and submission time of a saved operation.
pub(super) type SavedEdit = (Vec<u8>, String);

/// An operation whose state in the store is `sending`.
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
        let mut out = Vec::new();
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let mut record = decode_operation_record(row)?;
            record.has_repeated_failures = self.send_line.has_repeated_failures(record.seq);
            out.push(record);
        }
        Ok(out)
    }

    /// Returns the immutable wire bytes of the next operation to send (`sending` or `waiting`).
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::StoreRemoved`] if the workspace was removed, or
    /// another [`SyncError`] if reading persisted operations fails.
    pub fn next_pending_bytes(&self) -> Result<Option<Vec<u8>>, SyncError> {
        self.ensure_in_use()?;
        let next = load_next_operation(&self.conn)?;
        Ok(next.map(|operation| operation.request_bytes))
    }

    /// Returns a summary of queue counts and pull status.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::StoreRemoved`] if the workspace was removed, or
    /// another [`SyncError`] if reading persisted state fails.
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

    /// Records that the next operation is being sent, before any byte leaves.
    pub(crate) fn claim_next_operation(&mut self) -> Result<Option<ClaimedOperation>, SyncError> {
        let (tx, _) = self.write_transaction()?;
        let Some(next) = load_next_operation(&tx)? else {
            return Ok(None);
        };
        tx.execute(
            "UPDATE operations
             SET state = 'sending', attempts = attempts + 1, last_error = NULL
             WHERE seq = ?1",
            [next.seq],
        )?;
        tx.commit()?;
        Ok(Some(ClaimedOperation {
            seq: next.seq,
            operation_id: next.operation_id,
            request_bytes: next.request_bytes,
            is_repeat: next.state == OperationState::Sending,
        }))
    }

    /// Stores the outcome of an attempt, unless the operation is not the one
    /// being sent any more.
    pub(crate) fn settle_operation(
        &mut self,
        operation: &ClaimedOperation,
        outcome: &Outcome,
    ) -> Result<(), SyncError> {
        let (state, last_error, reason, change) = match outcome {
            Outcome::Accepted => (OperationState::Accepted, None, None, None),
            Outcome::Refused { reason, change } => {
                (OperationState::Refused, None, Some(reason), *change)
            }
            Outcome::NothingStored(error) if !operation.is_repeat => {
                let detail = error_detail(error);
                (OperationState::Waiting, Some(detail), None, None)
            }
            Outcome::NothingStored(error) | Outcome::Unknown(error) => {
                let detail = error_detail(error);
                (OperationState::Sending, Some(detail), None, None)
            }
        };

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

/// Adds an operation at the end of the line and returns its place and state.
pub(super) fn enqueue(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    operation: &ValidatedOperation,
    submitted_at: &str,
) -> Result<(i64, OperationState), SyncError> {
    let references = find_references(catalog, &operation.changes);
    let blocked_by_seq = find_blocker(tx, &operation.changes, &references)?;
    let state = if blocked_by_seq.is_some() {
        OperationState::Blocked
    } else {
        OperationState::Waiting
    };
    tx.execute(
        "INSERT INTO operations
           (operation_id, workspace_id, state, request_bytes, submitted_at, blocked_by_seq)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        (
            operation.operation_id.to_string(),
            operation.workspace_id.to_string(),
            state.as_str(),
            operation.request_bytes.as_slice(),
            submitted_at,
            blocked_by_seq,
        ),
    )?;
    let seq = tx.last_insert_rowid();

    for (idx, change) in operation.changes.iter().enumerate() {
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
    for (table_name, row_key) in &references {
        tx.execute(
            "INSERT INTO operation_references (operation_seq, table_name, row_key)
             VALUES (?1, ?2, ?3)",
            (seq, table_name, row_key),
        )?;
    }
    Ok((seq, state))
}

/// Records of this store that the new values refer to.
fn find_references(catalog: &Catalog, changes: &[ValidatedChange]) -> BTreeSet<RecordKey> {
    let mut references = BTreeSet::new();
    for change in changes {
        let Some(table) = catalog.table(&change.table) else {
            continue;
        };
        for (column, target) in catalog.row_references(table) {
            if let Some(key) = change.data.get(column).and_then(Value::as_str) {
                references.insert((target.name.clone(), key.to_owned()));
            }
        }
    }
    references
}

/// Returns the oldest refused operation without which one of these records does
/// not exist.
fn find_blocker(
    tx: &Transaction<'_>,
    changes: &[ValidatedChange],
    references: &BTreeSet<RecordKey>,
) -> Result<Option<i64>, SyncError> {
    let mut statement = tx.prepare(
        "SELECT min(coalesce(o.blocked_by_seq, o.seq))
         FROM operation_keys k
         JOIN operations o ON o.seq = k.operation_seq
         WHERE k.table_name = ?1 AND k.row_key = ?2 AND k.change_kind = 'insert'
           AND o.state IN ('refused', 'blocked')",
    )?;
    let mut blocker: Option<i64> = None;
    let edited = changes
        .iter()
        .map(|change| (change.table.clone(), change.key.to_string()));
    for record in edited.chain(references.iter().cloned()) {
        let found: Option<i64> = statement.query_row(record, |row| row.get(0))?;
        blocker = blocker.into_iter().chain(found).min();
    }
    Ok(blocker)
}

/// Takes the changes of a refused operation, and of all that depend on it, off
/// the visible rows.
fn revert_refused(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    refused_seq: i64,
) -> Result<ChangeEvent, SyncError> {
    let mut hidden = load_changed_records(tx, refused_seq)?;
    for seq in load_dependent_seqs(tx, refused_seq)? {
        tx.execute(
            "UPDATE operations
             SET state = 'blocked', blocked_by_seq = ?1, last_error = NULL
             WHERE seq = ?2",
            [refused_seq, seq],
        )?;
        hidden.extend(load_changed_records(tx, seq)?);
    }
    show_remaining_edits(tx, catalog, &hidden)?;
    let tables: BTreeSet<_> = hidden.into_iter().map(|(table, _)| table).collect();
    Ok(ChangeEvent {
        seq: bump_state_change_seq(tx)?,
        tables: tables.into_iter().collect(),
    })
}

/// Waiting operations, in queue order, that use a record which the given one or
/// another of them creates. An operation can use only what an earlier one
/// created, so one pass finds them all.
fn load_dependent_seqs(tx: &Transaction<'_>, seq: i64) -> Result<Vec<i64>, SyncError> {
    let mut created = load_created_records(tx, seq)?;
    let mut dependents = Vec::new();
    if created.is_empty() {
        return Ok(dependents);
    }
    for later_seq in load_later_waiting_seqs(tx, seq)? {
        if load_used_records(tx, later_seq)?.is_disjoint(&created) {
            continue;
        }
        created.extend(load_created_records(tx, later_seq)?);
        dependents.push(later_seq);
    }
    Ok(dependents)
}

/// Returns the changed rows of a blocked operation as it leaves them. Reads do
/// not show them, before or after this call.
pub(super) fn load_rows_of_blocked(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    changes: &[ValidatedChange],
    seq: i64,
) -> Result<Vec<Row>, SyncError> {
    for change in changes {
        let table_spec = catalog
            .table(&change.table)
            .ok_or_else(|| SyncError::UnknownTable {
                table: change.table.clone(),
            })?;
        show_hidden_edits(tx, catalog, table_spec, change.key, seq)?;
    }
    let rows = load_rows_for_changes(tx, catalog, changes)?;
    show_remaining_edits(tx, catalog, &load_changed_records(tx, seq)?)?;
    Ok(rows)
}

/// Makes a visible row what the edits up to `seq` leave, with those that reads
/// do not show. The caller takes them off again before the commit.
pub(super) fn show_hidden_edits(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    table_spec: &TableSpec,
    key: Uuid,
    seq: i64,
) -> Result<(), SyncError> {
    snapshot_base_row_if_absent(tx, table_spec, key)?;
    restore_visible_row_from_base(tx, table_spec, key)?;
    let edits = load_edits_with_hidden(tx, &table_spec.name, key, seq)?;
    replay_edits(tx, catalog, table_spec, key, &edits)
}

/// Makes each record the server's version with the edits that still cover it.
fn show_remaining_edits(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    records: &BTreeSet<RecordKey>,
) -> Result<(), SyncError> {
    for (table_name, row_key_text) in records {
        let table_spec = catalog
            .table(table_name)
            .ok_or_else(|| SyncError::UnknownTable {
                table: table_name.clone(),
            })?;
        let row_key = parse_uuid("row_key", row_key_text)?;
        restore_visible_row_from_base(tx, table_spec, row_key)?;
        if !replay_operations(tx, catalog, table_spec, row_key)? {
            tx.execute(
                "DELETE FROM base_rows WHERE table_name = ?1 AND row_key = ?2",
                (table_name, row_key_text),
            )?;
        }
    }
    Ok(())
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
fn load_next_operation(conn: &Connection) -> Result<Option<OperationRecord>, SyncError> {
    conn.query_row(
        &format!(
            "{SELECT_OPERATIONS}
             WHERE o.state IN ('sending', 'waiting')
             ORDER BY o.state = 'waiting', o.seq
             LIMIT 1"
        ),
        [],
        |row| Ok(decode_operation_record(row)),
    )
    .optional()?
    .transpose()
}

pub(super) fn load_operation_by_id(
    tx: &Transaction<'_>,
    operation_id: Uuid,
) -> Result<Option<OperationRecord>, SyncError> {
    tx.query_row(
        &format!("{SELECT_OPERATIONS} WHERE o.operation_id = ?1"),
        [operation_id.to_string()],
        |row| Ok(decode_operation_record(row)),
    )
    .optional()?
    .transpose()
}

/// Decodes a row of [`SELECT_OPERATIONS`]. Failures in a row are not stored, so
/// `has_repeated_failures` is `false` here.
fn decode_operation_record(row: &rusqlite::Row<'_>) -> Result<OperationRecord, SyncError> {
    let op_id_str: String = row.get(1)?;
    let ws_id_str: String = row.get(2)?;
    let state_str: String = row.get(3)?;
    let blocked_by: Option<String> = row.get(9)?;

    Ok(OperationRecord {
        seq: row.get(0)?,
        operation_id: parse_uuid("operation_id", &op_id_str)?,
        workspace_id: parse_uuid("workspace_id", &ws_id_str)?,
        state: OperationState::parse(&state_str)?,
        request_bytes: row.get(4)?,
        attempts: row.get(5)?,
        last_error: row.get(6)?,
        refusal_reason: row.get(7)?,
        refused_change: row.get(8)?,
        blocked_by: blocked_by
            .map(|id| parse_uuid("blocked_by", &id))
            .transpose()?,
        has_repeated_failures: false,
    })
}

/// Records that an operation creates or edits.
fn load_changed_records(tx: &Transaction<'_>, seq: i64) -> Result<BTreeSet<RecordKey>, SyncError> {
    load_records(
        tx,
        "SELECT table_name, row_key FROM operation_keys WHERE operation_seq = ?1",
        seq,
    )
}

/// Records that an operation creates.
fn load_created_records(tx: &Transaction<'_>, seq: i64) -> Result<BTreeSet<RecordKey>, SyncError> {
    load_records(
        tx,
        "SELECT table_name, row_key FROM operation_keys
         WHERE operation_seq = ?1 AND change_kind = 'insert'",
        seq,
    )
}

/// Records that an operation creates, edits or refers to.
fn load_used_records(tx: &Transaction<'_>, seq: i64) -> Result<BTreeSet<RecordKey>, SyncError> {
    load_records(
        tx,
        "SELECT table_name, row_key FROM operation_keys WHERE operation_seq = ?1
         UNION
         SELECT table_name, row_key FROM operation_references WHERE operation_seq = ?1",
        seq,
    )
}

fn load_records(
    tx: &Transaction<'_>,
    sql: &str,
    seq: i64,
) -> Result<BTreeSet<RecordKey>, SyncError> {
    let mut stmt = tx.prepare_cached(sql)?;
    let rows = stmt.query_map([seq], |row| Ok((row.get(0)?, row.get(1)?)))?;
    rows.collect::<Result<_, _>>().map_err(SyncError::from)
}

fn load_later_waiting_seqs(tx: &Transaction<'_>, after_seq: i64) -> Result<Vec<i64>, SyncError> {
    let mut stmt = tx.prepare(
        "SELECT seq FROM operations WHERE seq > ?1 AND state = 'waiting' ORDER BY seq ASC",
    )?;
    let rows = stmt.query_map([after_seq], |row| row.get(0))?;
    rows.collect::<Result<_, _>>().map_err(SyncError::from)
}

/// Edits of a row that reads show, in queue order.
pub(super) fn load_active_edits(
    tx: &Transaction<'_>,
    table_name: &str,
    key: Uuid,
) -> Result<Vec<SavedEdit>, SyncError> {
    let mut stmt = tx.prepare(
        "SELECT DISTINCT o.seq, o.request_bytes, o.submitted_at
         FROM operations o
         INNER JOIN operation_keys k ON k.operation_seq = o.seq
         WHERE k.table_name = ?1
           AND k.row_key = ?2
           AND o.state IN ('sending', 'accepted', 'waiting')
         ORDER BY o.seq ASC",
    )?;
    let rows = stmt.query_map((table_name, key.to_string()), |row| {
        Ok((row.get(1)?, row.get(2)?))
    })?;
    rows.collect::<Result<_, _>>().map_err(SyncError::from)
}

/// Edits of a row up to `seq`, in queue order, with the blocked ones and the
/// refused one that creates it. A refused edit of an existing row has no part
/// in what follows it.
fn load_edits_with_hidden(
    tx: &Transaction<'_>,
    table_name: &str,
    key: Uuid,
    seq: i64,
) -> Result<Vec<SavedEdit>, SyncError> {
    let mut stmt = tx.prepare(
        "SELECT DISTINCT o.seq, o.request_bytes, o.submitted_at
         FROM operations o
         INNER JOIN operation_keys k ON k.operation_seq = o.seq
         WHERE k.table_name = ?1
           AND k.row_key = ?2
           AND o.seq <= ?3
           AND (o.state != 'refused' OR k.change_kind = 'insert')
         ORDER BY o.seq ASC",
    )?;
    let rows = stmt.query_map((table_name, key.to_string(), seq), |row| {
        Ok((row.get(1)?, row.get(2)?))
    })?;
    rows.collect::<Result<_, _>>().map_err(SyncError::from)
}

pub fn in_flight_operation_id(conn: &Connection) -> Result<Option<Uuid>, SyncError> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT operation_id FROM operations WHERE state = 'sending' ORDER BY seq ASC LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?;
    raw.map(|id| parse_uuid("operation_id", &id)).transpose()
}

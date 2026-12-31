//! The ordered queue of saved operations and what each reply does to it.

use std::collections::BTreeSet;

use rusqlite::{Connection, OptionalExtension, Transaction};
use uuid::Uuid;

use super::{
    ChangeEvent, Core, OperationRecord, OperationState, SyncError, bump_state_change_seq,
    is_downloaded, parse_uuid, replay_operations, restore_visible_row_from_base,
};
use crate::ports::HostStatus;

pub(crate) struct ClaimedSend {
    pub(crate) record: OperationRecord,
    pub(crate) was_already_sending: bool,
}

impl Core {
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

        Ok(HostStatus {
            waiting_count,
            sending_count,
            accepted_count,
            refused_count,
            blocked_count,
            change_seq: self.change_seq,
            last_pull_complete: is_downloaded(&self.conn)?,
        })
    }

    pub(crate) fn claim_next_for_send(&mut self) -> Result<Option<ClaimedSend>, SyncError> {
        let (tx, _) = self.write_transaction()?;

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
        let (tx, _) = self.write_transaction()?;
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
        let (tx, _) = self.write_transaction()?;
        tx.execute(
            "UPDATE operations SET state = 'sending', last_error = ?1 WHERE seq = ?2",
            (detail, seq),
        )?;
        tx.commit()?;
        Ok(())
    }

    pub(crate) fn mark_operation_accepted(&mut self, seq: i64) -> Result<(), SyncError> {
        let (tx, _) = self.write_transaction()?;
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
        let (tx, catalog) = self.write_transaction()?;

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
            let table_spec = catalog
                .table(table_name)
                .ok_or_else(|| SyncError::UnknownTable {
                    table: table_name.clone(),
                })?;
            let row_key = parse_uuid("row_key", row_key_str)?;

            restore_visible_row_from_base(&tx, table_spec, row_key)?;

            if !replay_operations(&tx, catalog, table_spec, row_key)? {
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
}

pub(super) fn load_operation_by_id(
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
    let rows = stmt.query_map([after_seq], |row| row.get(0))?;
    rows.collect::<Result<_, _>>().map_err(SyncError::from)
}

pub(super) fn load_active_ops_for_key(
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
    let rows = stmt.query_map((table_name, row_key), |row| Ok((row.get(1)?, row.get(2)?)))?;
    rows.collect::<Result<_, _>>().map_err(SyncError::from)
}

pub(crate) fn in_flight_operation_id(conn: &Connection) -> Result<Option<Uuid>, SyncError> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT operation_id FROM operations WHERE state = 'sending' ORDER BY seq ASC LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?;
    raw.map(|id| parse_uuid("operation_id", &id)).transpose()
}

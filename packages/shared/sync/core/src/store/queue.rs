//! The ordered queue of saved operations and what each reply does to it.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::{Connection, OptionalExtension, Params, Transaction};
use serde::de::{DeserializeOwned, IgnoredAny};
use serde_json::Value;
use uuid::Uuid;

use super::{
    BaseRow, Catalog, ChangeEvent, Core, OperationRecord, OperationState, Row, SyncError,
    TableSpec, ValidatedChange, ValidatedOperation, WireApplyRequest, apply_overlay_change,
    bump_state_change_seq, is_downloaded, load_base_row, load_row_by_pk, load_rows_for_changes,
    parse_uuid, restore_visible_row_from_base, snapshot_base_row_if_absent,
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
pub(super) type RecordKey = (String, String);

/// Operations to replay by their place in the line, each with the records whose
/// changes count.
type Edits = BTreeMap<i64, BTreeSet<RecordKey>>;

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
        let Some(next) = load_next_operation(&tx)? else {
            return Ok(None);
        };
        ensure_readable(&next)?;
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

/// Records that the changes create or edit.
pub(super) fn find_changed_records(changes: &[ValidatedChange]) -> BTreeSet<RecordKey> {
    changes
        .iter()
        .map(|change| (change.table.clone(), change.key.to_string()))
        .collect()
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
/// not exist. A record that reads show exists without any refused one.
fn find_blocker(
    tx: &Transaction<'_>,
    catalog: &Catalog,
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
    for record in find_changed_records(changes).union(references) {
        let (table_name, row_key) = record;
        let found: Option<i64> = statement.query_row((table_name, row_key), |row| row.get(0))?;
        if found.is_some() && !is_visible(tx, catalog, record)? {
            blocker = blocker.into_iter().chain(found).min();
        }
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
    for seq in find_dependents(tx, catalog, &BTreeSet::from([refused_seq]))? {
        let num_blocked = tx.execute(
            "UPDATE operations
             SET state = 'blocked', blocked_by_seq = ?1, last_error = NULL
             WHERE seq = ?2 AND state = 'waiting'",
            [refused_seq, seq],
        )?;
        if num_blocked > 0 {
            hidden.extend(load_changed_records(tx, seq)?);
        }
    }
    show_remaining_edits(tx, catalog, &hidden)?;
    record_change(tx, &hidden)
}

/// Returns the later operations that cannot be sent without `roots`, which are
/// not part of the answer.
///
/// An operation depends on another if it uses a record that exists only because
/// of that one, or of an operation that depends on it. It can use only what an
/// earlier one created, so one pass finds them all. Those that the server has
/// answered did not need the roots.
pub(super) fn find_dependents(
    conn: &Connection,
    catalog: &Catalog,
    roots: &BTreeSet<i64>,
) -> Result<BTreeSet<i64>, SyncError> {
    let mut missing = BTreeSet::new();
    for root in roots {
        missing.extend(load_missing_records(conn, catalog, *root)?);
    }
    let mut dependents = BTreeSet::new();
    let later_seqs = match roots.first() {
        Some(first) if !missing.is_empty() => load_later_unsent_seqs(conn, *first)?,
        Some(_) | None => Vec::new(),
    };
    for seq in later_seqs {
        if !roots.contains(&seq) && !load_used_records(conn, seq)?.is_disjoint(&missing) {
            dependents.insert(seq);
            missing.extend(load_missing_records(conn, catalog, seq)?);
        }
    }
    Ok(dependents)
}

/// Numbers a change of these records, so that it can be announced.
pub(super) fn record_change(
    tx: &Transaction<'_>,
    records: &BTreeSet<RecordKey>,
) -> Result<ChangeEvent, SyncError> {
    let tables: BTreeSet<_> = records.iter().map(|(table, _)| table.clone()).collect();
    Ok(ChangeEvent {
        seq: bump_state_change_seq(tx)?,
        tables: tables.into_iter().collect(),
    })
}

/// Returns the changed rows of a blocked operation as it leaves them. Reads do
/// not show them, before or after this call.
pub(super) fn load_rows_of_blocked(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    changes: &[ValidatedChange],
    seq: i64,
) -> Result<Vec<Row>, SyncError> {
    let records = find_changed_records(changes);
    show_hidden_edits(tx, catalog, &records, seq)?;
    let rows = load_rows_for_changes(tx, catalog, changes)?;
    show_remaining_edits(tx, catalog, &records)?;
    Ok(rows)
}

/// Makes visible rows what the edits up to `last_seq` leave, with those that
/// reads do not show. The caller takes these off again before the commit, with
/// [`show_remaining_edits`].
///
/// All blocked edits count, and a refused one only for a record that does not
/// exist without it.
pub(super) fn show_hidden_edits(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    records: &BTreeSet<RecordKey>,
    last_seq: i64,
) -> Result<(), SyncError> {
    let mut edits = Edits::new();
    for record in records {
        let is_visible = is_visible(tx, catalog, record)?;
        let (table_spec, key) = find_table_and_key(catalog, record)?;
        snapshot_base_row_if_absent(tx, table_spec, key)?;
        restore_visible_row_from_base(tx, table_spec, key)?;
        let (table_name, row_key) = record;
        let seqs = load_seqs(
            tx,
            "SELECT DISTINCT o.seq
             FROM operation_keys k
             JOIN operations o ON o.seq = k.operation_seq
             WHERE k.table_name = ?1 AND k.row_key = ?2 AND o.seq <= ?3
               AND (o.state <> 'refused' OR (k.change_kind = 'insert' AND NOT ?4))",
            (table_name, row_key, last_seq, is_visible),
        )?;
        for seq in seqs {
            edits.entry(seq).or_default().insert(record.clone());
        }
    }
    replay_edits(tx, catalog, &edits)
}

/// Makes each record the server's version with the edits that still cover it.
pub(super) fn show_remaining_edits(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    records: &BTreeSet<RecordKey>,
) -> Result<(), SyncError> {
    let mut edits = Edits::new();
    for record in records {
        let (table_spec, key) = find_table_and_key(catalog, record)?;
        restore_visible_row_from_base(tx, table_spec, key)?;
        let seqs = load_active_seqs(tx, record)?;
        if seqs.is_empty() {
            let (table_name, row_key) = record;
            tx.execute(
                "DELETE FROM base_rows WHERE table_name = ?1 AND row_key = ?2",
                (table_name, row_key),
            )?;
        }
        for seq in seqs {
            edits.entry(seq).or_default().insert(record.clone());
        }
    }
    replay_edits(tx, catalog, &edits)
}

/// Applies the edits that still cover a row on top of its visible version.
pub fn replay_operations(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    table_spec: &TableSpec,
    key: Uuid,
) -> Result<(), SyncError> {
    let record = (table_spec.name.clone(), key.to_string());
    let edits = load_active_seqs(tx, &record)?
        .into_iter()
        .map(|seq| (seq, BTreeSet::from([record.clone()])))
        .collect();
    replay_edits(tx, catalog, &edits)
}

/// Applies the changes of saved operations to visible rows, in queue order.
///
/// A request can hold many changes, so each one is read once for all records.
fn replay_edits(tx: &Transaction<'_>, catalog: &Catalog, edits: &Edits) -> Result<(), SyncError> {
    let mut statement =
        tx.prepare_cached("SELECT request_bytes, submitted_at FROM operations WHERE seq = ?1")?;
    for (seq, records) in edits {
        let (request_bytes, submitted_at): (Vec<u8>, String) =
            statement.query_row([seq], |row| Ok((row.get(0)?, row.get(1)?)))?;
        let request = decode_request::<Row>(*seq, &request_bytes)?;
        for change in request.changes {
            let record = (change.table, change.key);
            if !records.contains(&record) {
                continue;
            }
            let (table_spec, key) = find_table_and_key(catalog, &record)?;
            apply_overlay_change(
                tx,
                table_spec,
                catalog,
                key,
                change.kind,
                &change.data,
                &submitted_at,
            )?;
        }
    }
    Ok(())
}

/// Returns whether reads show a record.
fn is_visible(conn: &Connection, catalog: &Catalog, record: &RecordKey) -> Result<bool, SyncError> {
    let (table_spec, key) = find_table_and_key(catalog, record)?;
    Ok(load_row_by_pk(conn, table_spec, key)?.is_some())
}

/// Returns whether the last pull had a record. Without a base row no edit covers
/// it, so reads show the server's version.
fn is_on_server(
    conn: &Connection,
    catalog: &Catalog,
    record: &RecordKey,
) -> Result<bool, SyncError> {
    let (table_spec, key) = find_table_and_key(catalog, record)?;
    match load_base_row(conn, table_spec, key)? {
        BaseRow::Present(_) => Ok(true),
        BaseRow::Missing => Ok(false),
        BaseRow::Unedited => is_visible(conn, catalog, record),
    }
}

fn find_table_and_key<'a>(
    catalog: &'a Catalog,
    (table_name, row_key): &RecordKey,
) -> Result<(&'a TableSpec, Uuid), SyncError> {
    let table_spec = catalog
        .table(table_name)
        .ok_or_else(|| SyncError::UnknownTable {
            table: table_name.clone(),
        })?;
    Ok((table_spec, parse_uuid("row_key", row_key)?))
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

/// Fails if the stored bytes are not the request of this operation. Sending them
/// could not settle it.
fn ensure_readable(operation: &OperationRecord) -> Result<(), SyncError> {
    let request = decode_request::<IgnoredAny>(operation.seq, &operation.request_bytes)?;
    if request.operation_id == operation.operation_id.to_string() {
        return Ok(());
    }
    Err(SyncError::CorruptState {
        detail: format!("operation {} holds the request of another", operation.seq),
    })
}

/// Decodes the stored request of an operation, which was valid when it was saved.
pub(super) fn decode_request<Data: DeserializeOwned>(
    seq: i64,
    request_bytes: &[u8],
) -> Result<WireApplyRequest<Data>, SyncError> {
    serde_json::from_slice(request_bytes).map_err(|_| SyncError::CorruptState {
        detail: format!("operation {seq} has no readable request"),
    })
}

/// Loads the operation that a condition on [`SELECT_OPERATIONS`] selects.
fn find_operation(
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

pub(super) fn load_operation_by_id(
    conn: &Connection,
    operation_id: Uuid,
) -> Result<Option<OperationRecord>, SyncError> {
    find_operation(conn, "o.operation_id = ?1", [operation_id.to_string()])
}

/// Decodes a row of [`SELECT_OPERATIONS`]. Failures in a row are not stored, so
/// `has_repeated_failures` is `false` here.
fn decode_operation_record(row: &rusqlite::Row<'_>) -> Result<OperationRecord, SyncError> {
    let op_id_str: String = row.get(1)?;
    let ws_id_str: Option<String> = row.get(2)?;
    let state_str: String = row.get(3)?;
    let blocked_by: Option<String> = row.get(9)?;

    Ok(OperationRecord {
        seq: row.get(0)?,
        operation_id: parse_stored_id(&op_id_str)?,
        workspace_id: ws_id_str.as_deref().map(parse_stored_id).transpose()?,
        state: OperationState::parse(&state_str)?,
        request_bytes: row.get(4)?,
        attempts: row.get(5)?,
        last_error: row.get(6)?,
        refusal_reason: row.get(7)?,
        refused_change: row.get(8)?,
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

/// Records that an operation creates or edits.
pub(super) fn load_changed_records(
    conn: &Connection,
    seq: i64,
) -> Result<BTreeSet<RecordKey>, SyncError> {
    load_records(
        conn,
        "SELECT table_name, row_key FROM operation_keys WHERE operation_seq = ?1",
        seq,
    )
}

/// Records that do not exist without an operation: it creates them, the server
/// has none, and no other create was accepted or comes first. A create further
/// down the line is sent too late for the edits before it.
fn load_missing_records(
    conn: &Connection,
    catalog: &Catalog,
    seq: i64,
) -> Result<BTreeSet<RecordKey>, SyncError> {
    let created = load_records(
        conn,
        "SELECT k.table_name, k.row_key FROM operation_keys k
         WHERE k.operation_seq = ?1 AND k.change_kind = 'insert'
           AND NOT EXISTS (
             SELECT 1 FROM operation_keys other
             JOIN operations o ON o.seq = other.operation_seq
             WHERE other.table_name = k.table_name AND other.row_key = k.row_key
               AND other.change_kind = 'insert'
               AND (o.state = 'accepted'
                 OR (o.state IN ('sending', 'waiting') AND o.seq < k.operation_seq)))",
        seq,
    )?;
    let mut missing = BTreeSet::new();
    for record in created {
        if !is_on_server(conn, catalog, &record)? {
            missing.insert(record);
        }
    }
    Ok(missing)
}

/// Records that an operation creates, edits or refers to.
fn load_used_records(conn: &Connection, seq: i64) -> Result<BTreeSet<RecordKey>, SyncError> {
    load_records(
        conn,
        "SELECT table_name, row_key FROM operation_keys WHERE operation_seq = ?1
         UNION
         SELECT table_name, row_key FROM operation_references WHERE operation_seq = ?1",
        seq,
    )
}

fn load_records(conn: &Connection, sql: &str, seq: i64) -> Result<BTreeSet<RecordKey>, SyncError> {
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map([seq], |row| Ok((row.get(0)?, row.get(1)?)))?;
    rows.collect::<Result<_, _>>().map_err(SyncError::from)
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

/// Edits of a record that reads show.
fn load_active_seqs(
    tx: &Transaction<'_>,
    (table_name, row_key): &RecordKey,
) -> Result<Vec<i64>, SyncError> {
    load_seqs(
        tx,
        "SELECT DISTINCT o.seq
         FROM operation_keys k
         JOIN operations o ON o.seq = k.operation_seq
         WHERE k.table_name = ?1 AND k.row_key = ?2
           AND o.state IN ('sending', 'accepted', 'waiting')",
        (table_name, row_key),
    )
}

pub(super) fn load_seqs(
    conn: &Connection,
    sql: &str,
    params: impl Params,
) -> Result<Vec<i64>, SyncError> {
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map(params, |row| row.get(0))?;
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
    raw.as_deref().map(parse_stored_id).transpose()
}

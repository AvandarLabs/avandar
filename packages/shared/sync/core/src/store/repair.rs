//! Correcting, discarding and undoing saved edits.
//!
//! Each call takes edits out of the line, puts some of them back at its end and
//! makes the visible rows agree, all in one transaction. An edit keeps its
//! operation ID and bytes when it moves, because the server has never stored it.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::{Connection, Transaction};
use uuid::Uuid;

use super::dependencies::{find_dependents, load_changed_records};
use super::overlay::show_remaining_edits;
use super::queue::{
    enqueue, has_unsettled_operation, load_later_unsent_seqs, load_seqs, record_change,
};
use super::stored::{decode_request, load_operation_by_id, parse_stored_id};
use super::{
    Catalog, ChangeEvent, Core, Operation, OperationState, Row, SyncError, ValidatedChange,
    ValidatedOperation, apply_overlay_change, save_operation, snapshot_base_row_if_absent,
    validate_operation,
};

/// What a person decides about an edit that the server refused.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Resolution {
    /// Sends this operation instead. It needs a new ID and must change the same
    /// records in the same way. The values may be the same too, which is a retry.
    Fix(Operation),
    /// Removes the edit and everything that depends on it.
    Discard {
        /// The answer of [`Core::dependents`] that the person saw.
        dependents: Vec<Uuid>,
    },
}

impl Core {
    /// Returns the edits that cannot be sent without this one, in queue order.
    ///
    /// They use a record that this edit creates, or one that such an edit creates.
    /// The list is empty for an edit that is not in the line any more.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::StoreRemoved`] if the workspace was removed, or
    /// another [`SyncError`] if reading persisted operations fails.
    pub fn dependents(&self, id: Uuid) -> Result<Vec<Uuid>, SyncError> {
        self.ensure_in_use()?;
        let Some(operation) = load_operation_by_id(&self.conn, id)? else {
            return Ok(Vec::new());
        };
        let roots = BTreeSet::from([operation.seq]);
        let seqs = find_dependents(&self.conn, &self.catalog, &roots)?;
        load_operation_ids(&self.conn, &seqs)
    }

    /// Removes a waiting edit and everything that depends on it.
    ///
    /// This is possible after failed attempts too, because an edit waits only
    /// while the server cannot have it. A file that the edit waits for is not
    /// touched.
    ///
    /// # Errors
    ///
    /// Changes nothing and returns [`SyncError::NotUndoable`] if the edit is not
    /// waiting, [`SyncError::DependentsChanged`] if `dependents` is not the
    /// current answer of [`Core::dependents`], [`SyncError::StoreRemoved`] if the
    /// workspace was removed, or another [`SyncError`] if storage fails.
    pub fn undo(&mut self, id: Uuid, dependents: &[Uuid]) -> Result<(), SyncError> {
        self.rebuild_line(|tx, catalog| {
            let seq =
                find_seq(tx, id, &[OperationState::Waiting])?.ok_or(SyncError::NotUndoable)?;
            Ok((find_removed(tx, catalog, seq, dependents)?, None))
        })
    }

    /// Corrects or discards an edit that the server refused. An edit that a
    /// refused one blocks can be discarded too.
    ///
    /// A correction is a new save at the end of the line, so it wins over edits
    /// made since the refusal. Everything that depends on the refused edit follows
    /// directly behind it in the old order, and waits again unless another
    /// refused edit still blocks it. If the correction refers to a record that one
    /// of these creates, each needs the other first, so the server refuses the
    /// correction and nothing is lost.
    ///
    /// An edit can also be blocked for a record that a pull has brought since. It
    /// does not depend on the refused edit any more, so it waits again, before a
    /// correction and before the edits that were saved after it. Only a newer edit
    /// that has been sent already stays before it, and in the same column the older
    /// value then wins.
    ///
    /// # Errors
    ///
    /// Changes nothing and returns [`SyncError::NotRefused`] if the edit is in
    /// another state, [`SyncError::StoreRemoved`] if the workspace was removed,
    /// or another [`SyncError`] if storage fails.
    /// A correction returns [`SyncError::CorrectionMismatch`] if it changes other
    /// records, [`SyncError::OperationIdReused`] if its ID is not new, or the
    /// error of [`Core::submit`] that a new save would return. A discard returns
    /// [`SyncError::DependentsChanged`] if the list is not the current answer of
    /// [`Core::dependents`].
    pub fn resolve(&mut self, id: Uuid, resolution: Resolution) -> Result<(), SyncError> {
        self.rebuild_line(|tx, catalog| match resolution {
            Resolution::Fix(correction) => {
                let seq =
                    find_seq(tx, id, &[OperationState::Refused])?.ok_or(SyncError::NotRefused)?;
                let correction = validate_operation(catalog, correction)?;
                ensure_corrects(tx, seq, &correction)?;
                Ok((BTreeSet::from([seq]), Some(correction)))
            }
            Resolution::Discard { dependents } => {
                let states = [OperationState::Refused, OperationState::Blocked];
                let seq = find_seq(tx, id, &states)?.ok_or(SyncError::NotRefused)?;
                Ok((find_removed(tx, catalog, seq, &dependents)?, None))
            }
        })
    }

    /// Removes the operations that `plan` returns from the line and adds the
    /// correction that it returns, if any.
    fn rebuild_line(
        &mut self,
        plan: impl FnOnce(
            &Transaction<'_>,
            &Catalog,
        ) -> Result<(BTreeSet<i64>, Option<ValidatedOperation>), SyncError>,
    ) -> Result<(), SyncError> {
        let (tx, catalog) = self.write_transaction()?;
        let (removed, correction) = plan(&tx, catalog)?;
        let moves = find_moves(&tx, catalog, &removed, correction.is_some())?;
        let (event, new_seqs) =
            replace_operations(&tx, catalog, &removed, &moves, correction.as_ref())?;
        let has_unsettled = has_unsettled_operation(&tx)?;
        tx.commit()?;
        self.send_line.note_free_space();
        self.send_line.forget(&removed, has_unsettled);
        self.send_line.follow_moves(&new_seqs);
        self.publish_change(Some(event));
        Ok(())
    }
}

/// Returns the place of an operation if it is in one of these states.
fn find_seq(
    tx: &Transaction<'_>,
    id: Uuid,
    states: &[OperationState],
) -> Result<Option<i64>, SyncError> {
    let operation = load_operation_by_id(tx, id)?;
    Ok(operation
        .filter(|operation| states.contains(&operation.state))
        .map(|operation| operation.seq))
}

/// Returns an operation with everything that depends on it, if the person saw
/// exactly that list.
fn find_removed(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    seq: i64,
    seen: &[Uuid],
) -> Result<BTreeSet<i64>, SyncError> {
    let mut removed = find_dependents(tx, catalog, &BTreeSet::from([seq]))?;
    if load_operation_ids(tx, &removed)? != seen {
        return Err(SyncError::DependentsChanged);
    }
    removed.insert(seq);
    Ok(removed)
}

fn load_operation_ids(conn: &Connection, seqs: &BTreeSet<i64>) -> Result<Vec<Uuid>, SyncError> {
    let mut statement =
        conn.prepare_cached("SELECT operation_id FROM operations WHERE seq = ?1")?;
    seqs.iter()
        .map(|seq| {
            let id: String = statement.query_row([seq], |row| row.get(0))?;
            parse_stored_id(&id)
        })
        .collect()
}

/// Refuses a correction of other records than the refused operation changed, or
/// with an ID that the line already holds.
fn ensure_corrects(
    tx: &Transaction<'_>,
    refused_seq: i64,
    correction: &ValidatedOperation,
) -> Result<(), SyncError> {
    let operation_id = correction.operation_id;
    if load_operation_by_id(tx, operation_id)?.is_some() {
        return Err(SyncError::OperationIdReused { operation_id });
    }
    let mut statement = tx.prepare(
        "SELECT table_name, row_key, change_kind FROM operation_keys
         WHERE operation_seq = ?1 ORDER BY change_index",
    )?;
    let refused = statement
        .query_map([refused_seq], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?))
        })?
        .collect::<Result<Vec<(String, String, String)>, _>>()?;
    let corrected = correction.changes.iter().map(|change| {
        let kind = change.kind.as_str().to_owned();
        (change.table.clone(), change.key.to_string(), kind)
    });
    if corrected.eq(refused) {
        Ok(())
    } else {
        Err(SyncError::CorrectionMismatch)
    }
}

/// Operations that go to the end of the line when others leave it, each group in
/// its old order.
struct Moves {
    before_correction: BTreeSet<i64>,
    behind_correction: BTreeSet<i64>,
}

/// Returns the operations that must move when `removed` leave the line.
///
/// Those that depend on a corrected one follow the correction. Without one
/// nothing does, because everything that depends on a discarded or undone
/// operation is removed with it.
fn find_moves(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    removed: &BTreeSet<i64>,
    is_correction: bool,
) -> Result<Moves, SyncError> {
    let behind_correction = if is_correction {
        find_dependents(tx, catalog, removed)?
    } else {
        BTreeSet::new()
    };
    let others = removed | &behind_correction;
    // An operation stays blocked when a pull brings the record that it was
    // blocked for, although it depends on the removed ones no longer. It can be
    // sent now, but not from its old place: if a later edit of the same record
    // was sent, the visible row would show that one and the server would end
    // with this one. So it moves, together with every unsent operation after
    // it. They keep their order, so a newer value still wins and each record
    // still comes before the operations that use it.
    let mut released = BTreeSet::new();
    for seq in removed {
        released.extend(load_seqs(
            tx,
            "SELECT seq FROM operations WHERE blocked_by_seq = ?1",
            [seq],
        )?);
    }
    let mut before_correction = BTreeSet::new();
    if let Some(first) = released.difference(&others).next() {
        before_correction.extend(load_later_unsent_seqs(tx, first - 1)?);
        before_correction = &before_correction - &others;
    }
    Ok(Moves {
        before_correction,
        behind_correction,
    })
}

/// Takes operations out of the line, and puts the correction and those that move
/// at its end. Returns the new place of each one that moved by its old one.
///
/// The end is the only place where visible rows and the server agree: edits of
/// the same records can have been accepted in the meantime.
fn replace_operations(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    removed: &BTreeSet<i64>,
    moves: &Moves,
    correction: Option<&ValidatedOperation>,
) -> Result<(ChangeEvent, BTreeMap<i64, i64>), SyncError> {
    let load_moved = |seqs: &BTreeSet<i64>| {
        seqs.iter()
            .map(|seq| Ok((*seq, load_moved_operation(tx, *seq)?)))
            .collect::<Result<Vec<_>, SyncError>>()
    };
    let before_correction = load_moved(&moves.before_correction)?;
    let behind_correction = load_moved(&moves.behind_correction)?;

    let taken_out = &(removed | &moves.before_correction) | &moves.behind_correction;
    let mut records = BTreeSet::new();
    // A blocked operation names an earlier one, so the last goes first.
    for seq in taken_out.iter().rev() {
        records.extend(load_changed_records(tx, *seq)?);
        tx.execute("DELETE FROM operations WHERE seq = ?1", [seq])?;
    }
    show_remaining_edits(tx, catalog, &records)?;

    let mut new_seqs = BTreeMap::new();
    for (seq, operation) in &before_correction {
        new_seqs.insert(*seq, append_moved_operation(tx, catalog, operation)?);
    }
    if let Some(correction) = correction {
        save_operation(tx, catalog, correction, false)?;
    }
    for (seq, operation) in &behind_correction {
        new_seqs.insert(*seq, append_moved_operation(tx, catalog, operation)?);
    }
    Ok((record_change(tx, &records)?, new_seqs))
}

/// An operation on its way to the end of the line.
struct MovedOperation {
    operation: ValidatedOperation,
    submitted_at: String,
    waits_for_file: bool,
    attempts: i64,
    last_error: Option<String>,
}

fn load_moved_operation(tx: &Transaction<'_>, seq: i64) -> Result<MovedOperation, SyncError> {
    let (operation_id, request_bytes, submitted_at, waits_for_file, attempts, last_error) = tx
        .query_row(
            "SELECT operation_id, request_bytes, submitted_at, waits_for_file, attempts,
                    last_error
             FROM operations WHERE seq = ?1",
            [seq],
            |row| {
                let id: String = row.get(0)?;
                let request_bytes: Vec<u8> = row.get(1)?;
                Ok((
                    id,
                    request_bytes,
                    row.get(2)?,
                    row.get(3)?,
                    row.get(4)?,
                    row.get(5)?,
                ))
            },
        )?;
    let request = decode_request::<Row>(seq, &request_bytes)?;
    let changes = request.changes.into_iter().map(|change| {
        Ok(ValidatedChange {
            key: parse_stored_id(&change.key)?,
            table: change.table,
            kind: change.kind,
            data: change.data,
        })
    });
    Ok(MovedOperation {
        operation: ValidatedOperation {
            operation_id: parse_stored_id(&operation_id)?,
            changes: changes.collect::<Result<_, SyncError>>()?,
            request_bytes,
        },
        submitted_at,
        waits_for_file,
        attempts,
        last_error,
    })
}

/// Adds a moved operation at the end of the line and returns its new place. Shows
/// its changes unless a refused operation blocks it. No other edit comes after it,
/// so its changes lie on top of the visible rows. It was validated when it was
/// saved, and the server decides about records that have changed since.
fn append_moved_operation(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    moved: &MovedOperation,
) -> Result<i64, SyncError> {
    let MovedOperation {
        operation,
        submitted_at,
        waits_for_file,
        attempts,
        last_error,
    } = moved;
    let (seq, state) = enqueue(tx, catalog, operation, submitted_at, *waits_for_file)?;
    let is_blocked = state == OperationState::Blocked;
    tx.execute(
        "UPDATE operations SET attempts = ?1, last_error = ?2 WHERE seq = ?3",
        // What holds a blocked operation back is the refused one.
        (attempts, last_error.as_ref().filter(|_| !is_blocked), seq),
    )?;
    if is_blocked {
        return Ok(seq);
    }
    for change in &operation.changes {
        let table_spec = catalog.require_table(&change.table)?;
        snapshot_base_row_if_absent(tx, table_spec, change.key)?;
        apply_overlay_change(
            tx,
            table_spec,
            catalog,
            change.key,
            change.kind,
            &change.data,
            submitted_at,
        )?;
    }
    Ok(seq)
}

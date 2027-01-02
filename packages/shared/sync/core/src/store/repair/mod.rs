//! Correcting, discarding and undoing saved edits.
//!
//! Each call takes edits out of the line, puts some of them back at its end and
//! makes the visible rows agree, all in one transaction. An edit keeps its
//! operation ID and its changes when it moves. Its bytes differ only in the values
//! that it starts from, which the server has never seen.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::{Connection, Transaction};
use uuid::Uuid;

use super::dependencies::find_dependents;
use super::queue::{RecordKey, has_unsettled_operation, record_change};
use super::stored::{load_operation_by_id, parse_stored_id};
use super::{
    Catalog, ChangeEvent, ChangeKind, Core, Operation, OperationState, SavedOperation, SyncError,
    ValidatedChange, ValidatedOperation, build_local_insert_row, drop_unused_base_rows,
    save_operation, validate_operation,
};
use crate::conflicts::{Corrections, NamedValue, Readers, correct_later_edits, withdraw_values};

mod moves;

pub(crate) use moves::release_blocked;
use moves::{
    MovedOperation, Released, append_moved_operations, load_moved_operation, load_moved_operations,
    load_state, take_out,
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
        withdraw_removed_values(&tx, &removed)?;
        let (event, new_seqs) = replace_operations(&tx, catalog, &removed, correction)?;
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

/// Makes the edits that stay start from the values before those that leave the
/// line. A refused one gave its values back when it was refused.
fn withdraw_removed_values(tx: &Transaction<'_>, removed: &BTreeSet<i64>) -> Result<(), SyncError> {
    for seq in removed.iter().rev() {
        match load_state(tx, *seq)? {
            OperationState::Waiting => withdraw_values(tx, *seq, Readers::All, removed)?,
            OperationState::Blocked => withdraw_values(tx, *seq, Readers::Blocked, removed)?,
            OperationState::Refused | OperationState::Sending | OperationState::Accepted => {}
        }
    }
    Ok(())
}

/// Takes operations out of the line, and puts the correction at its end with the
/// ones that depend on the corrected one behind it. Without a correction nothing
/// moves, because everything that depends on a discarded or undone operation is
/// removed with it. Returns the new place of each one that moved by its old one.
///
/// The end is the only place where visible rows and the server agree: edits of
/// the same records can have been accepted in the meantime.
fn replace_operations(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    removed: &BTreeSet<i64>,
    correction: Option<ValidatedOperation>,
) -> Result<(ChangeEvent, BTreeMap<i64, i64>), SyncError> {
    let Some(mut correction) = correction else {
        let records = take_out(tx, catalog, removed.iter().copied())?;
        drop_unused_base_rows(tx)?;
        return Ok((record_change(tx, &records)?, BTreeMap::new()));
    };
    let dependents = find_dependents(tx, catalog, removed)?;
    let corrected = load_moved_operations(tx, removed.iter().copied())?;
    let moved = load_moved_operations(tx, dependents.iter().copied())?;

    let records = take_out(tx, catalog, (removed | &dependents).into_iter())?;
    let SavedOperation { seq, .. } = save_operation(tx, catalog, &mut correction, false)?;
    let Released { new_seqs, .. } = append_moved_operations(tx, catalog, &moved)?;
    for refused in &corrected {
        hand_on_correction(tx, catalog, refused, seq)?;
    }
    Ok((record_change(tx, &records)?, new_seqs))
}

/// Makes the edits behind a correction start from its values. They were made on
/// top of the refused edit, whose created values they still name.
fn hand_on_correction(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    refused: &MovedOperation,
    corrected_seq: i64,
) -> Result<(), SyncError> {
    let corrected = load_moved_operation(tx, corrected_seq)?;
    let created_row = |operation: &MovedOperation, change: &ValidatedChange| {
        let table_spec = catalog.require_table(&change.table)?;
        let submitted_at = &operation.submitted_at;
        let row =
            build_local_insert_row(table_spec, catalog, change.key, &change.data, submitted_at);
        Ok::<_, SyncError>(row)
    };
    let mut corrections = Corrections::default();
    let changes = refused.operation.changes.iter();
    for (old, new) in changes.zip(&corrected.operation.changes) {
        let (named, mut actual) = match new.kind {
            ChangeKind::Insert => (created_row(refused, old)?, created_row(&corrected, new)?),
            ChangeKind::Update => (new.from.clone(), new.data.clone()),
            ChangeKind::Delete => continue,
        };
        let record = RecordKey {
            table: new.table.clone(),
            key: new.key.to_string(),
        };
        for (field, named) in named {
            if let Some(actual) = actual.remove(&field) {
                corrections.add(record.clone(), field, NamedValue { named, actual });
            }
        }
    }
    let skipped = BTreeSet::new();
    correct_later_edits(tx, corrected_seq, corrections, Readers::All, &skipped)
}

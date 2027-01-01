//! Correcting, discarding and undoing saved edits.
//!
//! Each call takes edits out of the line, puts some of them back at its end and
//! makes the visible rows agree, all in one transaction. An edit keeps its
//! operation ID and its changes when it moves. Its bytes differ only in the values
//! that it starts from, which the server has never seen.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::{Connection, Transaction};
use uuid::Uuid;

use super::dependencies::{find_dependents, load_changed_records};
use super::overlay::show_remaining_edits;
use super::queue::{
    RecordKey, enqueue, has_unsettled_operation, load_later_unsent_seqs, record_change,
};
use super::stored::{decode_request, load_operation_by_id, parse_stored_id};
use super::{
    Catalog, ChangeEvent, ChangeKind, Core, Operation, OperationState, Row, SavedOperation,
    SyncError, ValidatedChange, ValidatedOperation, apply_overlay_change, build_local_insert_row,
    drop_unused_base_rows, save_operation, snapshot_base_row_if_absent, validate_operation,
};
use crate::conflicts::{
    Corrections, NamedValue, Readers, correct_later_edits, hand_on_values, withdraw_values,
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

fn load_state(tx: &Transaction<'_>, seq: i64) -> Result<OperationState, SyncError> {
    let state: String = tx.query_row(
        "SELECT state FROM operations WHERE seq = ?1",
        [seq],
        |row| row.get(0),
    )?;
    OperationState::parse(&state)
}

/// What happened to operations that moved to the end of the line.
#[derive(Debug, Default)]
pub(crate) struct Released {
    /// Tables of changes that reads did not show before and show now.
    pub(crate) tables: BTreeSet<String>,
    /// New place of each operation that moved, by its old one.
    pub(crate) new_seqs: BTreeMap<i64, i64>,
}

/// Lets the edits wait again that were blocked for a record which a pull has just
/// brought. One that needs another refused create too stays blocked by that one.
///
/// They cannot be sent from their old places: if a later edit of the same record
/// was sent, the visible row would show that one and the server would end with the
/// earlier one. So the first goes to the end of the line, together with every
/// unsent operation after it. They keep their order, so a newer value still wins
/// and each record still comes before the operations that use it.
pub(crate) fn release_blocked(
    tx: &Transaction<'_>,
    catalog: &Catalog,
) -> Result<Released, SyncError> {
    let Some(first) = find_first_released(tx, catalog)? else {
        return Ok(Released::default());
    };
    let moved = load_moved_operations(tx, load_later_unsent_seqs(tx, first - 1)?)?;
    take_out(tx, catalog, moved.iter().map(|moved| moved.seq))?;
    append_moved_operations(tx, catalog, &moved)
}

/// Returns the first operation that does not depend any more on the refused one
/// that blocks it.
fn find_first_released(tx: &Transaction<'_>, catalog: &Catalog) -> Result<Option<i64>, SyncError> {
    let mut blocked = BTreeMap::<i64, BTreeSet<i64>>::new();
    let mut statement =
        tx.prepare("SELECT blocked_by_seq, seq FROM operations WHERE blocked_by_seq IS NOT NULL")?;
    let mut rows = statement.query([])?;
    while let Some(row) = rows.next()? {
        blocked.entry(row.get(0)?).or_default().insert(row.get(1)?);
    }
    let mut first: Option<i64> = None;
    for (refused, blocked) in blocked {
        let dependents = find_dependents(tx, catalog, &BTreeSet::from([refused]))?;
        first = blocked.difference(&dependents).copied().chain(first).min();
    }
    Ok(first)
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

/// Removes operations, given in queue order, from the store and from the visible
/// rows. Returns the records that they change. Their base rows stay, because
/// operations that move need the last version of a record that is gone.
fn take_out(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    seqs: impl DoubleEndedIterator<Item = i64>,
) -> Result<BTreeSet<RecordKey>, SyncError> {
    let mut records = BTreeSet::new();
    // A blocked operation names an earlier one, so the last goes first.
    for seq in seqs.rev() {
        records.extend(load_changed_records(tx, seq)?);
        tx.execute("DELETE FROM operations WHERE seq = ?1", [seq])?;
    }
    show_remaining_edits(tx, catalog, &records)?;
    Ok(records)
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

/// An operation on its way to the end of the line.
struct MovedOperation {
    seq: i64,
    was_blocked: bool,
    operation: ValidatedOperation,
    submitted_at: String,
    waits_for_file: bool,
    attempts: i64,
    last_error: Option<String>,
}

fn load_moved_operations(
    tx: &Transaction<'_>,
    seqs: impl IntoIterator<Item = i64>,
) -> Result<Vec<MovedOperation>, SyncError> {
    let seqs = seqs.into_iter();
    seqs.map(|seq| load_moved_operation(tx, seq)).collect()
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
            from: change.from,
            only_if_unchanged: change.only_if_unchanged,
            children: change.children,
        })
    });
    Ok(MovedOperation {
        seq,
        was_blocked: load_state(tx, seq)? == OperationState::Blocked,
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

/// Adds moved operations at the end of the line in their order. Edits saved on top
/// of rows that did not show a released one start from its values now.
fn append_moved_operations(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    moved: &[MovedOperation],
) -> Result<Released, SyncError> {
    let mut appended = Released::default();
    let mut were_blocked = BTreeSet::new();
    let mut released = Vec::new();
    for operation in moved {
        let (seq, state) = append_moved_operation(tx, catalog, operation)?;
        appended.new_seqs.insert(operation.seq, seq);
        if !operation.was_blocked {
            continue;
        }
        were_blocked.insert(seq);
        if state == OperationState::Waiting {
            released.push(seq);
            let changes = operation.operation.changes.iter();
            appended
                .tables
                .extend(changes.map(|change| change.table.clone()));
        }
    }
    for seq in released {
        hand_on_values(tx, seq, Readers::Shown, &were_blocked)?;
    }
    Ok(appended)
}

/// Adds a moved operation at the end of the line and returns its new place. Shows
/// its changes unless a refused operation blocks it. No other edit comes after it,
/// so its changes lie on top of the visible rows. It was validated when it was
/// saved, and the server decides about records that have changed since.
fn append_moved_operation(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    moved: &MovedOperation,
) -> Result<(i64, OperationState), SyncError> {
    let MovedOperation {
        operation,
        submitted_at,
        waits_for_file,
        attempts,
        last_error,
        ..
    } = moved;
    let (seq, state) = enqueue(tx, catalog, operation, submitted_at, *waits_for_file)?;
    let is_blocked = state == OperationState::Blocked;
    tx.execute(
        "UPDATE operations SET attempts = ?1, last_error = ?2 WHERE seq = ?3",
        // What holds a blocked operation back is the refused one.
        (attempts, last_error.as_ref().filter(|_| !is_blocked), seq),
    )?;
    if is_blocked {
        return Ok((seq, state));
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
    Ok((seq, state))
}

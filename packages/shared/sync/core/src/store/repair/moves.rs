//! Takes operations out of the line and adds them again at its end.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::Transaction;

use crate::conflicts::{Readers, hand_on_values};
use crate::store::dependencies::{find_dependents, load_changed_records};
use crate::store::overlay::show_remaining_edits;
use crate::store::queue::{RecordKey, enqueue, load_later_unsent_seqs};
use crate::store::stored::{decode_request, parse_stored_id};
use crate::store::{
    Catalog, OperationState, Row, SyncError, ValidatedChange, ValidatedOperation,
    apply_overlay_change, snapshot_base_row_if_absent,
};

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
/// Returns what moved, for the caller to announce and follow.
pub(crate) fn release_blocked(
    tx: &Transaction<'_>,
    catalog: &Catalog,
) -> Result<Released, SyncError> {
    let Some(first) = find_first_released(tx, catalog)? else {
        return Ok(Released::default());
    };
    // Released ones cannot be sent from their old places: if a later edit of the
    // same record was sent, the visible row would show that one and the server
    // would end with the earlier one. So the first goes to the end of the line,
    // together with every unsent operation after it. They keep their order, so a
    // newer value still wins and each record still comes before the operations
    // that use it.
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

/// Removes operations, given in queue order, from the store and from the visible
/// rows. Returns the records that they change. Their base rows stay, because
/// operations that move need the last version of a record that is gone.
pub(super) fn take_out(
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

pub(super) fn load_state(tx: &Transaction<'_>, seq: i64) -> Result<OperationState, SyncError> {
    let state: String = tx.query_row(
        "SELECT state FROM operations WHERE seq = ?1",
        [seq],
        |row| row.get(0),
    )?;
    OperationState::parse(&state)
}

/// An operation on its way to the end of the line.
pub(super) struct MovedOperation {
    pub(super) seq: i64,
    was_blocked: bool,
    pub(super) operation: ValidatedOperation,
    pub(super) submitted_at: String,
    waits_for_file: bool,
    attempts: i64,
    last_error: Option<String>,
}

pub(super) fn load_moved_operations(
    tx: &Transaction<'_>,
    seqs: impl IntoIterator<Item = i64>,
) -> Result<Vec<MovedOperation>, SyncError> {
    let seqs = seqs.into_iter();
    seqs.map(|seq| load_moved_operation(tx, seq)).collect()
}

pub(super) fn load_moved_operation(
    tx: &Transaction<'_>,
    seq: i64,
) -> Result<MovedOperation, SyncError> {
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
    let changes = request.changes.into_iter().map(ValidatedChange::try_from);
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
pub(super) fn append_moved_operations(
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

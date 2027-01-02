//! Adds a new operation at the end of the line.

use std::collections::BTreeSet;

use rusqlite::Transaction;

use super::dependencies::find_changed_records;
use super::overlay::{show_hidden_edits, show_remaining_edits};
use super::queue::enqueue;
use super::{
    BaseRow, Catalog, ChangeKind, ColumnDefault, ColumnSpec, ColumnWritePolicy, OperationState,
    Row, SyncError, TableSpec, ValidatedChange, ValidatedOperation, apply_overlay_change,
    load_base_row, load_row_by_pk, load_rows_for_changes, next_submitted_at,
    snapshot_base_row_if_absent,
};
use crate::conflicts::{digest_children, store_request};

/// What a new save left at the end of the line.
pub(super) struct SavedOperation {
    pub(super) seq: i64,
    pub(super) state: OperationState,
    pub(super) rows: Vec<Row>,
}

/// Adds a new operation at the end of the line and makes its changes visible,
/// unless a refused operation blocks it.
pub(super) fn save_operation(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    operation: &mut ValidatedOperation,
    waits_for_file: bool,
) -> Result<SavedOperation, SyncError> {
    ensure_records_are_new(tx, catalog, &operation.changes)?;
    let submitted_at = next_submitted_at(tx)?;
    let (seq, state) = enqueue(tx, catalog, operation, &submitted_at, waits_for_file)?;
    let is_blocked = state == OperationState::Blocked;
    let records = find_changed_records(&operation.changes);
    if is_blocked {
        // It can edit records that reads do not show.
        show_hidden_edits(tx, catalog, &records, seq - 1)?;
    }
    for (change_index, change) in (0..).zip(&mut operation.changes) {
        let table_spec = catalog.require_table(&change.table)?;
        if change.names_whole_record() {
            leave_out_unknown_values(tx, table_spec, change, (seq, change_index))?;
        }
        snapshot_base_row_if_absent(tx, table_spec, change.key)?;
        if change.kind == ChangeKind::Delete {
            // The server compares after the changes before this one, too.
            change.children = digest_children(tx, catalog, table_spec, change.key)?;
        }
        apply_new_change(tx, table_spec, catalog, change, &submitted_at)?;
    }
    if operation
        .changes
        .iter()
        .any(ValidatedChange::names_whole_record)
    {
        operation.write_request(catalog)?;
        store_request(tx, seq, &operation.request_bytes)?;
    }
    let rows = load_rows_for_changes(tx, catalog, &operation.changes)?;
    if is_blocked {
        show_remaining_edits(tx, catalog, &records)?;
    }
    Ok(SavedOperation { seq, state, rows })
}

/// Leaves out of a change what this computer cannot know about the record. The
/// server would take the difference for a change by somebody else.
///
/// An own edit that the last pull did not bring can change the values that the
/// server computes. A record that was created here shows the time of this
/// computer where the server sets its own. `place` is the operation and the
/// position of the change in it.
fn leave_out_unknown_values(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    change: &mut ValidatedChange,
    place: (i64, i64),
) -> Result<(), SyncError> {
    let base_row = load_base_row(tx, table_spec, change.key)?;
    let is_created_here = matches!(base_row, BaseRow::Missing);
    if !is_created_here && !has_earlier_edit(tx, change, place)? {
        return Ok(());
    }
    let is_known = |col: &ColumnSpec| {
        let has_server_time = col.default_value == Some(ColumnDefault::SubmittedAt);
        col.write_policy != ColumnWritePolicy::ReadOnly && !(is_created_here && has_server_time)
    };
    change
        .from
        .retain(|name, _| table_spec.column(name).is_some_and(is_known));
    Ok(())
}

/// Returns whether the line holds an edit of the same record before this place. A
/// base row does not tell, because a blocked edit takes its own one first.
fn has_earlier_edit(
    tx: &Transaction<'_>,
    change: &ValidatedChange,
    (seq, change_index): (i64, i64),
) -> Result<bool, SyncError> {
    let mut statement = tx.prepare_cached(
        "SELECT EXISTS (
           SELECT 1 FROM operation_keys k JOIN operations o ON o.seq = k.operation_seq
           WHERE k.table_name = ?1 AND k.row_key = ?2 AND o.state <> 'refused'
             AND (k.operation_seq, k.change_index) < (?3, ?4))",
    )?;
    let params = (&change.table, change.key.to_string(), seq, change_index);
    Ok(statement.query_row(params, |row| row.get(0))?)
}

/// Refuses an operation that creates a record which reads show, or creates one
/// twice.
fn ensure_records_are_new(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    changes: &[ValidatedChange],
) -> Result<(), SyncError> {
    let mut created = BTreeSet::new();
    for change in changes {
        if change.kind != ChangeKind::Insert {
            continue;
        }
        let table_spec = catalog.require_table(&change.table)?;
        let is_repeated = !created.insert((&change.table, change.key));
        if is_repeated || load_row_by_pk(tx, table_spec, change.key)?.is_some() {
            return Err(SyncError::RowAlreadyExists {
                table: change.table.clone(),
                key: change.key,
            });
        }
    }
    Ok(())
}

/// Applies a change of an operation that is being saved. The records it creates
/// were checked by [`ensure_records_are_new`].
fn apply_new_change(
    tx: &Transaction<'_>,
    table_spec: &TableSpec,
    catalog: &Catalog,
    change: &ValidatedChange,
    submitted_at: &str,
) -> Result<(), SyncError> {
    if change.kind != ChangeKind::Insert && load_row_by_pk(tx, table_spec, change.key)?.is_none() {
        return Err(SyncError::RowNotFound {
            table: table_spec.name.clone(),
            key: change.key,
        });
    }
    apply_overlay_change(
        tx,
        table_spec,
        catalog,
        change.key,
        change.kind,
        &change.data,
        submitted_at,
    )
}

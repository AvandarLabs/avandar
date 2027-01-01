//! What reads show of a record that saved edits cover.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::{Connection, Transaction};
use uuid::Uuid;

use super::dependencies::find_changed_records;
use super::queue::{RecordKey, load_seqs};
use super::stored::decode_request;
use super::{
    BaseRow, Catalog, Row, SyncError, TableSpec, ValidatedChange, apply_overlay_change,
    load_base_row, load_row_by_pk, load_rows_for_changes, parse_uuid,
    restore_visible_row_from_base, snapshot_base_row_if_absent,
};

/// Operations to replay by their place in the line, each with the records whose
/// changes count.
type Edits = BTreeMap<i64, BTreeSet<RecordKey>>;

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
        let seqs = load_seqs(
            tx,
            "SELECT DISTINCT o.seq
             FROM operation_keys k
             JOIN operations o ON o.seq = k.operation_seq
             WHERE k.table_name = ?1 AND k.row_key = ?2 AND o.seq <= ?3
               AND (o.state <> 'refused' OR (k.change_kind = 'insert' AND NOT ?4))",
            (&record.table, &record.key, last_seq, is_visible),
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
            tx.execute(
                "DELETE FROM base_rows WHERE table_name = ?1 AND row_key = ?2",
                (&record.table, &record.key),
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
    let record = RecordKey {
        table: table_spec.name.clone(),
        key: key.to_string(),
    };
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
            let record = RecordKey {
                table: change.table,
                key: change.key,
            };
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
pub(super) fn is_visible(
    conn: &Connection,
    catalog: &Catalog,
    record: &RecordKey,
) -> Result<bool, SyncError> {
    let (table_spec, key) = find_table_and_key(catalog, record)?;
    Ok(load_row_by_pk(conn, table_spec, key)?.is_some())
}

/// Returns whether the last pull had a record. Without a base row no edit covers
/// it, so reads show the server's version.
pub(super) fn is_on_server(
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
    record: &RecordKey,
) -> Result<(&'a TableSpec, Uuid), SyncError> {
    let table_spec = catalog.require_table(&record.table)?;
    Ok((table_spec, parse_uuid("row_key", &record.key)?))
}

/// Edits of a record that reads show.
fn load_active_seqs(tx: &Transaction<'_>, record: &RecordKey) -> Result<Vec<i64>, SyncError> {
    load_seqs(
        tx,
        "SELECT DISTINCT o.seq
         FROM operation_keys k
         JOIN operations o ON o.seq = k.operation_seq
         WHERE k.table_name = ?1 AND k.row_key = ?2
           AND o.state IN ('sending', 'accepted', 'waiting')",
        (&record.table, &record.key),
    )
}

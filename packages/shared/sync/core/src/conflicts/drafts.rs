//! What stays of the text of a refused edit.

use std::collections::BTreeMap;

use rusqlite::{Connection, Transaction};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::corrections::{load_request, record_of};
use crate::catalog::Catalog;
use crate::store::{
    ChangeKind, Core, RecordKey, Row, SyncError, WireChange, build_local_insert_row,
    load_last_server_row, load_row_by_pk, parse_uuid,
};

/// Why the server did not find a record that an operation changes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MissingReason {
    /// It was deleted. The server says so only with proof, for a person who could
    /// read the record then.
    Deleted,
    /// Nothing says what happened. The person may have lost access to it.
    Unavailable,
}

impl MissingReason {
    pub(crate) const fn as_str(self) -> &'static str {
        match self {
            Self::Deleted => "deleted",
            Self::Unavailable => "unavailable",
        }
    }
}

/// A record that the server did not find for this person.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct MissingRecord {
    /// Position of its change in the operation, from 0.
    pub change: u32,
    /// Answer for this record alone. Its parent can have another one.
    pub reason: MissingReason,
}

/// What a person wrote in one record of a refused edit, and can still use.
///
/// The core never sends it again by itself. The person can apply `data` as a new
/// edit, or save `deleted_record` as a copy.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RefusedDraft {
    /// Position of the change in the edit, from 0.
    pub change: u32,
    /// Whether the edit creates the record or changes it. One that it creates does
    /// not exist, so its text needs a correction of the refused edit.
    pub kind: ChangeKind,
    /// Catalog table name.
    pub table: String,
    /// Key of the record that the edit changes or creates.
    pub key: String,
    /// Values that the person wrote.
    pub data: Row,
    /// The whole record as the person left it. Present only if the server proved
    /// that the record was deleted, and never with a part of its values.
    pub deleted_record: Option<Row>,
}

impl Core {
    /// Returns what the person can still use of a refused edit, in the order of its
    /// changes.
    ///
    /// Each record has its own answer. One that the server did not find is left out
    /// unless it proved the deletion, and so is an edit of a record that reads do
    /// not show any more. The text of a deleted record stays even if the store does
    /// not hold the whole record. A delete has no text. The list is empty for an edit that
    /// was not refused.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::StoreRemoved`] if the workspace was removed, or
    /// another [`SyncError`] if storage fails.
    pub fn refused_drafts(&self, id: Uuid) -> Result<Vec<RefusedDraft>, SyncError> {
        self.ensure_in_use()?;
        let (conn, catalog) = self.reader();
        let mut statement = conn.prepare_cached(
            "SELECT k.change_index, k.missing_reason, k.deleted_record, o.seq
             FROM operations o JOIN operation_keys k ON k.operation_seq = o.seq
             WHERE o.operation_id = ?1 AND o.state = 'refused' ORDER BY k.change_index",
        )?;
        let answers = statement
            .query_map([id.to_string()], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
            })?
            .collect::<Result<Vec<(u32, Option<String>, Option<String>, i64)>, _>>()?;
        let Some((_, _, _, seq)) = answers.first() else {
            return Ok(Vec::new());
        };
        let request = load_request(conn, *seq)?;
        let mut drafts = Vec::new();
        for (change, (index, missing_reason, deleted_record, _)) in
            request.changes.into_iter().zip(answers)
        {
            if !is_usable_draft(conn, catalog, &change, missing_reason.as_deref())? {
                continue;
            }
            drafts.push(RefusedDraft {
                change: index,
                kind: change.kind,
                table: change.table,
                key: change.key,
                data: change.data,
                deleted_record: deleted_record
                    .as_deref()
                    .map(serde_json::from_str)
                    .transpose()?,
            });
        }
        Ok(drafts)
    }
}

/// Returns whether the person can still use what a change of a refused edit holds.
fn is_usable_draft(
    conn: &Connection,
    catalog: &Catalog,
    change: &WireChange<Row>,
    missing_reason: Option<&str>,
) -> Result<bool, SyncError> {
    match change.kind {
        ChangeKind::Delete => Ok(false),
        ChangeKind::Insert => Ok(true),
        ChangeKind::Update => {
            let table_spec = catalog.require_table(&change.table)?;
            let key = parse_uuid("row_key", &change.key)?;
            match missing_reason {
                Some(reason) => Ok(reason == MissingReason::Deleted.as_str()),
                None => Ok(load_row_by_pk(conn, table_spec, key)?.is_some()),
            }
        }
    }
}

/// Returns the whole `row` with one more change of the same record. `build_new`
/// completes the values of an insert. An update of an unknown record returns `None`,
/// because its values are only a part of one.
fn with_change(
    row: Option<Row>,
    change: WireChange<Row>,
    build_new: impl FnOnce(&Row) -> Row,
) -> Option<Row> {
    match row {
        Some(mut row) => {
            row.extend(change.data);
            Some(row)
        }
        None => (change.kind == ChangeKind::Insert).then(|| build_new(&change.data)),
    }
}

/// Returns the records of accepted edits as the server stored them, where another
/// edit covers the record too. That one can have an earlier place in the line: a
/// blocked edit is sent later than the accepted ones behind it. `seqs` are in the
/// order of the line.
///
/// Call it before the accepted edits leave the line. A pull that does not bring
/// such a record says nothing about these values, and a copy needs them if the
/// server later proves that the record was deleted.
pub(crate) fn load_accepted_records(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    seqs: &[i64],
) -> Result<BTreeMap<RecordKey, Row>, SyncError> {
    let mut covered = tx.prepare_cached(
        "SELECT k.table_name, k.row_key, o.submitted_at FROM operation_keys k
         JOIN operations o ON o.seq = k.operation_seq
         WHERE k.operation_seq = ?1 AND o.state = 'accepted' AND k.change_kind <> 'delete'
           AND EXISTS (SELECT 1 FROM operation_keys l JOIN operations other ON other.seq = l.operation_seq
             WHERE l.table_name = k.table_name AND l.row_key = k.row_key AND other.seq <> k.operation_seq
               AND other.state <> 'refused')",
    )?;
    let mut records = BTreeMap::<RecordKey, Row>::new();
    for &seq in seqs {
        let found = covered
            .query_map([seq], |row| {
                let (table, key) = (row.get(0)?, row.get(1)?);
                Ok((RecordKey { table, key }, row.get(2)?))
            })?
            .collect::<Result<BTreeMap<RecordKey, String>, _>>()?;
        if found.is_empty() {
            continue;
        }
        for change in load_request(tx, seq)?.changes {
            let record = record_of(&change);
            let Some(submitted_at) = found.get(&record) else {
                continue;
            };
            let table_spec = catalog.require_table(&record.table)?;
            let key = parse_uuid("row_key", &record.key)?;
            let known = match records.remove(&record) {
                Some(row) => Some(row),
                None => load_last_server_row(tx, table_spec, key)?,
            };
            let row = with_change(known, change, |data| {
                build_local_insert_row(table_spec, catalog, key, data, submitted_at)
            });
            if let Some(row) = row {
                records.insert(record, row);
            }
        }
    }
    Ok(records)
}

/// Stores what a copy needs of each record that the server proved deleted for the
/// refused edit at `seq`. Stores nothing of a record that is not known as a whole.
pub(crate) fn keep_deleted_records(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    seq: i64,
) -> Result<(), SyncError> {
    let mut statement = tx.prepare_cached(
        "SELECT change_index, table_name, row_key FROM operation_keys
         WHERE operation_seq = ?1 AND missing_reason = 'deleted' AND change_kind = 'update'",
    )?;
    let deleted = statement
        .query_map([seq], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
        .collect::<Result<Vec<(i64, String, String)>, _>>()?;
    for (change_index, table, key) in deleted {
        let record = RecordKey { table, key };
        let Some(row) = build_deleted_record(tx, catalog, seq, &record)? else {
            continue;
        };
        tx.execute(
            "UPDATE operation_keys SET deleted_record = ?1
             WHERE operation_seq = ?2 AND change_index = ?3",
            (serde_json::to_string(&row)?, seq, change_index),
        )?;
    }
    Ok(())
}

/// Returns a deleted record as the edit at `seq` left it: the last version of the
/// server with the person's edits up to that one. An edit that was refused for
/// another reason does not count, because the person saw it taken back. Returns
/// `None` if neither a version of the server nor the create is stored.
fn build_deleted_record(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    seq: i64,
    record: &RecordKey,
) -> Result<Option<Row>, SyncError> {
    let table_spec = catalog.require_table(&record.table)?;
    let key = parse_uuid("row_key", &record.key)?;
    let mut deleted = load_last_server_row(tx, table_spec, key)?;
    let mut statement = tx.prepare_cached(
        "SELECT DISTINCT o.seq, o.submitted_at FROM operation_keys k
         JOIN operations o ON o.seq = k.operation_seq
         WHERE k.table_name = ?1 AND k.row_key = ?2 AND o.seq <= ?3
           AND (o.state NOT IN ('refused', 'blocked') OR k.missing_reason = 'deleted')
         ORDER BY o.seq",
    )?;
    let edits = statement
        .query_map((&record.table, &record.key, seq), |row| {
            Ok((row.get(0)?, row.get(1)?))
        })?
        .collect::<Result<Vec<(i64, String)>, _>>()?;
    for (seq, submitted_at) in edits {
        for change in load_request(tx, seq)?.changes {
            if record_of(&change) != *record {
                continue;
            }
            deleted = with_change(deleted, change, |data| {
                build_local_insert_row(table_spec, catalog, key, data, &submitted_at)
            });
        }
    }
    Ok(deleted)
}

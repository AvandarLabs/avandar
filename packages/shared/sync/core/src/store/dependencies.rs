//! Which records an operation uses, and which operations need an earlier one.

use std::collections::BTreeSet;

use rusqlite::{Connection, OptionalExtension, Transaction};
use serde_json::Value;

use super::overlay::{is_on_server, is_visible};
use super::queue::{RecordKey, load_later_unsent_seqs};
use super::{Catalog, ChangeKind, SyncError, ValidatedChange};

/// Records that the changes create or edit.
pub(super) fn find_changed_records(changes: &[ValidatedChange]) -> BTreeSet<RecordKey> {
    changes
        .iter()
        .map(|change| RecordKey {
            table: change.table.clone(),
            key: change.key.to_string(),
        })
        .collect()
}

/// Records of this store that the new values refer to.
pub(super) fn find_references(
    catalog: &Catalog,
    changes: &[ValidatedChange],
) -> BTreeSet<RecordKey> {
    let mut references = BTreeSet::new();
    for change in changes {
        let Some(table) = catalog.table(&change.table) else {
            continue;
        };
        for (column, target) in catalog.row_references(table) {
            if let Some(key) = change.data.get(column).and_then(Value::as_str) {
                references.insert(RecordKey {
                    table: target.name.clone(),
                    key: key.to_owned(),
                });
            }
        }
    }
    references
}

/// Returns the oldest refused operation without which one of these records does
/// not exist. A record that reads show exists without any refused one, and one
/// that a later delete removes is missing for that reason.
pub(super) fn find_blocker(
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
           AND o.state IN ('refused', 'blocked')
           AND NOT EXISTS (
             SELECT 1 FROM operation_keys removal
             JOIN operations later ON later.seq = removal.operation_seq
             WHERE removal.table_name = k.table_name AND removal.row_key = k.row_key
               AND removal.change_kind = 'delete' AND later.seq > o.seq
               AND later.state IN ('waiting', 'sending', 'accepted'))",
    )?;
    let mut blocker: Option<i64> = None;
    for record in find_changed_records(changes).union(references) {
        let found: Option<i64> =
            statement.query_row((&record.table, &record.key), |row| row.get(0))?;
        if found.is_some() && !is_visible(tx, catalog, record)? {
            blocker = blocker.into_iter().chain(found).min();
        }
    }
    Ok(blocker)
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

/// Records that an operation creates and that do not exist without it.
fn load_missing_records(
    conn: &Connection,
    catalog: &Catalog,
    seq: i64,
) -> Result<BTreeSet<RecordKey>, SyncError> {
    let created = load_records(
        conn,
        "SELECT table_name, row_key FROM operation_keys
         WHERE operation_seq = ?1 AND change_kind = 'insert'",
        seq,
    )?;
    let mut missing = BTreeSet::new();
    for record in created {
        if !exists_without(conn, catalog, &record, seq)? {
            missing.insert(record);
        }
    }
    Ok(missing)
}

/// Returns whether a record exists, whatever happens to the operation that creates
/// it: that one or another was accepted, an earlier one creates it too, or the
/// server has it and no earlier one deletes it. A create further down the line is
/// sent too late for the edits before it.
fn exists_without(
    conn: &Connection,
    catalog: &Catalog,
    record: &RecordKey,
    seq: i64,
) -> Result<bool, SyncError> {
    let mut statement = conn.prepare_cached(
        "SELECT k.change_kind FROM operation_keys k
         JOIN operations o ON o.seq = k.operation_seq
         WHERE k.table_name = ?1 AND k.row_key = ?2
           AND (k.change_kind = 'insert' AND o.state = 'accepted'
             OR k.change_kind IN ('insert', 'delete') AND o.seq < ?3
               AND o.state IN ('sending', 'accepted', 'waiting'))
         ORDER BY o.seq DESC, k.change_index DESC LIMIT 1",
    )?;
    let last_kind: Option<String> = statement
        .query_row((&record.table, &record.key, seq), |row| row.get(0))
        .optional()?;
    last_kind.map_or_else(
        || is_on_server(conn, catalog, record),
        |kind| Ok(kind == ChangeKind::Insert.as_str()),
    )
}

/// Records that an operation creates, edits or refers to.
pub(super) fn load_used_records(
    conn: &Connection,
    seq: i64,
) -> Result<BTreeSet<RecordKey>, SyncError> {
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
    let rows = stmt.query_map([seq], |row| {
        Ok(RecordKey {
            table: row.get(0)?,
            key: row.get(1)?,
        })
    })?;
    rows.collect::<Result<_, _>>().map_err(SyncError::from)
}

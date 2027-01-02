//! The transaction that makes a complete staged comparison visible.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::Transaction;

use super::{HeldRows, clear};
use crate::catalog::{Catalog, TableSpec};
use crate::conflicts::load_accepted_records;
use crate::store::{
    BaseRow, ChangeEvent, RecordKey, Row, SyncError, bump_state_change_seq, delete_row,
    drop_unused_base_rows, in_flight_operation_id, insert_full_row, is_downloaded, load_base_row,
    load_row_by_pk, mark_base_row_missing, parse_uuid, release_blocked, replay_operations,
    store_base_row,
};

/// What the caller must tell others after the commit.
pub(in crate::pull) struct Installed {
    /// The change to announce.
    pub(in crate::pull) event: Option<ChangeEvent>,
    /// New place of each operation that moved in the line, by its old one.
    pub(in crate::pull) new_seqs: BTreeMap<i64, i64>,
}

/// Makes the staged comparison visible, and lets the edits wait again that were
/// blocked for a record which it brings.
///
/// Work is proportional to the rows that changed. Rows without a server
/// change or a settled edit are neither read nor written.
pub(in crate::pull) fn install(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    held: &HeldRows,
    accepted_seqs: &[i64],
) -> Result<Installed, SyncError> {
    if let Some(operation_id) = in_flight_operation_id(tx)? {
        return Err(SyncError::UnknownOperationInFlight { operation_id });
    }
    if held.replaces_snapshot {
        // Everything the new server did not send is gone.
        tx.execute(
            "INSERT INTO pull_gone (table_name, bucket, row_key)
             SELECT table_name, bucket, row_key FROM row_versions v
             WHERE NOT EXISTS (SELECT 1 FROM pull_rows p WHERE p.table_name = v.table_name
               AND p.bucket = v.bucket AND p.row_key = v.row_key)",
            [],
        )?;
    }

    let accepted = load_accepted_records(tx, catalog, accepted_seqs)?;
    let settled = retire_operations(tx, accepted_seqs)?;
    let edited = edited_keys(tx)?;
    let mut changed = install_tables(tx, catalog, &edited, settled, &accepted)?;
    record_installed_versions(tx)?;
    clear(tx)?;
    let released = release_blocked(tx, catalog)?;
    changed.extend(released.tables);

    let is_first = finish_state(tx, held)?;
    if is_first {
        // Every read answered "not downloaded" until now, even where the
        // workspace holds no rows.
        changed.extend(catalog.tables.iter().map(|table| table.name.clone()));
    }
    let event = number_change(tx, changed)?;
    Ok(Installed {
        event,
        new_seqs: released.new_seqs,
    })
}

/// Applies the staged comparison to every table and returns those whose visible
/// rows changed.
fn install_tables(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    edited: &KeysByTable,
    mut settled: KeysByTable,
    accepted: &BTreeMap<RecordKey, Row>,
) -> Result<BTreeSet<String>, SyncError> {
    let mut changed = BTreeSet::new();
    for table in &catalog.tables {
        let settled = settled.remove(&table.name).unwrap_or_default();
        let install = TableInstall {
            tx,
            catalog,
            table,
            edited: edited.get(&table.name),
            accepted,
        };
        if install.run(settled)? {
            changed.insert(table.name.clone());
        }
    }
    Ok(changed)
}

/// Numbers the change of these tables, if any, so that it can be announced.
fn number_change(
    tx: &Transaction<'_>,
    changed: BTreeSet<String>,
) -> Result<Option<ChangeEvent>, SyncError> {
    if changed.is_empty() {
        return Ok(None);
    }
    Ok(Some(ChangeEvent {
        seq: bump_state_change_seq(tx)?,
        tables: changed.into_iter().collect(),
    }))
}

/// Moves the staged versions into the installed ones and drops the base rows
/// that no local edit covers any more.
fn record_installed_versions(tx: &Transaction<'_>) -> Result<(), SyncError> {
    tx.execute(
        "DELETE FROM row_versions WHERE (table_name, bucket, row_key) IN
           (SELECT table_name, bucket, row_key FROM pull_gone)",
        [],
    )?;
    tx.execute(
        "INSERT OR REPLACE INTO row_versions (table_name, bucket, row_key, version)
         SELECT table_name, bucket, row_key, version FROM pull_rows",
        [],
    )?;
    drop_unused_base_rows(tx)
}

type KeysByTable = BTreeMap<String, BTreeSet<String>>;

/// Removes operations the snapshot already contains and returns their keys.
fn retire_operations(tx: &Transaction<'_>, seqs: &[i64]) -> Result<KeysByTable, SyncError> {
    let mut settled = KeysByTable::new();
    for seq in seqs {
        collect_keys(
            tx,
            "SELECT k.table_name, k.row_key FROM operation_keys k
             JOIN operations o ON o.seq = k.operation_seq
             WHERE o.seq = ?1 AND o.state = 'accepted'",
            [seq],
            &mut settled,
        )?;
        tx.execute(
            "DELETE FROM operations WHERE seq = ?1 AND state = 'accepted'",
            [seq],
        )?;
    }
    Ok(settled)
}

/// Keys that a remaining local edit still covers, also one that reads do not show.
fn edited_keys(tx: &Transaction<'_>) -> Result<KeysByTable, SyncError> {
    let mut edited = KeysByTable::new();
    collect_keys(
        tx,
        "SELECT DISTINCT k.table_name, k.row_key FROM operation_keys k
         JOIN operations o ON o.seq = k.operation_seq
         WHERE o.state <> 'refused'",
        [],
        &mut edited,
    )?;
    Ok(edited)
}

fn collect_keys(
    tx: &Transaction<'_>,
    sql: &str,
    params: impl rusqlite::Params,
    into: &mut KeysByTable,
) -> Result<(), SyncError> {
    let mut statement = tx.prepare_cached(sql)?;
    let mut rows = statement.query(params)?;
    while let Some(row) = rows.next()? {
        into.entry(row.get(0)?).or_default().insert(row.get(1)?);
    }
    Ok(())
}

/// Records the installed server and returns whether this was the first pull.
fn finish_state(tx: &Transaction<'_>, held: &HeldRows) -> Result<bool, SyncError> {
    let was_complete = is_downloaded(tx)?;
    let server_id = held.server_id.map(|id| id.to_string());
    tx.execute(
        "UPDATE state SET last_pull_complete = 1, server_id = ?1
         WHERE id = 1 AND (last_pull_complete = 0 OR server_id IS NOT ?1)",
        [server_id],
    )?;
    Ok(!was_complete)
}

struct TableInstall<'a> {
    tx: &'a Transaction<'a>,
    catalog: &'a Catalog,
    table: &'a TableSpec,
    edited: Option<&'a BTreeSet<String>>,
    /// Edited records as the edits that this pull retires left them.
    accepted: &'a BTreeMap<RecordKey, Row>,
}

impl TableInstall<'_> {
    /// Applies the staged rows, then the keys that only a settled edit touched.
    fn run(&self, mut settled: BTreeSet<String>) -> Result<bool, SyncError> {
        let mut has_changed = false;
        let mut staged = self
            .tx
            .prepare_cached("SELECT row_key, row_json FROM pull_rows WHERE table_name = ?1")?;
        let mut rows = staged.query([&self.table.name])?;
        while let Some(staged) = rows.next()? {
            let key: String = staged.get(0)?;
            let row_json: String = staged.get(1)?;
            let row: Row = serde_json::from_str(&row_json)?;
            has_changed |= self.set_server_row(&key, Some(&row))?;
            settled.remove(&key);
        }
        let mut gone = self
            .tx
            .prepare_cached("SELECT row_key FROM pull_gone WHERE table_name = ?1")?;
        let mut rows = gone.query([&self.table.name])?;
        while let Some(gone) = rows.next()? {
            let key: String = gone.get(0)?;
            has_changed |= self.set_server_row(&key, None)?;
            settled.remove(&key);
        }
        for key in settled {
            let base = load_base_row(self.tx, self.table, parse_uuid("row_key", &key)?)?;
            has_changed |= match base {
                BaseRow::Unedited => false,
                BaseRow::Missing => self.set_server_row(&key, None)?,
                BaseRow::Present(row) => self.set_server_row(&key, Some(&row))?,
            };
        }
        Ok(has_changed)
    }

    /// Makes `row` the server's version of a key and returns whether the
    /// visible row changed once waiting edits are replayed on top.
    fn set_server_row(&self, key_text: &str, row: Option<&Row>) -> Result<bool, SyncError> {
        let key = parse_uuid("row_key", key_text)?;
        let before = load_row_by_pk(self.tx, self.table, key)?;
        let is_edited = self.edited.is_some_and(|keys| keys.contains(key_text));
        if !is_edited && before.as_ref() == row {
            return Ok(false);
        }
        match row {
            Some(row) => insert_full_row(self.tx, self.table, row)?,
            None => delete_row(self.tx, self.table, key)?,
        }
        if !is_edited {
            return Ok(true);
        }
        match row {
            Some(_) => store_base_row(self.tx, self.table, key, row)?,
            None => {
                let record = RecordKey {
                    table: self.table.name.clone(),
                    key: key_text.to_owned(),
                };
                mark_base_row_missing(self.tx, self.table, key, self.accepted.get(&record))?;
            }
        }
        replay_operations(self.tx, self.catalog, self.table, key)?;
        Ok(load_row_by_pk(self.tx, self.table, key)? != before)
    }
}

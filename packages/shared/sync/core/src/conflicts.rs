//! What a saved edit tells the server about the state that the person saw, and what
//! stays of its text if the server refuses it.
//!
//! The server compares it with its own rows. So it must name what the server will
//! have when the edit arrives, apart from changes that the person has not seen.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::{Connection, Transaction};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::catalog::{Catalog, TableSpec};
use crate::store::{
    ChangeKind, Core, OperationState, RecordKey, Row, SyncError, WireApplyRequest, WireChange,
    build_local_insert_row, decode_request, encode_request, format_like_postgres,
    load_last_server_row, load_row_by_pk, parse_uuid,
};

/// The child records that go with a deleted record, as this computer shows them.
/// `contract.json` describes the digest.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) struct ChildDigest {
    table: String,
    /// Foreign key column that holds the key of the deleted record.
    column: String,
    /// Columns that the digest covers.
    columns: Vec<String>,
    digest: String,
}

/// Describes every child record of a record that is about to be deleted.
pub(crate) fn digest_children(
    tx: &Transaction<'_>,
    catalog: &Catalog,
    parent: &TableSpec,
    key: Uuid,
) -> Result<Vec<ChildDigest>, SyncError> {
    catalog
        .child_links(parent)
        .map(|(child, column)| {
            let columns = digest_columns(tx, child, column, key)?;
            let rows = load_child_rows(tx, child, &columns, column, key)?;
            Ok(ChildDigest {
                table: child.name.clone(),
                column: column.to_owned(),
                digest: to_hex(&Sha256::digest(digest_text(rows).as_bytes())),
                columns,
            })
        })
        .collect()
}

/// The key and, if it tells something, the time of the last change. An edit of
/// this person that is still in the queue changes that time on the server too.
/// Only edits of records whose `link` holds `key` count, because the digest
/// covers no others.
fn digest_columns(
    tx: &Transaction<'_>,
    child: &TableSpec,
    link: &str,
    key: Uuid,
) -> Result<Vec<String>, SyncError> {
    let mut columns = vec![child.primary_key.clone()];
    if let Some(change_time) = &child.change_time_column {
        let mut statement = tx.prepare_cached(&format!(
            "SELECT EXISTS (
               SELECT 1 FROM \"{}\" c
               JOIN operation_keys k ON k.table_name = ?1 AND k.row_key = c.\"{}\"
               JOIN operations o ON o.seq = k.operation_seq
               WHERE c.\"{link}\" = ?2 AND k.change_kind <> 'delete' AND o.state <> 'refused')",
            child.name, child.primary_key
        ))?;
        let has_own_edit: bool =
            statement.query_row((&child.name, key.to_string()), |row| row.get(0))?;
        if !has_own_edit {
            columns.push(change_time.clone());
        }
    }
    Ok(columns)
}

/// Loads the listed columns of the rows whose `link` holds `key`. Keys and times
/// are stored as text.
fn load_child_rows(
    tx: &Transaction<'_>,
    child: &TableSpec,
    columns: &[String],
    link: &str,
    key: Uuid,
) -> Result<Vec<BTreeMap<JsonbName, Option<String>>>, SyncError> {
    let selected: Vec<_> = columns.iter().map(|name| format!("\"{name}\"")).collect();
    let mut statement = tx.prepare_cached(&format!(
        "SELECT {} FROM \"{}\" WHERE \"{link}\" = ?1",
        selected.join(", "),
        child.name
    ))?;
    let rows = statement.query_map([key.to_string()], |row| {
        let values = columns.iter().enumerate();
        values
            .map(|(idx, name)| Ok((JsonbName::from(name.as_str()), row.get(idx)?)))
            .collect()
    })?;
    rows.collect::<Result<_, _>>().map_err(SyncError::from)
}

/// A name in the order in which Postgres stores the names of a `jsonb` object:
/// shorter ones first.
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord)]
struct JsonbName {
    len: usize,
    name: String,
}

impl From<&str> for JsonbName {
    fn from(name: &str) -> Self {
        Self {
            len: name.len(),
            name: name.to_owned(),
        }
    }
}

/// Writes rows of keys and times as Postgres writes them in a `jsonb` array that
/// is sorted by the text of each row.
fn digest_text(rows: Vec<BTreeMap<JsonbName, Option<String>>>) -> String {
    let rows = rows.into_iter().map(|row| {
        let values = row.into_iter().map(|(JsonbName { name, .. }, value)| {
            let value = value.map(|value| format_like_postgres(&value).unwrap_or(value));
            format!("{}: {}", Value::from(name), Value::from(value))
        });
        format!("{{{}}}", values.collect::<Vec<_>>().join(", "))
    });
    let mut texts: Vec<_> = rows.collect();
    texts.sort_unstable();
    format!("[{}]", texts.join(", "))
}

fn to_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// Edits that start from the value of an earlier one.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Readers {
    /// Only those that reads show.
    Shown,
    /// Only blocked ones. The person made them on top of hidden values.
    Blocked,
    All,
}

/// A value that later edits name, and the one that they should name.
#[derive(Debug, Clone)]
pub(crate) struct NamedValue {
    pub(crate) named: Value,
    pub(crate) actual: Value,
}

/// The values of one edit that later edits should name differently.
#[derive(Debug, Clone, Default)]
pub(crate) struct Corrections {
    /// By record and field. An edit can change a field more than once, so the
    /// values of a field are replaced in this order.
    records: BTreeMap<RecordKey, BTreeMap<String, Vec<NamedValue>>>,
}

impl Corrections {
    /// Adds a value behind the others of its field.
    pub(crate) fn add(&mut self, record: RecordKey, field: String, value: NamedValue) {
        let fields = self.records.entry(record).or_default();
        fields.entry(field).or_default().push(value);
    }

    fn is_empty(&self) -> bool {
        self.records.is_empty()
    }

    /// Corrects the starting values of a change, and returns whether one differs
    /// now. A change that names another value saw that one, so it keeps it.
    fn correct(&self, change: &mut WireChange<Row>) -> bool {
        let Some(fields) = self.records.get(&record_of(change)) else {
            return false;
        };
        let mut is_corrected = false;
        for (field, seen) in &mut change.from {
            for value in fields.get(field).into_iter().flatten() {
                if is_same(seen, &value.named) {
                    seen.clone_from(&value.actual);
                    is_corrected = true;
                }
            }
        }
        is_corrected
    }

    /// Removes the fields that a change replaces, because edits behind it start
    /// from its values.
    fn end_at(&mut self, change: &WireChange<Row>) {
        let record = record_of(change);
        let Some(fields) = self.records.get_mut(&record) else {
            return;
        };
        fields.retain(|field, _| {
            change.kind == ChangeKind::Update && !change.data.contains_key(field)
        });
        if fields.is_empty() {
            self.records.remove(&record);
        }
    }
}

/// Makes later edits start from the values before an edit, because the server
/// will not have its values when they arrive. `leaving` are edits that leave the
/// line with it.
pub(crate) fn withdraw_values(
    tx: &Transaction<'_>,
    seq: i64,
    readers: Readers,
    leaving: &BTreeSet<i64>,
) -> Result<(), SyncError> {
    let mut corrections = Corrections::default();
    for change in load_request(tx, seq)?.changes.iter().rev() {
        add_replaced_values(&mut corrections, change, |seen, saved| NamedValue {
            named: saved,
            actual: seen,
        });
    }
    correct_later_edits(tx, seq, corrections, readers, leaving)
}

/// Makes later edits start from the values of an edit that comes before them now.
/// Those in `skipped` know these values already.
pub(crate) fn hand_on_values(
    tx: &Transaction<'_>,
    seq: i64,
    readers: Readers,
    skipped: &BTreeSet<i64>,
) -> Result<(), SyncError> {
    let mut corrections = Corrections::default();
    for change in &load_request(tx, seq)?.changes {
        add_replaced_values(&mut corrections, change, |seen, saved| NamedValue {
            named: seen,
            actual: saved,
        });
    }
    correct_later_edits(tx, seq, corrections, readers, skipped)
}

fn record_of(change: &WireChange<Row>) -> RecordKey {
    RecordKey {
        table: change.table.clone(),
        key: change.key.clone(),
    }
}

/// Adds the fields that an update changes, from the value that the person saw and
/// the one that they saved.
fn add_replaced_values(
    corrections: &mut Corrections,
    change: &WireChange<Row>,
    pair: impl Fn(Value, Value) -> NamedValue,
) {
    for (field, saved) in &change.data {
        if let Some(seen) = change.from.get(field) {
            let value = pair(seen.clone(), saved.clone());
            corrections.add(record_of(change), field.clone(), value);
        }
    }
}

/// Corrects the starting values of the unsent edits after `seq`, field by field up
/// to the next edit of that field. All `corrections` are of records that the edit
/// at `seq` changes.
///
/// A request can hold many changes, so each one is read and stored once for all
/// records.
///
/// A shown edit was made without the blocked ones before it, so those end
/// nothing for it.
pub(crate) fn correct_later_edits(
    tx: &Transaction<'_>,
    seq: i64,
    corrections: Corrections,
    readers: Readers,
    skipped: &BTreeSet<i64>,
) -> Result<(), SyncError> {
    if corrections.is_empty() {
        return Ok(());
    }
    let none = Corrections::default;
    let (mut for_shown, mut for_blocked) = match readers {
        Readers::Shown => (corrections, none()),
        Readers::Blocked => (none(), corrections),
        Readers::All => (corrections.clone(), corrections),
    };
    for (later_seq, state) in load_later_edits(tx, seq)? {
        if for_shown.is_empty() && for_blocked.is_empty() {
            break;
        }
        if skipped.contains(&later_seq) {
            continue;
        }
        let is_blocked = state == OperationState::Blocked;
        let is_unsent = is_blocked || state == OperationState::Waiting;
        let mut request = load_request(tx, later_seq)?;
        let mut is_corrected = false;
        for later in &mut request.changes {
            if is_unsent {
                let corrections = if is_blocked { &for_blocked } else { &for_shown };
                is_corrected |= corrections.correct(later);
            }
            for_blocked.end_at(later);
            if !is_blocked {
                for_shown.end_at(later);
            }
        }
        if is_corrected {
            store_request(tx, later_seq, &encode_request(&request)?)?;
        }
    }
    Ok(())
}

/// Later edits that were not refused and change a record of the edit at `seq`, in
/// queue order.
fn load_later_edits(
    tx: &Transaction<'_>,
    seq: i64,
) -> Result<Vec<(i64, OperationState)>, SyncError> {
    // The cross joins keep this order, which looks up each record by an index.
    let mut statement = tx.prepare_cached(
        "SELECT DISTINCT o.seq, o.state FROM operation_keys own
         CROSS JOIN operation_keys k ON k.table_name = own.table_name AND k.row_key = own.row_key
         CROSS JOIN operations o ON o.seq = k.operation_seq
         WHERE own.operation_seq = ?1 AND o.seq > ?1 AND o.state <> 'refused'
         ORDER BY o.seq",
    )?;
    let rows = statement.query_map([seq], |row| Ok((row.get(0)?, row.get::<_, String>(1)?)))?;
    rows.map(|row| {
        let (seq, state) = row?;
        Ok((seq, OperationState::parse(&state)?))
    })
    .collect()
}

fn load_request(conn: &Connection, seq: i64) -> Result<WireApplyRequest<Row>, SyncError> {
    let mut statement =
        conn.prepare_cached("SELECT request_bytes FROM operations WHERE seq = ?1")?;
    let request_bytes: Vec<u8> = statement.query_row([seq], |row| row.get(0))?;
    decode_request(seq, &request_bytes)
}

/// Replaces the stored request of an operation that the server cannot have.
pub(crate) fn store_request(
    tx: &Transaction<'_>,
    seq: i64,
    request_bytes: &[u8],
) -> Result<(), SyncError> {
    tx.execute(
        "UPDATE operations SET request_bytes = ?1 WHERE seq = ?2",
        (request_bytes, seq),
    )?;
    Ok(())
}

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
            let is_usable = match change.kind {
                ChangeKind::Delete => false,
                ChangeKind::Insert => true,
                ChangeKind::Update => {
                    let table_spec = catalog.require_table(&change.table)?;
                    let key = parse_uuid("row_key", &change.key)?;
                    match missing_reason.as_deref() {
                        Some(reason) => reason == MissingReason::Deleted.as_str(),
                        None => load_row_by_pk(conn, table_spec, key)?.is_some(),
                    }
                }
            };
            if !is_usable {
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

/// Compares two values like the server: an empty name equals a missing one, and a
/// number has no spelling.
fn is_same(left: &Value, right: &Value) -> bool {
    match (left, right) {
        (Value::Object(left), Value::Object(right)) => {
            let names = left.keys().chain(right.keys());
            names.into_iter().all(|name| {
                let value_in = |object: &Row| object.get(name).cloned().unwrap_or_default();
                is_same(&value_in(left), &value_in(right))
            })
        }
        (Value::Array(left), Value::Array(right)) => {
            left.len() == right.len() && left.iter().zip(right).all(|(a, b)| is_same(a, b))
        }
        (Value::Number(left), Value::Number(right)) if left.is_f64() || right.is_f64() => {
            left.as_f64() == right.as_f64()
        }
        _ => left == right,
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn the_digest_text_is_the_one_of_the_contract() {
        let contract: Value =
            serde_json::from_str(include_str!("../../sql/contract.json")).expect("contract JSON");
        let examples = contract["children"]["examples"]
            .as_array()
            .expect("examples");
        assert!(!examples.is_empty());
        for example in examples {
            let columns = example["columns"].as_array().expect("columns");
            let rows = example["rows"].as_array().expect("rows").iter().map(|row| {
                let values = columns.iter().map(|column| {
                    let name = column.as_str().expect("a column");
                    let value = row[name].as_str().map(str::to_owned);
                    (JsonbName::from(name), value)
                });
                values.collect()
            });
            let text = digest_text(rows.collect());
            assert_eq!(example["text"], text, "{}", example["name"]);
            let digest = to_hex(&Sha256::digest(text.as_bytes()));
            assert_eq!(example["digest"], digest, "{}", example["name"]);
        }
    }

    #[test]
    fn a_digest_puts_every_time_into_the_form_of_the_server() {
        let text = |time: Option<&str>| {
            let time = time.map(str::to_owned);
            digest_text(vec![BTreeMap::from([(JsonbName::from("at"), time)])])
        };
        let same = r#"[{"at": "2026-12-31T10:00:00+00:00"}]"#;
        assert_eq!(text(Some("2026-12-31T10:00:00Z")), same);
        assert_eq!(text(Some("2026-12-31T12:30:00.000+02:30")), same);
        assert_eq!(text(Some("infinity")), r#"[{"at": "infinity"}]"#);
        assert_eq!(text(None), r#"[{"at": null}]"#);
    }

    #[test]
    fn empty_names_and_the_spelling_of_numbers_make_no_difference() {
        let same = [
            (json!({"a": null, "b": [{"c": null}]}), json!({"b": [{}]})),
            (json!(1), json!(1.0)),
            (Value::Null, Value::Null),
        ];
        for (left, right) in same {
            assert!(is_same(&left, &right), "{left} {right}");
            assert!(is_same(&right, &left), "{right} {left}");
        }
        let different = [
            (json!({"a": {}}), json!({})),
            (json!([null]), json!([])),
            (
                json!(9_007_199_254_740_993_u64),
                json!(9_007_199_254_740_992_u64),
            ),
            (json!("1"), json!(1)),
        ];
        for (left, right) in different {
            assert!(!is_same(&left, &right), "{left} {right}");
            assert!(!is_same(&right, &left), "{right} {left}");
        }
    }
}

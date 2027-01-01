//! What a saved edit tells the server about the state that the person saw.
//!
//! The server compares it with its own rows. So it must name what the server will
//! have when the edit arrives, apart from changes that the person has not seen.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::Transaction;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::catalog::{Catalog, TableSpec};
use crate::store::{
    ChangeKind, OperationState, RecordKey, Row, SyncError, WireChange, decode_request,
    encode_request, format_like_postgres,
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
            let columns = digest_columns(tx, child)?;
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
fn digest_columns(tx: &Transaction<'_>, child: &TableSpec) -> Result<Vec<String>, SyncError> {
    let mut columns = vec![child.primary_key.clone()];
    if let Some(change_time) = &child.change_time_column {
        let has_own_edit: bool = tx.query_row(
            "SELECT EXISTS (
               SELECT 1 FROM operation_keys k JOIN operations o ON o.seq = k.operation_seq
               WHERE k.table_name = ?1 AND k.change_kind <> 'delete' AND o.state <> 'refused')",
            [&child.name],
            |row| row.get(0),
        )?;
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

/// Makes later edits start from the values before an edit, because the server
/// will not have its values when they arrive. `leaving` are edits that leave the
/// line with it.
pub(crate) fn withdraw_values(
    tx: &Transaction<'_>,
    seq: i64,
    readers: Readers,
    leaving: &BTreeSet<i64>,
) -> Result<(), SyncError> {
    for change in load_changes(tx, seq)?.iter().rev() {
        let values = replaced_values(change, |seen, saved| NamedValue {
            named: saved,
            actual: seen,
        });
        correct_later_edits(tx, seq, &record_of(change), values, readers, leaving)?;
    }
    Ok(())
}

/// Makes later edits start from the values of an edit that comes before them now.
/// Those in `skipped` know these values already.
pub(crate) fn hand_on_values(
    tx: &Transaction<'_>,
    seq: i64,
    readers: Readers,
    skipped: &BTreeSet<i64>,
) -> Result<(), SyncError> {
    for change in &load_changes(tx, seq)? {
        let values = replaced_values(change, |seen, saved| NamedValue {
            named: seen,
            actual: saved,
        });
        correct_later_edits(tx, seq, &record_of(change), values, readers, skipped)?;
    }
    Ok(())
}

fn load_changes(tx: &Transaction<'_>, seq: i64) -> Result<Vec<WireChange<Row>>, SyncError> {
    let request_bytes: Vec<u8> = tx.query_row(
        "SELECT request_bytes FROM operations WHERE seq = ?1",
        [seq],
        |row| row.get(0),
    )?;
    Ok(decode_request::<Row>(seq, &request_bytes)?.changes)
}

fn record_of(change: &WireChange<Row>) -> RecordKey {
    RecordKey {
        table: change.table.clone(),
        key: change.key.clone(),
    }
}

/// The fields that an update changes, from the value that the person saw and the
/// one that they saved.
fn replaced_values(
    change: &WireChange<Row>,
    pair: impl Fn(Value, Value) -> NamedValue,
) -> BTreeMap<String, NamedValue> {
    let changed = change.data.iter().filter_map(|(field, saved)| {
        let seen = change.from.get(field)?;
        Some((field.clone(), pair(seen.clone(), saved.clone())))
    });
    changed.collect()
}

/// Corrects the starting values of the unsent edits after `seq` that change
/// `record`, field by field up to the next edit of that field. An edit that names
/// another value saw that one, so it keeps it.
///
/// A shown edit was made without the blocked ones before it, so those end
/// nothing for it.
pub(crate) fn correct_later_edits(
    tx: &Transaction<'_>,
    seq: i64,
    record: &RecordKey,
    values: BTreeMap<String, NamedValue>,
    readers: Readers,
    skipped: &BTreeSet<i64>,
) -> Result<(), SyncError> {
    let none = BTreeMap::new;
    let (mut for_shown, mut for_blocked) = match readers {
        Readers::Shown => (values, none()),
        Readers::Blocked => (none(), values),
        Readers::All => (values.clone(), values),
    };
    for (later_seq, state) in load_later_edits(tx, seq, record)? {
        if for_shown.is_empty() && for_blocked.is_empty() {
            break;
        }
        if skipped.contains(&later_seq) {
            continue;
        }
        let is_blocked = state == OperationState::Blocked;
        let is_unsent = is_blocked || state == OperationState::Waiting;
        let request_bytes: Vec<u8> = tx.query_row(
            "SELECT request_bytes FROM operations WHERE seq = ?1",
            [later_seq],
            |row| row.get(0),
        )?;
        let mut request = decode_request::<Row>(later_seq, &request_bytes)?;
        let mut is_corrected = false;
        for later in &mut request.changes {
            if (&later.table, &later.key) != (&record.table, &record.key) {
                continue;
            }
            let values = if is_blocked { &for_blocked } else { &for_shown };
            for (field, seen) in later.from.iter_mut().filter(|_| is_unsent) {
                if let Some(value) = values.get(field).filter(|it| is_same(seen, &it.named)) {
                    seen.clone_from(&value.actual);
                    is_corrected = true;
                }
            }
            let is_untouched = |field: &String| {
                later.kind == ChangeKind::Update && !later.data.contains_key(field)
            };
            for_blocked.retain(|field, _| is_untouched(field));
            if !is_blocked {
                for_shown.retain(|field, _| is_untouched(field));
            }
        }
        if is_corrected {
            store_request(tx, later_seq, &encode_request(&request)?)?;
        }
    }
    Ok(())
}

/// Later edits of a record that were not refused, in queue order.
fn load_later_edits(
    tx: &Transaction<'_>,
    seq: i64,
    record: &RecordKey,
) -> Result<Vec<(i64, OperationState)>, SyncError> {
    let mut statement = tx.prepare_cached(
        "SELECT DISTINCT o.seq, o.state FROM operation_keys k
         JOIN operations o ON o.seq = k.operation_seq
         WHERE k.table_name = ?1 AND k.row_key = ?2 AND o.seq > ?3 AND o.state <> 'refused'
         ORDER BY o.seq",
    )?;
    let rows = statement.query_map((&record.table, &record.key, seq), |row| {
        Ok((row.get(0)?, row.get::<_, String>(1)?))
    })?;
    rows.map(|row| {
        let (seq, state) = row?;
        Ok((seq, OperationState::parse(&state)?))
    })
    .collect()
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

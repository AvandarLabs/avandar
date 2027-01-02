//! Corrects the values that later edits in the line start from.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::{Connection, Transaction};
use serde_json::Value;

use crate::store::{
    ChangeKind, OperationState, RecordKey, Row, SyncError, WireApplyRequest, WireChange,
    decode_request, encode_request,
};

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
        for (field, seen) in change.from.to_mut() {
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

pub(super) fn record_of(change: &WireChange<Row>) -> RecordKey {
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
    // A request can hold many changes, so each one is read and stored once for
    // all records.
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
            // A shown edit was made without the blocked ones before it, so
            // those end nothing for it.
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

pub(super) fn load_request(
    conn: &Connection,
    seq: i64,
) -> Result<WireApplyRequest<'static, Row>, SyncError> {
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
    }

    #[test]
    fn values_of_another_type_size_or_array_length_are_different() {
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

//! The digest of the child records that go with a deleted record.

use std::collections::BTreeMap;

use rusqlite::Transaction;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::catalog::{Catalog, TableSpec};
use crate::store::{SyncError, format_like_postgres};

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

/// Returns the columns that the digest of a child table covers: its key, and the
/// time of the last change unless an own queued edit will change it. An edit of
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

#[cfg(test)]
mod tests {
    use serde_json::Value;
    use sha2::{Digest, Sha256};

    use super::*;

    #[test]
    fn the_digest_text_is_the_one_of_the_contract() {
        let contract: Value = serde_json::from_str(include_str!("../../../sql/contract.json"))
            .expect("contract JSON");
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
}

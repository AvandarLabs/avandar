//! The tables of the simulated workspace, and what a change does to their rows.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::{Value, json};
use sync_core::{Catalog, Change, ChangeKind, Row};
use uuid::Uuid;

/// Table and key of a record.
pub type RecordKey = (String, String);

pub type Rows = BTreeMap<RecordKey, Row>;

pub const WORKSPACE: Uuid = id(1);
pub const PERSON: Uuid = id(2);

pub const INDIVIDUALS: &str = "individuals";
pub const COMMENTS: &str = "comments";
pub const REACTIONS: &str = "comment_reactions";

/// An editable column and the table that it refers to, if any.
type Column = (&'static str, Option<&'static str>);

/// Every table with its editable columns. A record comes after those that it can
/// refer to.
pub const TABLES: [(&str, &[Column]); 3] = [
    (INDIVIDUALS, &[("name", None)]),
    (
        COMMENTS,
        &[("individual_id", Some(INDIVIDUALS)), ("body_text", None)],
    ),
    (REACTIONS, &[("comment_id", Some(COMMENTS)), ("kind", None)]),
];

/// Stable ID, so that a seed names the same records in every run.
pub const fn id(number: u128) -> Uuid {
    Uuid::from_u128(0x4000_0000_0000_0000_8000_0000_0000_0000 | number)
}

/// The number that [`id`] made an ID from.
pub const fn number(id: Uuid) -> u64 {
    id.as_u64_pair().1 & 0xFFFF_FFFF
}

pub fn catalog() -> Catalog {
    let tables = TABLES.map(|(name, columns)| {
        let key_columns = ["id", "workspace_id"].map(|name| {
            json!({"name": name, "columnType": "uuid", "nullable": false,
                "writePolicy": "insert_optional"})
        });
        let own_columns = columns.iter().map(|(name, target)| {
            let column_type = if target.is_some() { "uuid" } else { "text" };
            json!({"name": name, "columnType": column_type, "nullable": true,
                "writePolicy": "insert_optional_updatable"})
        });
        let foreign_keys = columns.iter().filter_map(|(name, target)| {
            target.map(|target| {
                json!({"columns": [name], "schema": "public", "table": target,
                    "references": ["id"]})
            })
        });
        json!({"name": name, "primaryKey": "id", "writable": true, "deletable": false,
            "scope": {"column": "workspace_id"},
            "foreignKeys": foreign_keys.collect::<Vec<_>>(),
            "columns": key_columns.into_iter().chain(own_columns).collect::<Vec<_>>()})
    });
    let json = json!({"contract": 1, "tables": tables}).to_string();
    Catalog::parse(json.as_bytes(), WORKSPACE, PERSON).expect("valid catalog")
}

pub fn columns_of(table: &str) -> &'static [Column] {
    let found = TABLES.iter().find(|(name, _)| *name == table);
    found.expect("a table of the simulation").1
}

pub fn record_of(change: &Change) -> RecordKey {
    (change.table.clone(), change.key.clone())
}

pub fn changed_records(changes: &[Change]) -> BTreeSet<RecordKey> {
    changes.iter().map(record_of).collect()
}

pub fn created_records(changes: &[Change]) -> BTreeSet<RecordKey> {
    let creates = changes
        .iter()
        .filter(|change| change.kind == ChangeKind::Insert);
    creates.map(record_of).collect()
}

/// Records that the new values refer to.
pub fn referenced_records(changes: &[Change]) -> BTreeSet<RecordKey> {
    let references = changes.iter().flat_map(|change| {
        let columns = columns_of(&change.table).iter();
        columns.filter_map(|(column, target)| {
            let key = change.data.get(*column)?.as_str()?;
            Some((target.as_ref()?.to_string(), key.to_owned()))
        })
    });
    references.collect()
}

/// Puts a change on top of the rows. An edit of a record that is gone changes
/// nothing, and a second create changes only the values that it names.
pub fn apply_change(rows: &mut Rows, change: &Change) {
    let record = record_of(change);
    if let Some(row) = rows.get_mut(&record) {
        row.extend(change.data.clone());
    } else if change.kind == ChangeKind::Insert {
        let mut row = Row::from_iter([
            ("id".to_owned(), json!(change.key)),
            ("workspace_id".to_owned(), json!(WORKSPACE)),
        ]);
        for (column, _) in columns_of(&change.table) {
            row.insert((*column).to_owned(), Value::Null);
        }
        row.extend(change.data.clone());
        rows.insert(record, row);
    }
}

pub fn describe_record((table, key): &RecordKey) -> String {
    let key = Uuid::parse_str(key).expect("a record key");
    format!("{table} {}", number(key))
}

pub fn describe_changes(changes: &[Change]) -> String {
    let changes = changes.iter().map(|change| {
        let kind = match change.kind {
            ChangeKind::Insert => "create",
            ChangeKind::Update => "edit",
            ChangeKind::Delete => "delete",
        };
        let values = change.data.iter().map(|(column, value)| {
            let value = value.as_str().map_or_else(
                || "null".to_owned(),
                |text| {
                    Uuid::parse_str(text)
                        .map_or_else(|_| format!("{text:?}"), |key| number(key).to_string())
                },
            );
            format!("{column}={value}")
        });
        let values = values.collect::<Vec<_>>().join(", ");
        format!("{kind} {} ({values})", describe_record(&record_of(change)))
    });
    changes.collect::<Vec<_>>().join(" and ")
}

//! A server that compares what an edit names with the rows that it holds.

use std::cell::RefCell;
use std::collections::BTreeMap;

use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sync_core::{Core, DeliveryError, Route, Row, Transport, send_next};
use uuid::Uuid;

/// Rows by table and key.
type Rows = BTreeMap<(String, String), Row>;

/// Keeps the last value of every field, and the name of every field or child
/// table whose sender had seen something else.
#[derive(Default)]
pub struct SavedRows {
    rows: RefCell<Rows>,
    conflicts: RefCell<Vec<String>>,
}

impl SavedRows {
    /// Starts a server that holds these rows.
    pub fn holding(rows: &[(&str, Value)]) -> Self {
        let server = Self::default();
        for (table, row) in rows {
            server.put(table, row);
        }
        server
    }

    /// Stores a row as somebody else left it.
    pub fn put(&self, table: &str, row: &Value) {
        let key = row["id"].as_str().expect("a key").to_owned();
        let row = row.as_object().expect("a row").clone();
        self.rows.borrow_mut().insert((table.to_owned(), key), row);
    }

    /// Reads one stored value, or None when the record or column is absent.
    pub fn value(&self, table: &str, key: Uuid, column: &str) -> Option<Value> {
        let rows = self.rows.borrow();
        let row = rows.get(&(table.to_owned(), key.to_string()))?;
        row.get(column).cloned()
    }

    /// Removes a record with every row that refers to it.
    pub fn remove_with_children(&self, table: &str, key: Uuid) {
        let key = key.to_string();
        let mut rows = self.rows.borrow_mut();
        rows.remove(&(table.to_owned(), key.clone()));
        rows.retain(|_, row| row.values().all(|value| *value != json!(key)));
    }

    /// Sends every edit that may be sent, and returns what did not match.
    pub fn take_all(&self, core: &mut Core) -> Vec<String> {
        while core.next_pending_bytes().expect("next bytes").is_some() {
            send_next(core, self).expect("settle the edit");
        }
        self.conflicts.take()
    }

    fn apply(&self, change: &Value) -> Result<(), &'static str> {
        let text = |name: &str| change[name].as_str().expect("text").to_owned();
        let record = (text("table"), text("key"));
        let kind = text("kind");
        let mut rows = self.rows.borrow_mut();
        let current = rows.get(&record).cloned();
        if kind != "insert" && current.is_none() {
            return Err("deleted");
        }
        let current = current.unwrap_or_default();
        let empty = Row::new();
        let from = change["from"].as_object().unwrap_or(&empty);
        let differs = |(column, seen): &(&String, &Value)| current.get(*column) != Some(*seen);
        let changed_fields = from
            .iter()
            .filter(differs)
            .map(|(column, _)| column.clone());
        let mut changed: Vec<_> = changed_fields.collect();
        let children = change["children"].as_array().into_iter().flatten();
        for child in children {
            if child["digest"] != json!(digest_children(&rows, child, &record.1)) {
                changed.push(child["table"].as_str().expect("a table").to_owned());
            }
        }
        if !changed.is_empty() && change["onlyIfUnchanged"] == json!(true) {
            return Err("changed");
        }
        self.conflicts.borrow_mut().extend(changed);
        if kind == "delete" {
            rows.remove(&record);
            return Ok(());
        }
        let mut row = current;
        row.extend(change["data"].as_object().expect("values").clone());
        row.insert("id".to_owned(), json!(record.1));
        if row.contains_key("updated_at") {
            row.insert(
                "updated_at".to_owned(),
                json!("2027-02-02T02:02:02.5+00:00"),
            );
        }
        rows.insert(record, row);
        drop(rows);
        Ok(())
    }
}

impl Transport for SavedRows {
    fn request(&self, route: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        assert_eq!(route, Route::Apply, "this server answers no pull");
        let request: Value = serde_json::from_slice(bytes).expect("request JSON");
        let changes = request["changes"].as_array().expect("changes").iter();
        let result: Result<Vec<()>, _> = changes.map(|change| self.apply(change)).collect();
        let id = &request["operationId"];
        let reply = match result {
            Ok(_) => json!({"operationId": id, "status": "accepted", "rows": {}}),
            Err(reason) => json!({"operationId": id, "status": "refused", "reason": reason}),
        };
        Ok(reply.to_string().into_bytes())
    }
}

/// The digest of the rows that refer to a record, over the named columns. All
/// their values are text without special characters.
fn digest_children(rows: &Rows, child: &Value, key: &str) -> String {
    let columns = child["columns"].as_array().expect("columns");
    let link = child["column"].as_str().expect("a column");
    let children = rows
        .iter()
        .filter(|((table, _), row)| child["table"] == json!(table) && row[link] == json!(key));
    let mut texts: Vec<_> = children
        .map(|(_, row)| {
            let values = columns.iter().map(|column| {
                let column = column.as_str().expect("a column");
                format!("\"{column}\": {}", row[column])
            });
            format!("{{{}}}", values.collect::<Vec<_>>().join(", "))
        })
        .collect();
    texts.sort();
    let digest = Sha256::digest(format!("[{}]", texts.join(", ")).as_bytes());
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

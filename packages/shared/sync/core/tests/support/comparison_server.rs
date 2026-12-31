//! In-memory server that answers pull contract 1 without a database.

#![allow(dead_code, reason = "each test binary uses a different part")]

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::sync::Mutex;

use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sync_core::{DeliveryError, Route, Transport};
use uuid::Uuid;

type HeldKeys = BTreeMap<String, String>;

/// Rows one person can read, with the versions and limits of a real server.
pub struct ServerRows {
    pub server_id: Uuid,
    pub max_changes: usize,
    tables: BTreeMap<String, BTreeMap<String, (String, Value)>>,
    next_version: u64,
}

impl ServerRows {
    pub fn new() -> Self {
        Self {
            server_id: Uuid::new_v4(),
            max_changes: 1000,
            tables: BTreeMap::new(),
            next_version: 1000,
        }
    }

    /// Stores a row under a fresh version, as every server write does.
    pub fn put(&mut self, table: &str, row: Value) {
        self.next_version += 1;
        let version = self.next_version.to_string();
        self.put_version(table, row, &version);
    }

    pub fn put_version(&mut self, table: &str, row: Value, version: &str) {
        let key = row["id"].as_str().expect("row id").to_owned();
        self.tables
            .entry(table.to_owned())
            .or_default()
            .insert(key, (version.to_owned(), row));
    }

    pub fn remove(&mut self, table: &str, key: &str) {
        self.tables
            .get_mut(table)
            .and_then(|rows| rows.remove(key))
            .expect("remove a stored row");
    }

    /// Rows an ordinary read returns, in key order.
    pub fn rows(&self, table: &str) -> Vec<Value> {
        self.tables.get(table).map_or_else(Vec::new, |rows| {
            rows.values().map(|(_, row)| row.clone()).collect()
        })
    }

    fn answer(&self, request: &Value) -> Value {
        assert_eq!(request["contract"], 1);
        let groups = request["groups"].as_object().expect("requested relations");
        if request["serverId"] != json!(self.server_id) {
            return json!({"serverId": self.server_id, "changes": {}, "gone": {},
                "more": {}, "complete": false});
        }
        let mut sent = 0;
        let mut changes = BTreeMap::new();
        let mut gone = BTreeMap::new();
        let mut more: BTreeMap<&String, Vec<u8>> = BTreeMap::new();
        for (table, relation) in groups {
            let held: HeldKeys = request["keys"]
                .get(table)
                .map_or_else(BTreeMap::new, |keys| {
                    serde_json::from_value(keys.clone()).expect("key versions")
                });
            let empty = BTreeMap::new();
            let current = self.tables.get(table).unwrap_or(&empty);
            let mut added = Vec::new();
            let mut removed: Vec<&String> = Vec::new();
            let mut unfinished = Vec::new();
            for group in 0..=u8::MAX {
                let listed: BTreeMap<_, _> = held
                    .iter()
                    .filter(|(key, _)| group_of(key) == group)
                    .collect();
                let rows: Vec<_> = current
                    .iter()
                    .filter(|(key, _)| group_of(key) == group)
                    .collect();
                let digest = relation["digests"].get(group.to_string());
                if let (Some(digest), true) = (digest, listed.is_empty()) {
                    let entries = rows.iter().map(|(key, (version, _))| (*key, version));
                    if *digest != json!(digest_of(entries)) {
                        unfinished.push(group);
                    }
                    continue;
                }
                removed.extend(
                    listed
                        .keys()
                        .copied()
                        .filter(|key| !current.contains_key(*key)),
                );
                for (key, (version, row)) in rows {
                    if listed.get(key).copied() == Some(version) {
                        continue;
                    }
                    if sent < self.max_changes {
                        sent += 1;
                        added.push(json!({"key": key, "version": version, "row": row}));
                    } else if unfinished.last() != Some(&group) {
                        unfinished.push(group);
                    }
                }
            }
            changes.insert(table, added);
            gone.insert(table, json!(removed));
            if !unfinished.is_empty() {
                more.insert(table, unfinished);
            }
        }
        json!({"serverId": self.server_id, "changes": changes, "gone": gone,
            "complete": more.is_empty(), "more": more})
    }
}

type BeforeAnswer = Box<dyn FnMut(usize, &mut ServerRows) -> Result<(), DeliveryError> + Send>;

/// Transport to one [`ServerRows`] that records every request.
pub struct ComparisonServer {
    rows: Mutex<ServerRows>,
    requests: Mutex<Vec<Vec<u8>>>,
    before_answer: Mutex<BeforeAnswer>,
}

impl ComparisonServer {
    pub fn new(rows: ServerRows) -> Self {
        Self {
            rows: Mutex::new(rows),
            requests: Mutex::new(Vec::new()),
            before_answer: Mutex::new(Box::new(|_, _| Ok(()))),
        }
    }

    pub fn edit<T>(&self, change: impl FnOnce(&mut ServerRows) -> T) -> T {
        change(&mut self.rows.lock().expect("server rows"))
    }

    /// Runs before each answer with the number of requests received so far.
    pub fn before_answer(
        &self,
        hook: impl FnMut(usize, &mut ServerRows) -> Result<(), DeliveryError> + Send + 'static,
    ) {
        *self.before_answer.lock().expect("answer hook") = Box::new(hook);
    }

    /// Requests received since the last call, in order.
    pub fn take_requests(&self) -> Vec<Value> {
        std::mem::take(&mut *self.requests.lock().expect("requests"))
            .iter()
            .map(|bytes| serde_json::from_slice(bytes).expect("request JSON"))
            .collect()
    }
}

impl Transport for ComparisonServer {
    fn request(&self, route: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        assert_eq!(route, Route::Pull);
        let count = {
            let mut requests = self.requests.lock().expect("requests");
            requests.push(bytes.to_vec());
            requests.len()
        };
        let mut rows = self.rows.lock().expect("server rows");
        (self.before_answer.lock().expect("answer hook"))(count, &mut rows)?;
        let request: Value = serde_json::from_slice(bytes).expect("request JSON");
        if !request["groups"].is_object() {
            return Err(DeliveryError::never_sent("invalid pull request"));
        }
        Ok(serde_json::to_vec(&rows.answer(&request)).expect("reply JSON"))
    }
}

pub fn group_of(key: &str) -> u8 {
    Sha256::digest(key.as_bytes())[0]
}

fn digest_of<'a>(entries: impl Iterator<Item = (&'a String, &'a String)>) -> String {
    let mut hasher = Sha256::new();
    for (key, version) in entries {
        hasher.update(format!("{key} {version}\n"));
    }
    hasher
        .finalize()
        .iter()
        .fold(String::new(), |mut hex, byte| {
            write!(hex, "{byte:02x}").expect("write to a string");
            hex
        })
}

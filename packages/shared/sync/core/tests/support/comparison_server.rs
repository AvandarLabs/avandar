//! In-memory server that answers pull contract 1 without a database.

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::sync::Mutex;

use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sync_core::{DeliveryError, Route, Transport};
use uuid::Uuid;

type HeldKeys = BTreeMap<String, String>;

/// How one relation differs from what a request says the computer holds.
#[derive(Default)]
struct Difference {
    added: Vec<Value>,
    removed: Vec<String>,
    unfinished: Vec<u8>,
}

/// Rows one person can read, with the versions and limits of a real server.
pub struct ServerRows {
    pub server_id: Uuid,
    pub max_changes: usize,
    pub(crate) tables: BTreeMap<String, BTreeMap<String, (String, Value)>>,
}

impl ServerRows {
    pub fn new() -> Self {
        Self {
            server_id: Uuid::new_v4(),
            max_changes: 1000,
            tables: BTreeMap::new(),
        }
    }

    pub fn put_version(&mut self, table: &str, row: Value, version: &str) {
        let key = row["id"].as_str().expect("row id").to_owned();
        self.tables
            .entry(table.to_owned())
            .or_default()
            .insert(key, (version.to_owned(), row));
    }

    /// Compares one requested relation, counting its rows into `sent`.
    fn compare(
        &self,
        table: &str,
        relation: &Value,
        request: &Value,
        sent: &mut usize,
    ) -> Difference {
        let held: HeldKeys = request["keys"]
            .get(table)
            .map_or_else(BTreeMap::new, |keys| {
                serde_json::from_value(keys.clone()).expect("key versions")
            });
        let empty = BTreeMap::new();
        let current = self.tables.get(table).unwrap_or(&empty);
        let mut difference = Difference::default();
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
                    difference.unfinished.push(group);
                }
                continue;
            }
            difference.removed.extend(
                listed
                    .keys()
                    .filter(|key| !current.contains_key(**key))
                    .map(|key| (*key).clone()),
            );
            for (key, (version, row)) in rows {
                if listed.get(key).copied() == Some(version) {
                    continue;
                }
                if *sent < self.max_changes {
                    *sent += 1;
                    difference
                        .added
                        .push(json!({"key": key, "version": version, "row": row}));
                } else if difference.unfinished.last() != Some(&group) {
                    difference.unfinished.push(group);
                }
            }
        }
        difference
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
            let difference = self.compare(table, relation, request, &mut sent);
            changes.insert(table, difference.added);
            gone.insert(table, json!(difference.removed));
            if !difference.unfinished.is_empty() {
                more.insert(table, difference.unfinished);
            }
        }
        json!({"serverId": self.server_id, "changes": changes, "gone": gone,
            "complete": more.is_empty(), "more": more})
    }
}

type BeforeAnswer = Box<dyn FnMut(usize, &mut ServerRows) -> Result<(), DeliveryError> + Send>;

/// Transport to one [`ServerRows`] that records every request.
pub struct ComparisonServer {
    pub(crate) rows: Mutex<ServerRows>,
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
        let num_requests = {
            let mut requests = self.requests.lock().expect("requests");
            requests.push(bytes.to_vec());
            requests.len()
        };
        let mut rows = self.rows.lock().expect("server rows");
        (self.before_answer.lock().expect("answer hook"))(num_requests, &mut rows)?;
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

//! A small server in memory with rows, receipts and the pull contract.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::{Value, json};
use sync_core::{Change, ChangeKind, PullResponse, Route, Transport};
use uuid::Uuid;

use super::Rule;
use super::comparison_server::{ComparisonServer, ServerRows};
use super::records::{
    RecordKey, Rows, apply_change, changed_records, record_of, referenced_records,
};

/// The first answer to an operation, which every repeat gets again.
struct Receipt {
    request: Vec<u8>,
    reply: Vec<u8>,
}

pub struct Server {
    rule: Rule,
    rows: Rows,
    /// Answers pulls. It holds the same rows with their versions.
    pulls: ComparisonServer,
    last_version: u64,
    receipts: BTreeMap<Uuid, Receipt>,
    /// How often each operation changed the rows.
    num_applied: BTreeMap<Uuid, u32>,
    /// Every record that has existed.
    known: BTreeSet<RecordKey>,
}

impl Server {
    pub fn new(rule: Rule, server_id: Uuid, max_changes_per_page: usize) -> Self {
        let mut rows = ServerRows::new();
        rows.server_id = server_id;
        rows.max_changes = max_changes_per_page;
        Self {
            rule,
            rows: Rows::new(),
            pulls: ComparisonServer::new(rows),
            last_version: 0,
            receipts: BTreeMap::new(),
            num_applied: BTreeMap::new(),
            known: BTreeSet::new(),
        }
    }

    pub const fn rows(&self) -> &Rows {
        &self.rows
    }

    pub fn has_known(&self, record: &RecordKey) -> bool {
        self.known.contains(record)
    }

    /// An operation that changed the rows more than once, if there is one.
    pub fn find_applied_twice(&self) -> Option<Uuid> {
        let mut applied = self.num_applied.iter();
        applied.find(|(_, count)| **count > 1).map(|(id, _)| *id)
    }

    pub fn num_applied(&self, operation: Uuid) -> u32 {
        self.num_applied.get(&operation).copied().unwrap_or(0)
    }

    /// Answers a request on [`Route::Apply`]. Both the changed rows and the
    /// receipt are stored, or neither is.
    pub fn apply(&mut self, request: &[u8], is_refused: bool) -> Vec<u8> {
        let body: Value = serde_json::from_slice(request).expect("request JSON");
        let id: Uuid = serde_json::from_value(body["operationId"].clone()).expect("operation ID");
        if let Some(receipt) = self.receipts.get(&id)
            && self.rule != Rule::ServerForgetsReceipts
        {
            assert_eq!(receipt.request, request, "an ID stands for one request");
            return receipt.reply.clone();
        }
        let changes: Vec<Change> =
            serde_json::from_value(body["changes"].clone()).expect("changes");
        let result = if is_refused {
            Err("constraint_violation")
        } else {
            self.change_rows(&changes)
        };
        let reply = match result {
            Ok(()) => {
                *self.num_applied.entry(id).or_default() += 1;
                json!({"operationId": id, "status": "accepted", "rows": {}})
            }
            Err(reason) => json!({"operationId": id, "status": "refused", "reason": reason}),
        };
        let reply = reply.to_string().into_bytes();
        let receipt = Receipt {
            request: request.to_vec(),
            reply: reply.clone(),
        };
        self.receipts.insert(id, receipt);
        reply
    }

    fn change_rows(&mut self, changes: &[Change]) -> Result<(), &'static str> {
        let mut rows = self.rows.clone();
        for change in changes {
            let exists = rows.contains_key(&record_of(change));
            match change.kind {
                ChangeKind::Insert if exists => return Err("conflict"),
                ChangeKind::Update if !exists => return Err("unavailable"),
                ChangeKind::Insert | ChangeKind::Update => apply_change(&mut rows, change),
                ChangeKind::Delete => unreachable!("no schedule deletes offline"),
            }
        }
        let references = referenced_records(changes);
        if references.iter().any(|record| !rows.contains_key(record)) {
            return Err("invalid_reference");
        }
        self.rows = rows;
        let is_hidden_from_pulls = self.rule == Rule::PullMissesAcceptedEdits;
        self.publish(&changed_records(changes), !is_hidden_from_pulls);
        Ok(())
    }

    /// Changes rows without an operation, as a web client does.
    pub fn edit(&mut self, change: &Change) {
        apply_change(&mut self.rows, change);
        let has_new_version = self.rule != Rule::WebEditKeepsTheVersion;
        self.publish(
            &changed_records(std::slice::from_ref(change)),
            has_new_version,
        );
    }

    /// Removes a record with everything that refers to it.
    pub fn delete(&mut self, record: &RecordKey) {
        self.rows.remove(record);
        self.publish(&BTreeSet::from([record.clone()]), true);
        let (_, key) = record;
        let children: Vec<_> = self
            .rows
            .iter()
            .filter(|((_, child_key), row)| {
                child_key != key && row.values().any(|value| value == key)
            })
            .map(|(child, _)| child.clone())
            .collect();
        for child in children {
            self.delete(&child);
        }
    }

    /// Makes changed rows part of the next answer to a pull.
    fn publish(&mut self, records: &BTreeSet<RecordKey>, has_new_version: bool) {
        let mut published = self.pulls.rows.lock().expect("server rows");
        for record in records {
            let (table, key) = record;
            let Some(row) = self.rows.get(record) else {
                published
                    .tables
                    .entry(table.clone())
                    .or_default()
                    .remove(key);
                continue;
            };
            self.known.insert(record.clone());
            let held = published.tables.get(table).and_then(|rows| rows.get(key));
            let version = match held {
                Some((version, _)) if !has_new_version => version.clone(),
                _ => {
                    self.last_version += 1;
                    self.last_version.to_string()
                }
            };
            published.put_version(table, json!(row), &version);
        }
    }

    /// Answers a request on [`Route::Pull`], and returns the rows at that moment.
    pub fn answer_pull(&self, request: &[u8]) -> (PullResponse, Rows) {
        let reply = self.pulls.request(Route::Pull, request);
        // Only other tests look at the recorded requests.
        self.pulls.take_requests();
        let reply = reply.expect("an answer to the pull");
        let response = PullResponse::parse(&reply).expect("a pull reply");
        (response, self.rows.clone())
    }
}

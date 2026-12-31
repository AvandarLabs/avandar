//! Changes to the rows of a [`ComparisonServer`], as other people make them.

use std::sync::atomic::{AtomicU64, Ordering};

use serde_json::Value;

use super::comparison_server::{ComparisonServer, ServerRows};

/// Above every version that a test sets by hand.
static LAST_VERSION: AtomicU64 = AtomicU64::new(1000);

impl ServerRows {
    /// Stores a row under a fresh version, as every server write does.
    pub fn put(&mut self, table: &str, row: Value) {
        let version = LAST_VERSION.fetch_add(1, Ordering::SeqCst) + 1;
        self.put_version(table, row, &version.to_string());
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
}

impl ComparisonServer {
    pub fn edit<T>(&self, change: impl FnOnce(&mut ServerRows) -> T) -> T {
        change(&mut self.rows.lock().expect("server rows"))
    }
}

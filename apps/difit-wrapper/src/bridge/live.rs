//! State the bridge shares with the web shell and TUI.
//!
//! Shares log lines, the latest readable canonical document, unplaced threads,
//! and the last browser diff query.

use std::collections::HashSet;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use crate::protocol::threads::ThreadsDoc;

/// Everything shared.
#[derive(Debug, Default)]
pub struct LiveState {
    /// Lines for the difit pane, oldest first.
    pub logs: Vec<String>,
    /// Why threads.json is read-only, when it is.
    pub threads_notice: Option<String>,
    /// The latest writable canonical document; `None` while read-only or disabled.
    pub canonical: Option<ThreadsDoc>,
    /// Open file and diff threads the current diff cannot show.
    pub unplaced: HashSet<String>,
    /// The query string of difit's last `/api/diff` request.
    pub diff_query: String,
}

/// A cloneable handle to [`LiveState`].
#[derive(Debug, Clone, Default)]
pub struct BridgeLive(Arc<Mutex<LiveState>>);

impl BridgeLive {
    /// Read under the lock.
    pub fn read<T>(&self, read: impl FnOnce(&LiveState) -> T) -> T {
        read(&self.lock())
    }

    /// Change under the lock.
    pub fn update<T>(&self, change: impl FnOnce(&mut LiveState) -> T) -> T {
        change(&mut self.lock())
    }

    /// Queue a line for the difit pane.
    pub fn log(&self, line: impl Into<String>) {
        self.lock().logs.push(line.into());
    }

    /// Take every queued line.
    #[must_use]
    pub fn take_logs(&self) -> Vec<String> {
        std::mem::take(&mut self.lock().logs)
    }

    fn lock(&self) -> MutexGuard<'_, LiveState> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn logs_drain_once() {
        let live = BridgeLive::default();
        live.log("one");
        live.log("two");
        assert_eq!(live.take_logs(), ["one", "two"]);
        assert!(live.take_logs().is_empty());
    }
}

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
    pub(super) dispatch_paused: bool,
    /// Open file and diff threads the current diff cannot show.
    pub unplaced: HashSet<String>,
    /// The query string of difit's last `/api/diff` request.
    pub diff_query: String,
    /// Changes when difit selects a different comment session.
    pub selection_revision: u64,
    comment_selection: Option<[String; 3]>,
    requested_selection: Option<[String; 3]>,
    selection_uncertain: bool,
}

/// A cloneable handle to [`LiveState`].
#[derive(Debug, Clone, Default)]
pub struct BridgeLive {
    state: Arc<Mutex<LiveState>>,
    comment_save: Arc<Mutex<()>>,
}

impl BridgeLive {
    /// Publish the selection returned by difit while the comment gate is held.
    pub fn record_diff_selection(&self, query: &str, body: &[u8]) {
        let selection = serde_json::from_slice::<SelectedDiff>(body).ok();
        self.update(|live| {
            if let Some(diff) = selection {
                let resolved = [
                    diff.base_commitish,
                    diff.target_commitish,
                    diff.requested_base_mode.clone(),
                ];
                if live.comment_selection.as_ref() != Some(&resolved) {
                    live.selection_revision += 1;
                    live.dispatch_paused = true;
                    live.comment_selection = Some(resolved);
                }
                live.requested_selection = Some([
                    diff.requested_base_commitish,
                    diff.requested_target_commitish,
                    diff.requested_base_mode,
                ]);
                live.selection_uncertain = false;
            }
            if !query.is_empty() {
                query.clone_into(&mut live.diff_query);
            }
        });
    }

    /// Invalidate the previous server's selection before restarting difit.
    pub fn invalidate_selection(&self) {
        self.update(|live| {
            live.selection_revision += 1;
            live.dispatch_paused = true;
            live.comment_selection = None;
            live.requested_selection = None;
            live.selection_uncertain = false;
            live.diff_query.clear();
        });
    }

    /// After an interrupted selection request, wait for a confirmed comparison
    /// if the previous selection was never identified.
    pub fn selection_request_failed(&self) {
        self.update(|live| {
            if live.comment_selection.is_none() {
                live.selection_uncertain = true;
                live.dispatch_paused = true;
                live.selection_revision += 1;
            }
        });
    }

    /// Explicit difit comment query fields for the selected comparison.
    /// An unknown selection is usable only before any interrupted diff request.
    #[must_use]
    pub fn comment_query(&self) -> Option<Vec<(&'static str, String)>> {
        self.read(|live| {
            if live.selection_uncertain {
                return None;
            }
            Some(
                live.comment_selection
                    .clone()
                    .map_or_else(Vec::new, |selection| {
                        ["base", "target", "baseMode"]
                            .into_iter()
                            .zip(selection)
                            .collect()
                    }),
            )
        })
    }

    /// Fill omitted browser diff fields from its last successful request.
    pub(crate) fn requested_diff_fields(&self, query: &str) -> Vec<(&'static str, String)> {
        let has_field = |field| {
            query
                .split('&')
                .any(|pair| pair.split_once('=').is_some_and(|(key, _)| key == field))
        };
        let changes_refs = has_field("base") || has_field("target");
        self.read(|live| {
            live.requested_selection
                .iter()
                .flat_map(|selection| ["base", "target", "baseMode"].into_iter().zip(selection))
                .filter(|(key, _)| !has_field(*key) && (*key != "baseMode" || !changes_refs))
                .map(|(key, value)| (key, value.clone()))
                .collect()
        })
    }

    /// Pause delivery until canonical reconciliation publishes a current view.
    pub(crate) fn pause_dispatch(&self) {
        self.update(|live| live.dispatch_paused = true);
    }

    /// Read the reconciled document while delivery is allowed.
    pub(crate) fn read_dispatch_document<T>(
        &self,
        read: impl FnOnce(&ThreadsDoc) -> T,
    ) -> Option<T> {
        self.read(|live| {
            if live.dispatch_paused {
                return None;
            }
            live.canonical.as_ref().map(read)
        })
    }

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

    /// Serialize browser saves and bridge compare-before-save requests.
    pub fn lock_comment_save(&self) -> MutexGuard<'_, ()> {
        self.comment_save
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }

    fn lock(&self) -> MutexGuard<'_, LiveState> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct SelectedDiff {
    base_commitish: String,
    target_commitish: String,
    #[serde(default)]
    requested_base_commitish: String,
    #[serde(default)]
    requested_target_commitish: String,
    #[serde(default)]
    requested_base_mode: String,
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

    #[test]
    fn invalidating_difit_advances_the_selection_before_a_new_diff_request() {
        let live = BridgeLive::default();
        live.record_diff_selection(
            "base=B",
            br#"{"baseCommitish":"B","targetCommitish":"HEAD"}"#,
        );
        let before = live.read(|state| state.selection_revision);
        live.invalidate_selection();
        live.read(|state| {
            assert!(state.selection_revision > before);
            assert!(state.diff_query.is_empty());
        });
    }

    #[test]
    fn a_failed_diff_request_never_redirects_the_known_comment_query() {
        let live = BridgeLive::default();
        live.selection_request_failed();
        assert!(live.comment_query().is_none());
        live.record_diff_selection(
            "base=base%2Fbranch",
            br#"{"baseCommitish":"base/branch","targetCommitish":"HEAD","requestedBaseMode":"merge-base"}"#,
        );
        live.selection_request_failed();
        assert_eq!(
            live.comment_query(),
            Some(vec![
                ("base", "base/branch".into()),
                ("target", "HEAD".into()),
                ("baseMode", "merge-base".into()),
            ])
        );
    }
}

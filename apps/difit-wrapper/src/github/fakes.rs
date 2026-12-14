//! Test doubles for the GitHub sync pass: a stateful GitHub, a checkout, and
//! a difit editor that only record and simulate.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use anyhow::{Result, bail};

use crate::difit::editor::{DifitEdit, DifitEditor};
use crate::difit::imports::Snapshot;
use crate::github::anchor::NewComment;
use crate::github::checkout::{Checkout, Relation, Unstash};
use crate::github::client::GithubApi;
use crate::github::graphql::{Posted, RemoteComment, RemoteState, RemoteThread};
use crate::github::registry::{Registry, SyncStatus, SyncedComment};
use crate::github::session::{PullRequest, ReviewEvent};

type Log = Arc<Mutex<Vec<String>>>;

/// The difit snapshot `json` describes.
pub fn snapshot_from_json(json: &str) -> Snapshot {
    serde_json::from_str(json).expect("valid snapshot")
}

/// A registry holding `entries`, keyed by difit message id.
pub fn registry_from_entries(entries: &[(&str, SyncedComment)]) -> Registry {
    Registry {
        comments: entries
            .iter()
            .map(|(id, entry)| ((*id).to_owned(), entry.clone()))
            .collect(),
        ..Registry::default()
    }
}

/// A registry entry for comment `node` already on GitHub in thread `T1`.
pub fn synced_comment_on_github(
    status: SyncStatus,
    node: &str,
    root: bool,
    body: &str,
) -> SyncedComment {
    SyncedComment {
        status,
        node_id: Some(node.to_owned()),
        thread_id: Some("T1".to_owned()),
        root,
        body: Some(body.to_owned()),
        ..SyncedComment::pending()
    }
}

/// A stateful stand-in for GitHub: it keeps the pending review and every
/// thread added to it, like the real PR would.
#[derive(Clone, Default)]
pub struct FakeGithub {
    pub log: Log,
    pub no_pr: bool,
    pub pr_lookup_error: Option<String>,
    pub on_resolve: Option<Arc<dyn Fn() + Send + Sync>>,
    pub author: Option<String>,
    pub fail_thread: bool,
    pub fail_update: bool,
    /// While set, every call fails the way `gh` does with no network.
    pub offline: Arc<AtomicBool>,
    pub review: Arc<Mutex<Option<String>>>,
    pub remote: Arc<Mutex<RemoteState>>,
}

impl FakeGithub {
    /// Every GitHub call made so far, in order.
    pub fn calls(&self) -> Vec<String> {
        self.log.lock().unwrap().clone()
    }
    /// Take the network down (`true`) or bring it back.
    pub fn set_offline(&self, offline: bool) {
        self.offline.store(offline, Ordering::SeqCst);
    }
    fn reach(&self) -> Result<()> {
        if self.offline.load(Ordering::SeqCst) {
            bail!(
                "error connecting to api.github.com\ncheck your internet connection or https://githubstatus.com"
            );
        }
        Ok(())
    }
    fn note(&self, call: impl Into<String>) {
        self.log.lock().unwrap().push(call.into());
    }
    fn comment(node: &str, body: &str) -> RemoteComment {
        RemoteComment {
            node_id: node.to_owned(),
            body: body.to_owned(),
            url: format!("https://x/{node}"),
            author: "jpsyx".to_owned(),
            viewer_did_author: true,
            pending: true,
            created_at: "t0".to_owned(),
            updated_at: "t0".to_owned(),
        }
    }
    fn each_comment(&self, change: impl FnMut(&mut RemoteComment)) {
        self.remote
            .lock()
            .unwrap()
            .threads
            .iter_mut()
            .flat_map(|thread| thread.comments.iter_mut())
            .for_each(change);
    }
}

impl GithubApi for FakeGithub {
    fn resolve_pr(&self) -> Result<PullRequest> {
        self.reach()?;
        if let Some(hook) = &self.on_resolve {
            hook();
        }
        if let Some(reason) = &self.pr_lookup_error {
            bail!("{reason}");
        }
        if self.no_pr {
            bail!("no pull requests found for branch \"feat/x\"");
        }
        Ok(PullRequest {
            number: 7,
            url: "https://github.com/o/r/pull/7".to_owned(),
            node_id: "PR_7".to_owned(),
            head_sha: "head".to_owned(),
            base_ref: "develop".to_owned(),
            author: self.author.clone().unwrap_or_else(|| "alice".to_owned()),
        })
    }
    fn viewer(&self) -> Result<String> {
        self.reach()?;
        Ok("jpsyx".to_owned())
    }
    fn pending_review(&self, _pr: &PullRequest) -> Result<Option<String>> {
        self.reach()?;
        Ok(self.review.lock().unwrap().clone())
    }
    fn create_review(&self, _pr: &PullRequest) -> Result<String> {
        self.reach()?;
        self.note("create_review");
        *self.review.lock().unwrap() = Some("R1".to_owned());
        Ok("R1".to_owned())
    }
    fn add_thread(&self, review: &str, comment: &NewComment) -> Result<Posted> {
        self.reach()?;
        self.note(format!(
            "add_thread {review} {}:{}",
            comment.path, comment.line
        ));
        if self.fail_thread {
            bail!("Line could not be resolved");
        }
        self.remote.lock().unwrap().threads.push(RemoteThread {
            node_id: "T1".to_owned(),
            resolved: false,
            path: comment.path.clone(),
            side: comment.side,
            line: comment.line,
            start_line: comment.start_line,
            comments: vec![Self::comment("C1", &comment.body)],
            complete: true,
        });
        Ok(Posted {
            node_id: "C1".to_owned(),
            thread_id: "T1".to_owned(),
            url: "https://x/C1".to_owned(),
        })
    }
    fn add_reply(&self, review: &str, thread_id: &str, body: &str) -> Result<Posted> {
        self.reach()?;
        self.note(format!("add_reply {review} {thread_id}"));
        let mut remote = self.remote.lock().unwrap();
        if let Some(thread) = remote.threads.iter_mut().find(|t| t.node_id == thread_id) {
            thread.comments.push(Self::comment("C2", body));
        }
        drop(remote);
        Ok(Posted {
            node_id: "C2".to_owned(),
            thread_id: thread_id.to_owned(),
            url: "https://x/C2".to_owned(),
        })
    }
    fn update(&self, node_id: &str, body: &str) -> Result<()> {
        self.reach()?;
        self.note(format!("update {node_id} {body}"));
        if self.fail_update {
            bail!("GitHub refused the edit");
        }
        self.each_comment(|comment| {
            if comment.node_id == node_id {
                body.clone_into(&mut comment.body);
            }
        });
        Ok(())
    }
    fn delete(&self, node_id: &str) -> Result<()> {
        self.reach()?;
        self.note(format!("delete {node_id}"));
        for thread in &mut self.remote.lock().unwrap().threads {
            thread.comments.retain(|c| c.node_id != node_id);
        }
        Ok(())
    }
    fn resolve(&self, thread_id: &str) -> Result<()> {
        self.reach()?;
        self.note(format!("resolve {thread_id}"));
        for thread in &mut self.remote.lock().unwrap().threads {
            if thread.node_id == thread_id {
                thread.resolved = true;
            }
        }
        Ok(())
    }
    fn submit(
        &self,
        _pr: &PullRequest,
        review: &str,
        event: ReviewEvent,
        body: &str,
    ) -> Result<()> {
        self.reach()?;
        self.note(format!("submit {review} {} {body}", event.as_github()));
        *self.review.lock().unwrap() = None;
        self.each_comment(|comment| comment.pending = false);
        Ok(())
    }
    fn set_viewed(&self, _pr: &PullRequest, path: &str, viewed: bool) -> Result<()> {
        self.reach()?;
        self.note(format!("viewed {path} {viewed}"));
        Ok(())
    }
    fn fetch(&self, _pr: &PullRequest) -> Result<RemoteState> {
        self.reach()?;
        self.note("fetch");
        let mut remote = self.remote.lock().unwrap().clone();
        remote.has_pending_review = self.review.lock().unwrap().is_some();
        if remote.head_sha.is_empty() {
            "head".clone_into(&mut remote.head_sha);
        }
        Ok(remote)
    }
}

/// A checkout with a fixed relation to the PR head and a settable HEAD. It
/// records each stash and restore, and restoring reports `conflicts` (if any).
#[derive(Clone)]
pub struct FakeCheckout {
    pub head: Arc<Mutex<String>>,
    pub relation: Relation,
    pub clean: bool,
    pub conflicts: Arc<Mutex<Vec<String>>>,
    pub stash_log: Log,
}

impl FakeCheckout {
    pub fn stash_calls(&self) -> Vec<String> {
        self.stash_log.lock().unwrap().clone()
    }
}

impl Checkout for FakeCheckout {
    fn head(&self) -> Option<String> {
        Some(self.head.lock().unwrap().clone())
    }
    fn fetch_pr(&self, _number: u64) -> Result<()> {
        Ok(())
    }
    fn relation(&self, _sha: &str) -> Result<Relation> {
        Ok(self.relation)
    }
    fn is_clean(&self) -> bool {
        self.clean
    }
    fn fast_forward(&self, sha: &str) -> Result<()> {
        sha.clone_into(&mut self.head.lock().unwrap());
        Ok(())
    }
    fn stash(&self) -> Result<bool> {
        self.stash_log.lock().unwrap().push("stash".to_owned());
        Ok(!self.clean)
    }
    fn pop_stash(&self) -> Result<Unstash> {
        self.stash_log.lock().unwrap().push("pop".to_owned());
        let conflicts = self.conflicts.lock().unwrap().clone();
        Ok(if conflicts.is_empty() {
            Unstash::Applied
        } else {
            Unstash::Conflicts(conflicts)
        })
    }
}

/// A difit editor that records every edit it is given.
#[derive(Clone, Default)]
pub struct FakeEditor(pub Arc<Mutex<Vec<DifitEdit>>>);

impl DifitEditor for FakeEditor {
    fn apply(
        &self,
        edits: &[DifitEdit],
        _observed: &Snapshot,
        register: crate::difit::editor::PreparePull<'_>,
    ) -> Result<Option<crate::bridge::difit_shape::DifitSnapshot>> {
        register(&[])?;
        self.0.lock().unwrap().extend_from_slice(edits);
        Ok(None)
    }
}

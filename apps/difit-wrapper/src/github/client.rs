//! Talking to GitHub through the `gh` CLI.
//!
//! `gh` is already how the reviewer authenticates, so everything happens as
//! whichever account `gh` is logged into. [`GithubApi`] is the seam the sync
//! pass is tested through; [`GhCli`] is the real implementation, speaking
//! GraphQL (see [`graphql`](super::graphql)) via `gh api graphql`.

use std::io::{Read, Write};
use std::path::PathBuf;
use std::process::{Child, Command, Output, Stdio};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use anyhow::{Context, Result, anyhow, bail};
use serde_json::{Value, json};

use super::anchor::NewComment;
use super::graphql::{self, Posted, RemoteState};
use super::session::{PullRequest, ReviewEvent};

/// The GitHub calls the sync pass makes.
pub trait GithubApi: Send {
    /// The open PR for the checked-out branch.
    fn resolve_pr(&self) -> Result<PullRequest>;
    /// The `gh` account's login.
    fn viewer(&self) -> Result<String>;
    /// The viewer's pending review on `pr`, if one exists.
    fn pending_review(&self, pr: &PullRequest) -> Result<Option<String>>;
    /// Start a pending review on `pr` (GitHub's "Start a review").
    fn create_review(&self, pr: &PullRequest) -> Result<String>;
    /// Open a draft thread in pending review `review`.
    fn add_thread(&self, review: &str, comment: &NewComment) -> Result<Posted>;
    /// Add a draft reply to thread `thread_id` in pending review `review`.
    fn add_reply(&self, review: &str, thread_id: &str, body: &str) -> Result<Posted>;
    /// Replace a review comment's body.
    fn update(&self, node_id: &str, body: &str) -> Result<()>;
    /// Delete a review comment. A comment that is already gone is not an error.
    fn delete(&self, node_id: &str) -> Result<()>;
    /// Resolve a review thread.
    fn resolve(&self, thread_id: &str) -> Result<()>;
    /// Submit pending review `review`.
    fn submit(&self, pr: &PullRequest, review: &str, event: ReviewEvent, body: &str) -> Result<()>;
    /// Mark (or unmark) `path` as viewed by the viewer.
    fn set_viewed(&self, pr: &PullRequest, path: &str, viewed: bool) -> Result<()>;
    /// Every review thread, the viewer's viewed state per file, and the head.
    fn fetch(&self, pr: &PullRequest) -> Result<RemoteState>;
}

/// How long one `gh` call may take. On a network that drops packets rather
/// than refusing connections (captive or in-flight wifi), `gh` hangs instead
/// of failing, and a hung call would stall the poller thread.
const GH_TIMEOUT: Duration = Duration::from_secs(30);

/// [`GithubApi`] over `gh`, run in the repo root.
pub struct GhCli {
    repo_root: PathBuf,
}

impl GhCli {
    /// A client that runs `gh` from `repo_root`.
    #[must_use]
    pub const fn new(repo_root: PathBuf) -> Self {
        Self { repo_root }
    }

    fn run(&self, args: &[&str], input: Option<&Value>) -> Result<String> {
        let mut command = Command::new("gh");
        for name in crate::protocol::git_inputs::CLEARED_GIT_ENV {
            command.env_remove(name);
        }
        let mut child = command
            .args(args)
            .current_dir(&self.repo_root)
            .stdin(if input.is_some() {
                Stdio::piped()
            } else {
                Stdio::null()
            })
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .context("running gh (is the GitHub CLI installed?)")?;
        if let (Some(input), Some(mut stdin)) = (input, child.stdin.take()) {
            stdin.write_all(input.to_string().as_bytes())?;
        }
        let output = wait_with_timeout(child, GH_TIMEOUT)?;
        let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
        if !output.status.success() {
            return Err(command_error(
                &stdout,
                &String::from_utf8_lossy(&output.stderr),
            ));
        }
        Ok(stdout)
    }

    fn graphql(&self, query: &str, variables: &Value) -> Result<Value> {
        let body = json!({ "query": query, "variables": variables });
        graphql::parse_data_from_answer(
            &self.run(&["api", "graphql", "--input", "-"], Some(&body))?,
        )
    }

    fn paged<T>(
        &self,
        query: &str,
        pr: &PullRequest,
        mut page: impl FnMut(&Value) -> Result<(Vec<T>, Option<String>)>,
    ) -> Result<Vec<T>> {
        let mut items = Vec::new();
        let mut after: Option<String> = None;
        loop {
            let data = self.graphql(query, &json!({ "pr": pr.node_id, "after": after }))?;
            let (batch, next_cursor) = page(&data)?;
            items.extend(batch);
            match next_cursor {
                Some(cursor) => after = Some(cursor),
                None => return Ok(items),
            }
        }
    }
}

impl GithubApi for GhCli {
    fn resolve_pr(&self) -> Result<PullRequest> {
        let fields = "number,url,id,headRefOid,state,baseRefName,author";
        parse_pr(&self.run(&["pr", "view", "--json", fields], None)?)
    }

    fn viewer(&self) -> Result<String> {
        Ok(self
            .run(&["api", "user", "--jq", ".login"], None)?
            .trim()
            .to_owned())
    }

    fn pending_review(&self, pr: &PullRequest) -> Result<Option<String>> {
        let data = self.graphql(graphql::PENDING_REVIEW, &json!({ "pr": pr.node_id }))?;
        Ok(graphql::parse_pending_review(&data))
    }

    fn create_review(&self, pr: &PullRequest) -> Result<String> {
        let variables = json!({ "pr": pr.node_id, "commit": pr.head_sha });
        self.graphql(graphql::ADD_REVIEW, &variables)?
            .pointer("/addPullRequestReview/pullRequestReview/id")
            .and_then(Value::as_str)
            .map(str::to_owned)
            .context("GitHub did not start a review")
    }

    fn add_thread(&self, review: &str, comment: &NewComment) -> Result<Posted> {
        let data = self.graphql(graphql::ADD_THREAD, &thread_variables(review, comment))?;
        graphql::parse_added_thread(&data)
    }

    fn add_reply(&self, review: &str, thread_id: &str, body: &str) -> Result<Posted> {
        let variables = json!({ "review": review, "thread": thread_id, "body": body });
        graphql::parse_added_reply(&self.graphql(graphql::ADD_REPLY, &variables)?, thread_id)
    }

    fn update(&self, node_id: &str, body: &str) -> Result<()> {
        let variables = json!({ "id": node_id, "body": body });
        self.graphql(graphql::UPDATE_COMMENT, &variables).map(drop)
    }

    fn delete(&self, node_id: &str) -> Result<()> {
        match self.graphql(graphql::DELETE_COMMENT, &json!({ "id": node_id })) {
            Err(e) if is_gone(&e) => Ok(()),
            other => other.map(drop),
        }
    }

    fn resolve(&self, thread_id: &str) -> Result<()> {
        self.graphql(graphql::RESOLVE_THREAD, &json!({ "thread": thread_id }))
            .map(drop)
    }

    fn submit(&self, pr: &PullRequest, review: &str, event: ReviewEvent, body: &str) -> Result<()> {
        let body = (!body.trim().is_empty()).then_some(body);
        let variables = json!({
            "pr": pr.node_id,
            "review": review,
            "event": event.as_github(),
            "body": body,
        });
        self.graphql(graphql::SUBMIT_REVIEW, &variables).map(drop)
    }

    fn set_viewed(&self, pr: &PullRequest, path: &str, viewed: bool) -> Result<()> {
        let query = if viewed {
            graphql::MARK_VIEWED
        } else {
            graphql::UNMARK_VIEWED
        };
        self.graphql(query, &json!({ "pr": pr.node_id, "path": path }))
            .map(drop)
    }

    fn fetch(&self, pr: &PullRequest) -> Result<RemoteState> {
        let mut head_sha = String::new();
        let threads = self.paged(graphql::THREADS, pr, |data| {
            let (head, threads, next) = graphql::parse_threads_page(data)?;
            head_sha = head;
            Ok((threads, next))
        })?;
        let files = self.paged(graphql::FILES, pr, graphql::parse_files_page)?;
        Ok(RemoteState {
            has_pending_review: self.pending_review(pr)?.is_some(),
            head_sha,
            threads,
            files,
        })
    }
}

/// The variables for `ADD_THREAD`, with the range fields only for a range.
#[must_use]
pub fn thread_variables(review: &str, comment: &NewComment) -> Value {
    let mut variables = json!({
        "review": review,
        "path": comment.path,
        "body": comment.body,
        "line": comment.line,
        "side": comment.side.as_github(),
    });
    if let Some(start_line) = comment.start_line {
        variables["startLine"] = json!(start_line);
        variables["startSide"] = json!(comment.side.as_github());
    }
    variables
}

fn command_error(stdout: &str, stderr: &str) -> anyhow::Error {
    if stdout.trim().is_empty() && !stderr.trim().is_empty() {
        return anyhow!("{}", stderr.trim());
    }
    if let Err(error) = graphql::parse_data_from_answer(stdout) {
        return anyhow!("{error}");
    }
    anyhow!("{}", stderr.trim())
}

const PR_NOT_OPEN: &str = "This branch's PR is not open.";

/// Whether PR lookup proved there is no open review, rather than failing.
pub(super) fn no_open_pr(error: &anyhow::Error) -> bool {
    let reason = error.to_string();
    reason == PR_NOT_OPEN || reason.starts_with("no pull requests found for branch ")
}

/// Read `gh pr view --json number,url,id,headRefOid,state,baseRefName,author`.
/// Only an open PR can take review comments.
pub fn parse_pr(stdout: &str) -> Result<PullRequest> {
    let value: Value = serde_json::from_str(stdout).context("reading gh pr view output")?;
    match value.get("state").and_then(Value::as_str) {
        Some("OPEN") => {}
        Some("CLOSED" | "MERGED") => bail!("{PR_NOT_OPEN}"),
        _ => bail!("gh pr view did not report a recognized PR state"),
    }
    let text = |pointer: &str| {
        value
            .pointer(pointer)
            .and_then(Value::as_str)
            .map(str::to_owned)
            .ok_or_else(|| anyhow!("gh pr view did not report {pointer}"))
    };
    Ok(PullRequest {
        number: value["number"].as_u64().context("PR number")?,
        url: text("/url")?,
        node_id: text("/id")?,
        head_sha: text("/headRefOid")?,
        base_ref: text("/baseRefName")?,
        author: text("/author/login")?,
    })
}

/// Wait for `child` like [`Child::wait_with_output`], killing it once `timeout`
/// passes. Running out of time reads as GitHub being unreachable.
fn wait_with_timeout(mut child: Child, timeout: Duration) -> Result<Output> {
    // Drain both pipes while waiting, so a large answer cannot block `gh`.
    let stdout = child.stdout.take().map(read_in_background);
    let stderr = child.stderr.take().map(read_in_background);
    let deadline = Instant::now() + timeout;
    let status = loop {
        if let Some(status) = child.try_wait()? {
            break status;
        }
        if Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            bail!("gh timed out after {}s", timeout.as_secs_f32());
        }
        thread::sleep(Duration::from_millis(20));
    };
    let collect = |reader: Option<JoinHandle<Vec<u8>>>| {
        reader
            .and_then(|handle| handle.join().ok())
            .unwrap_or_default()
    };
    Ok(Output {
        status,
        stdout: collect(stdout),
        stderr: collect(stderr),
    })
}

fn read_in_background(mut pipe: impl Read + Send + 'static) -> JoinHandle<Vec<u8>> {
    thread::spawn(move || {
        let mut bytes = Vec::new();
        let _ = pipe.read_to_end(&mut bytes);
        bytes
    })
}

/// Whether a GitHub error means the target no longer exists.
fn is_gone(error: &anyhow::Error) -> bool {
    let text = error.to_string();
    text.contains("Could not resolve to a node") || text.contains("Not Found")
}

#[cfg(test)]
#[path = "client_tests.rs"]
mod tests;

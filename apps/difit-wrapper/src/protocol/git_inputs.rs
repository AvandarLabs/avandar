//! The git probes review protocol addressing needs. Each runs with every
//! repository override variable cleared, so a hook or wrapper environment
//! cannot point them at another repository.

use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result};

use super::addressing::{AddressInputs, ReviewPaths, create_review_paths_from_inputs};

/// Repository override variables removed from every probe's environment.
pub const CLEARED_GIT_ENV: [&str; 8] = [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_COMMON_DIR",
    "GIT_SHALLOW_FILE",
    "GIT_PREFIX",
];

/// The default comparison candidates, in order: the ref to check, then the
/// comparison it yields.
pub const DEFAULT_COMPARISON_CANDIDATES: [(&str, &str); 4] = [
    ("refs/heads/develop", "develop"),
    ("refs/remotes/origin/develop", "origin/develop"),
    ("refs/heads/main", "main"),
    ("refs/remotes/origin/main", "origin/main"),
];

/// A `git` command in `dir` with [`CLEARED_GIT_ENV`] removed.
#[must_use]
pub fn git_command(dir: &Path) -> Command {
    let mut command = Command::new("git");
    command.current_dir(dir);
    for name in CLEARED_GIT_ENV {
        command.env_remove(name);
    }
    command
}

/// Trimmed stdout of a successful, non-empty `git <args>` in `dir`.
fn git_stdout(dir: &Path, args: &[&str]) -> Option<String> {
    let output = git_command(dir).args(args).output().ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8(output.stdout).ok()?;
    let trimmed = text.trim();
    (!trimmed.is_empty()).then(|| trimmed.to_owned())
}

/// Whether `full_ref` resolves in `repo_root`.
#[must_use]
pub fn ref_exists(repo_root: &Path, full_ref: &str) -> bool {
    git_command(repo_root)
        .args(["rev-parse", "--verify", "--quiet", full_ref])
        .output()
        .is_ok_and(|output| output.status.success())
}

/// The first default candidate `exists` accepts, else `main`.
#[must_use]
pub fn default_comparison_with(exists: impl Fn(&str) -> bool) -> String {
    DEFAULT_COMPARISON_CANDIDATES
        .iter()
        .find(|(full_ref, _)| exists(full_ref))
        .map_or("main", |(_, label)| label)
        .to_owned()
}

/// The default comparison for `repo_root`.
#[must_use]
pub fn resolve_default_comparison(repo_root: &Path) -> String {
    default_comparison_with(|full_ref| ref_exists(repo_root, full_ref))
}

/// The branch name: `symbolic-ref --short HEAD`, else `detached-<12 sha>`,
/// else `detached-unborn`.
#[must_use]
pub fn resolve_current_branch(repo_root: &Path) -> String {
    if let Some(branch) = git_stdout(repo_root, &["symbolic-ref", "--quiet", "--short", "HEAD"]) {
        return branch;
    }
    git_stdout(repo_root, &["rev-parse", "--short=12", "HEAD"]).map_or_else(
        || "detached-unborn".to_owned(),
        |sha| format!("detached-{sha}"),
    )
}

/// The canonical (symlink-resolved) absolute common git directory.
pub fn resolve_common_git_dir(repo_root: &Path) -> Result<PathBuf> {
    let raw = git_stdout(
        repo_root,
        &["rev-parse", "--path-format=absolute", "--git-common-dir"],
    )
    .context("git rev-parse --git-common-dir failed")?;
    std::fs::canonicalize(&raw).with_context(|| format!("canonicalizing {raw}"))
}

/// `git remote get-url origin`, when configured.
#[must_use]
pub fn read_origin_url(repo_root: &Path) -> Option<String> {
    git_stdout(repo_root, &["remote", "get-url", "origin"])
}

/// The full `HEAD` commit id, when it is 40 or 64 lowercase hex digits.
#[must_use]
pub fn head_commit(repo_root: &Path) -> Option<String> {
    git_stdout(repo_root, &["rev-parse", "HEAD"]).filter(|sha| {
        matches!(sha.len(), 40 | 64)
            && sha
                .bytes()
                .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    })
}

/// The environment values addressing reads.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StateEnv {
    /// `XDG_STATE_HOME`, when set.
    pub xdg_state_home: Option<String>,
    /// `HOME`, falling back to the platform home directory.
    pub home: PathBuf,
}

impl StateEnv {
    /// Read [`StateEnv`] from this process.
    #[must_use]
    pub fn from_process() -> Self {
        Self {
            xdg_state_home: std::env::var("XDG_STATE_HOME").ok(),
            home: std::env::var_os("HOME")
                .map(PathBuf::from)
                .or_else(std::env::home_dir)
                .unwrap_or_default(),
        }
    }
}

/// Resolve [`ReviewPaths`] for `repo_root` and an already-chosen `comparison`.
pub fn resolve_review_paths_from_git(
    repo_root: &Path,
    comparison: &str,
    env: &StateEnv,
) -> Result<ReviewPaths> {
    let common_git_dir = resolve_common_git_dir(repo_root)?;
    let origin_url = read_origin_url(repo_root);
    let branch = resolve_current_branch(repo_root);
    create_review_paths_from_inputs(&AddressInputs {
        xdg_state_home: env.xdg_state_home.as_deref(),
        home: &env.home,
        origin_url: origin_url.as_deref(),
        common_git_dir: &common_git_dir,
        branch: &branch,
        comparison,
    })
}

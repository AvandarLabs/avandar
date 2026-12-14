//! Helpers shared by the integration test binaries; each binary uses a subset.
#![allow(dead_code)]

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;

use dif::bridge::live::BridgeLive;
use dif::github::registry::SharedRegistry;
use dif::inject::mode::DispatchControl;
use dif::protocol::addressing::{AddressInputs, ReviewPaths, create_review_paths_from_inputs};
use dif::web::{CommentChannels, ShellConfig};

/// A port the OS reports free right now.
pub fn free_port() -> u16 {
    std::net::TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap()
        .port()
}

/// Whether `bin arg` runs successfully.
pub fn have(bin: &str, arg: &str) -> bool {
    Command::new(bin)
        .arg(arg)
        .output()
        .is_ok_and(|output| output.status.success())
}

/// Review paths for `feat/web-shell` against `develop` under `state_root`.
pub fn review_paths(state_root: &Path) -> ReviewPaths {
    let state = state_root.display().to_string();
    create_review_paths_from_inputs(&AddressInputs {
        xdg_state_home: Some(&state),
        home: Path::new("/nonexistent-home"),
        origin_url: Some("git@github.com:o/r.git"),
        common_git_dir: Path::new("/w/r/.git"),
        branch: "feat/web-shell",
        comparison: "develop",
    })
    .unwrap()
}

/// A shell config for `review`.
pub fn shell_config(
    difit_port: u16,
    shell_port: u16,
    review: ReviewPaths,
    repo_root: PathBuf,
) -> ShellConfig {
    ShellConfig {
        difit_port,
        shell_port,
        branch: review.branch.clone(),
        worktree: "web-shell".to_owned(),
        review,
        repo_root,
        storage_ready: true,
    }
}

/// Comment channels around `github`.
pub fn channels(github: SharedRegistry) -> CommentChannels {
    CommentChannels {
        dispatch: Arc::new(DispatchControl::new()),
        github,
        live: BridgeLive::default(),
    }
}

//! Start difit, the comment poller, and the browser shell.

use std::time::Duration;

use anyhow::Result;

use crate::bridge::sync::{BridgeConfig, BridgeSync};
use crate::comparison::ComparisonKey;
use crate::difit::editor::DifitHttp;
use crate::difit::poller::{Poller, PollerParts};
use crate::difit::server;
use crate::git_watcher::{GitWatcher, SignatureSource};
use crate::github::checkout::GitCheckout;
use crate::github::client::GhCli;
use crate::github::sync::{GithubSync, SyncPorts};
use crate::protocol::{git_inputs, lock::LockOptions};
use crate::tui::open_target;
use crate::web;

use super::{INITIAL_COLS, INITIAL_ROWS, LaunchSurface, LaunchTarget};

/// Start difit, the poller, and the browser shell, and open the review.
pub(super) fn start_launch_surface(
    target: &LaunchTarget,
    channels: web::CommentChannels,
    git_watcher: GitWatcher,
) -> Result<LaunchSurface> {
    let difit = server::spawn(
        &target.repo_root,
        &target.comparison,
        target.port,
        &target.host,
        false,
        INITIAL_ROWS,
        INITIAL_COLS,
    )?;
    let web_shell = web::WebShell::start(shell_config(target), channels.clone()).ok();
    let open_url = web_shell.as_ref().map_or_else(
        || format!("http://localhost:{}/", target.port),
        web::WebShell::url,
    );
    open_target::open_url(&open_url);
    Ok(LaunchSurface {
        difit,
        poller: start_poller(target, &channels, git_watcher.signature_source()),
        git_watcher,
        comment_channels: channels,
        web_shell,
        open_url,
    })
}

fn shell_config(target: &LaunchTarget) -> web::ShellConfig {
    web::ShellConfig {
        difit_port: target.port,
        shell_port: target.shell_port,
        review: target.storage.paths.clone(),
        branch: target.storage.paths.branch.clone(),
        worktree: target.worktree.clone(),
        repo_root: target.repo_root.clone(),
        storage_ready: target.storage.is_ready(),
    }
}

/// The poller: the GitHub pass, the private PR content, and the bridge.
fn start_poller(
    target: &LaunchTarget,
    channels: &web::CommentChannels,
    signature: SignatureSource,
) -> Poller {
    let github_io = SyncPorts {
        api: Box::new(GhCli::new(target.repo_root.clone())),
        checkout: Box::new(GitCheckout::new(target.repo_root.clone())),
        editor: Box::new(DifitHttp {
            port: target.port,
            live: channels.live.clone(),
        }),
    };
    let github = GithubSync::new(
        channels.github.clone(),
        target.comparison.clone(),
        github_io,
    );
    let github = if let Some(path) = target
        .storage
        .when_ready(&target.storage.paths.viewed_json())
    {
        github.with_viewed(crate::github::ViewedTarget {
            path,
            repo_root: target.repo_root.clone(),
            lock: LockOptions::default(),
        })
    } else {
        github
    };
    let bridge = BridgeSync::new(
        bridge_config(target, channels, signature),
        Box::new(crate::bridge::difit_api::DifitHttp {
            port: target.port,
            live: channels.live.clone(),
        }),
    );
    let parts = PollerParts {
        github: Some(Box::new(github)),
        registry: channels.github.clone(),
        bridge,
    };
    Poller::start(target.port, Duration::from_secs(1), parts)
}

fn bridge_config(
    target: &LaunchTarget,
    channels: &web::CommentChannels,
    signature: SignatureSource,
) -> BridgeConfig {
    let repo_root = target.repo_root.clone();
    let records_commit = matches!(target.comparison, ComparisonKey::Branch(_));
    BridgeConfig {
        threads_path: target
            .storage
            .when_ready(&target.storage.paths.threads_json()),
        guide_path: target.storage.paths.guide_json(),
        reviewer: target.reviewer.clone(),
        lock: LockOptions::default(),
        commit: Box::new(move || {
            if records_commit {
                git_inputs::head_commit(&repo_root)
            } else {
                None
            }
        }),
        signature,
        live: channels.live.clone(),
    }
}

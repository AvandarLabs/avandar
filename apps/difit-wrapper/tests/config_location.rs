//! The per-repository config file: its key matches the review state's
//! repository key, and linked worktrees share it. Skips when git is absent.

mod support;

use std::path::Path;

use dif::config::{ConfigEnv, ConfigLocation};
use dif::protocol::git_inputs::{StateEnv, git_command, resolve_review_paths_from_git};

fn git(dir: &Path, args: &[&str]) {
    let output = git_command(dir).args(args).output().expect("run git");
    assert!(output.status.success(), "git {args:?}: {output:?}");
}

fn init_repo(dir: &Path) {
    std::fs::create_dir_all(dir).unwrap();
    git(dir, &["init", "-q", "-b", "work"]);
    git(
        dir,
        &[
            "-c",
            "user.email=t@t",
            "-c",
            "user.name=t",
            "commit",
            "-q",
            "--allow-empty",
            "-m",
            "init",
        ],
    );
}

fn config_env(tmp: &Path) -> ConfigEnv {
    ConfigEnv {
        xdg_config_home: Some(tmp.join("config").display().to_string()),
        home: tmp.join("home"),
    }
}

#[test]
fn an_origin_repository_uses_the_review_repo_key() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    init_repo(&repo);
    git(
        &repo,
        &[
            "remote",
            "add",
            "origin",
            "git@github.com:AvandarLabs/Avandar.git",
        ],
    );
    let location = ConfigLocation::for_repo(&repo, &config_env(tmp.path())).unwrap();
    let state = StateEnv {
        xdg_state_home: Some(tmp.path().join("state").display().to_string()),
        home: tmp.path().join("home"),
    };
    let review = resolve_review_paths_from_git(&repo, "develop", &state).unwrap();
    assert_eq!(review.repo_key, "avandarlabs/avandar");
    assert_eq!(location.root, tmp.path().join("config/difit-wrapper"));
    assert_eq!(
        location.file,
        location.root.join(&review.repo_key).join("dif.config.json")
    );
}

#[test]
fn linked_worktrees_without_origin_share_one_config_file() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let main = tmp.path().join("main");
    init_repo(&main);
    let linked = tmp.path().join("linked");
    git(
        &main,
        &[
            "worktree",
            "add",
            "-q",
            linked.to_str().unwrap(),
            "-b",
            "other",
        ],
    );
    let env = config_env(tmp.path());
    let from_main = ConfigLocation::for_repo(&main, &env).unwrap();
    let from_linked = ConfigLocation::for_repo(&linked, &env).unwrap();
    assert_eq!(from_main, from_linked);
    let key = from_main.dir().strip_prefix(&from_main.root).unwrap();
    assert!(
        key.to_string_lossy().starts_with("_local/main-"),
        "{}",
        key.display()
    );
}

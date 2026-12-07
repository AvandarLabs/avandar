//! Git-backed addressing: branch naming, the default comparison order, local
//! repository keys across linked worktrees and symlinks, trimmed comparisons,
//! and cleared repository overrides. Skips when git is absent.

use std::path::{Path, PathBuf};
use std::process::Command;

use dif::comparison::ComparisonKey;
use dif::git::{Git, resolve_comparison_key};
use dif::protocol::git_inputs::{
    CLEARED_GIT_ENV, StateEnv, git_command, resolve_common_git_dir, resolve_current_branch,
    resolve_default_comparison, resolve_review_paths_from_git,
};

fn have_git() -> bool {
    Command::new("git")
        .arg("--version")
        .output()
        .is_ok_and(|output| output.status.success())
}

fn git(dir: &Path, args: &[&str]) -> String {
    let output = git_command(dir).args(args).output().expect("run git");
    assert!(output.status.success(), "git {args:?}: {output:?}");
    String::from_utf8(output.stdout).unwrap().trim().to_owned()
}

fn repo(dir: &Path) {
    git(dir, &["init", "-q", "-b", "work"]);
    git(dir, &["config", "user.email", "t@t.test"]);
    git(dir, &["config", "user.name", "Test"]);
    std::fs::write(dir.join("f.txt"), "one\n").unwrap();
    git(dir, &["add", "."]);
    git(dir, &["commit", "-q", "-m", "init"]);
}

fn state_env(dir: &Path) -> StateEnv {
    StateEnv {
        xdg_state_home: Some(dir.join("state").display().to_string()),
        home: dir.join("home"),
    }
}

#[test]
fn default_comparison_follows_the_m1_order() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    repo(tmp.path());
    assert_eq!(resolve_default_comparison(tmp.path()), "main");
    git(
        tmp.path(),
        &["update-ref", "refs/remotes/origin/main", "HEAD"],
    );
    assert_eq!(resolve_default_comparison(tmp.path()), "origin/main");
    git(tmp.path(), &["branch", "main"]);
    assert_eq!(resolve_default_comparison(tmp.path()), "main");
    git(
        tmp.path(),
        &["update-ref", "refs/remotes/origin/develop", "HEAD"],
    );
    assert_eq!(resolve_default_comparison(tmp.path()), "origin/develop");
    git(tmp.path(), &["branch", "develop"]);
    assert_eq!(resolve_default_comparison(tmp.path()), "develop");
}

#[test]
fn branch_names_follow_symbolic_ref_then_a_twelve_character_sha() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    repo(tmp.path());
    git(tmp.path(), &["checkout", "-q", "-b", "feat/share"]);
    assert_eq!(resolve_current_branch(tmp.path()), "feat/share");
    git(tmp.path(), &["checkout", "-q", "--detach"]);
    let short = git(tmp.path(), &["rev-parse", "--short=12", "HEAD"]);
    assert_eq!(short.len(), 12);
    assert_eq!(
        resolve_current_branch(tmp.path()),
        format!("detached-{short}")
    );
}

#[test]
fn an_unreadable_head_is_detached_unborn() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    repo(tmp.path());
    // git no longer recognizes the directory, so both probes fail.
    std::fs::write(tmp.path().join(".git/HEAD"), "garbage\n").unwrap();
    assert_eq!(resolve_current_branch(tmp.path()), "detached-unborn");
}

#[test]
fn linked_worktrees_share_one_local_repo_key() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let main = tmp.path().join("main");
    std::fs::create_dir(&main).unwrap();
    repo(&main);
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
    let env = state_env(tmp.path());
    let from_main = resolve_review_paths_from_git(&main, "develop", &env).unwrap();
    let from_linked = resolve_review_paths_from_git(&linked, "develop", &env).unwrap();
    assert!(
        from_main.repo_key.starts_with("_local/main-"),
        "{}",
        from_main.repo_key
    );
    assert_eq!(from_main.repo_key, from_linked.repo_key);
    assert_ne!(from_main.branch_key, from_linked.branch_key);
}

#[test]
fn a_symlinked_checkout_resolves_the_same_common_dir() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let real = tmp.path().join("real");
    std::fs::create_dir(&real).unwrap();
    repo(&real);
    let link = tmp.path().join("link");
    std::os::unix::fs::symlink(&real, &link).unwrap();
    assert_eq!(
        resolve_common_git_dir(&link).unwrap(),
        resolve_common_git_dir(&real).unwrap()
    );
}

#[test]
fn an_origin_remote_names_the_owner_and_repo() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    repo(tmp.path());
    git(
        tmp.path(),
        &["remote", "add", "origin", "git@github.com:Octo/Widgets.git"],
    );
    let paths =
        resolve_review_paths_from_git(tmp.path(), "develop", &state_env(tmp.path())).unwrap();
    assert_eq!(paths.repo_key, "octo/widgets");
    let expected: PathBuf = tmp
        .path()
        .join("state/ava-review/octo/widgets")
        .join(&paths.branch_key)
        .join("at-develop-a942e91a");
    assert_eq!(paths.review_dir, expected);
}

#[test]
fn a_comparison_argument_is_trimmed_and_blank_means_default() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    repo(tmp.path());
    git(tmp.path(), &["branch", "develop"]);
    let probe = Git(tmp.path());
    assert_eq!(
        resolve_comparison_key(Some("  main "), &probe),
        ComparisonKey::Branch("main".to_owned())
    );
    assert_eq!(
        resolve_comparison_key(Some("   "), &probe),
        ComparisonKey::Branch("develop".to_owned())
    );
    assert_eq!(
        resolve_comparison_key(Some(" . "), &probe),
        ComparisonKey::Uncommitted
    );
}

#[test]
fn git_probes_clear_every_repository_override() {
    let command = git_command(Path::new("/"));
    let cleared: Vec<_> = command
        .get_envs()
        .filter(|(_, value)| value.is_none())
        .map(|(name, _)| name.to_string_lossy().into_owned())
        .collect();
    for name in CLEARED_GIT_ENV {
        assert!(
            cleared.iter().any(|entry| entry == name),
            "{name} not cleared"
        );
    }
}

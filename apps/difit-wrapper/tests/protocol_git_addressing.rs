//! Git-backed addressing: branch naming, the default comparison order, local
//! repository keys across linked worktrees and symlinks, trimmed comparisons,
//! and cleared repository overrides. Skips when git is absent.

use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use dif::comparison::ComparisonKey;
use dif::difit::server::build_command;
use dif::git::{Git, repo_root, resolve_comparison_key};
use dif::github::checkout::{Checkout, GitCheckout};
use dif::github::client::{GhCli, GithubApi};
use dif::protocol::git_inputs::{
    CLEARED_GIT_ENV, StateEnv, git_command, resolve_common_git_dir, resolve_current_branch,
    resolve_default_comparison, resolve_review_paths_from_git,
};
use dif::session::{AgentKind, Plan, build_llm_command};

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
        resolve_comparison_key(Some("\u{1c}.\u{1f}"), &probe),
        ComparisonKey::Uncommitted
    );
    assert_eq!(
        resolve_comparison_key(Some("\u{1c}\u{1f}"), &probe),
        ComparisonKey::Branch("develop".to_owned())
    );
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

#[test]
fn launch_root_and_comparison_ignore_repository_overrides() {
    if !have_git() {
        return;
    }
    if std::env::var_os("DIF_TEST_OVERRIDE_CHILD").is_some() {
        assert_override_child();
        return;
    }
    run_override_parent();
}

fn assert_override_child() {
    let root = repo_root().unwrap();
    assert_eq!(root, std::env::current_dir().unwrap());
    assert_eq!(resolve_current_branch(&root), "work");
    assert_eq!(
        GitCheckout::new(root.clone()).head(),
        Some(git(&root, &["rev-parse", "HEAD"]))
    );
    assert_eq!(GhCli::new(root.clone()).viewer().unwrap(), "work");
    assert_pty_launches(&root);
    assert_eq!(
        resolve_comparison_key(None, &Git(&root)),
        ComparisonKey::Branch("develop".to_owned())
    );
}

fn assert_pty_launches(root: &Path) {
    let llm = build_llm_command(
        root,
        AgentKind::Codex,
        "difit",
        &Plan::Fresh(String::new()),
        None,
    );
    let difit = build_command(
        root,
        &ComparisonKey::Uncommitted,
        12345,
        "localhost",
        None,
        false,
    );
    for (first, second) in [(&llm, &difit), (&difit, &llm)] {
        let command = format!("{first} > pty-output");
        let mut pane =
            dif::pty_pane::PtyPane::spawn_shell_command_with_env(&command, &[], root, 24, 80)
                .unwrap();
        assert_pty_output(&pane, root);
        let command = format!("{second} > pty-output");
        pane.respawn_shell_command_with_env(&command, &[], root)
            .unwrap();
        assert_pty_output(&pane, root);
    }
}

fn assert_pty_output(pane: &dif::pty_pane::PtyPane, root: &Path) {
    wait_for_pty(pane);
    let output_path = root.join("pty-output");
    assert_eq!(
        std::fs::read_to_string(&output_path).unwrap().trim(),
        "work"
    );
    std::fs::remove_file(output_path).unwrap();
}

fn wait_for_pty(pane: &dif::pty_pane::PtyPane) {
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(10);
    while pane.is_alive() && std::time::Instant::now() < deadline {
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    assert!(!pane.is_alive(), "PTY child did not exit");
}

fn run_override_parent() {
    let tmp = tempfile::tempdir().unwrap();
    let invocation = tmp.path().join("invocation");
    let other = tmp.path().join("other");
    std::fs::create_dir(&invocation).unwrap();
    std::fs::create_dir(&other).unwrap();
    repo(&invocation);
    repo(&other);
    std::fs::write(other.join("f.txt"), "different\n").unwrap();
    git(&other, &["commit", "-qam", "different"]);
    git(&invocation, &["branch", "develop"]);
    git(&other, &["checkout", "-q", "-b", "override-branch"]);
    let bin = invocation.join("test-bin");
    std::fs::create_dir(&bin).unwrap();
    let git = std::env::split_paths(&std::env::var_os("PATH").unwrap())
        .map(|directory| directory.join("git"))
        .find(|candidate| candidate.is_file())
        .unwrap()
        .canonicalize()
        .unwrap();
    std::os::unix::fs::symlink(git, bin.join("git")).unwrap();
    let shell = create_override_commands(&bin);
    assert_override_subprocess(&invocation, &other, &shell);
}

fn assert_override_subprocess(invocation: &Path, other: &Path, shell: &Path) {
    let output = Command::new(std::env::current_exe().unwrap())
        .args([
            "--exact",
            "launch_root_and_comparison_ignore_repository_overrides",
        ])
        .current_dir(invocation)
        .env("DIF_TEST_OVERRIDE_CHILD", "1")
        .env("SHELL", shell)
        .env("PATH", "test-bin")
        .env("GIT_DIR", other.join(".git"))
        .env("GIT_WORK_TREE", other)
        .env("GIT_INDEX_FILE", other.join(".git/index"))
        .env("GIT_OBJECT_DIRECTORY", other.join(".git/objects"))
        .env(
            "GIT_ALTERNATE_OBJECT_DIRECTORIES",
            other.join(".git/objects"),
        )
        .env("GIT_COMMON_DIR", other.join(".git"))
        .env("GIT_SHALLOW_FILE", other.join(".git/shallow"))
        .env("GIT_PREFIX", "override-prefix/")
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stdout)
    );
}

fn create_override_commands(bin: &Path) -> PathBuf {
    let check = r#"for name in GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES GIT_COMMON_DIR GIT_SHALLOW_FILE GIT_PREFIX; do
    eval 'present=${'"$name"'+x}'
    if [ "$present" = x ]; then printf '%s still set\n' "$name" >&2; exit 1; fi
done
"#;
    for name in ["difit", "gh"] {
        write_executable(
            &bin.join(name),
            &format!("#!/bin/sh\n{check}git branch --show-current\n"),
        );
    }
    let shell = bin.join("interactive-shell");
    write_executable(
        &shell,
        &format!("#!/bin/sh\n{check}case \"$2\" in *unset*) exit 1;; esac\nexec /bin/sh \"$@\"\n"),
    );
    shell
}

fn write_executable(path: &Path, content: &str) {
    std::fs::write(path, content).unwrap();
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755)).unwrap();
}

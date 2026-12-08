//! The per-repository config file: its key matches the review state's
//! repository key, linked worktrees share it, inherited Git overrides cannot
//! move it, a legacy repository file is never read or written, and `set`
//! writes owner-only directories and one atomic file. Git-backed tests skip
//! when git is absent.

mod support;

use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::process::Command;

use dif::config::{self, ConfigEnv, ConfigLocation, DifConfig};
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

fn mode(path: &Path) -> u32 {
    std::fs::metadata(path).unwrap().permissions().mode() & 0o777
}

fn names(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(dir)
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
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

#[test]
fn inherited_git_overrides_do_not_move_the_config_file() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    init_repo(&repo);
    git(
        &repo,
        &["remote", "add", "origin", "git@github.com:Owner/Repo.git"],
    );
    let other = tmp.path().join("other");
    init_repo(&other);
    git(
        &other,
        &[
            "remote",
            "add",
            "origin",
            "git@github.com:other/elsewhere.git",
        ],
    );
    let output = Command::new(env!("CARGO_BIN_EXE_dif"))
        .args(["config", "list"])
        .current_dir(&repo)
        .env("XDG_CONFIG_HOME", tmp.path().join("config"))
        .env("HOME", tmp.path().join("home"))
        .env("NO_COLOR", "1")
        .env("GIT_DIR", other.join(".git"))
        .env("GIT_WORK_TREE", &other)
        .env("GIT_COMMON_DIR", other.join(".git"))
        .output()
        .unwrap();
    assert!(output.status.success(), "{output:?}");
    let stdout = String::from_utf8(output.stdout).unwrap();
    let expected = tmp
        .path()
        .join("config/difit-wrapper/owner/repo/dif.config.json");
    let path_line = format!("config file: {}", expected.display());
    assert_eq!(stdout.lines().next(), Some(path_line.as_str()), "{stdout}");
    assert!(
        stdout.contains("claude_cmd") && stdout.contains("codex_cmd"),
        "{stdout}"
    );
    assert!(!expected.exists(), "list never creates the file");
}

#[test]
fn a_legacy_repository_config_is_never_read_or_written() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    init_repo(&repo);
    let legacy = repo.join(".difit").join("dif.config.json");
    std::fs::create_dir_all(legacy.parent().unwrap()).unwrap();
    let legacy_bytes = b"{\n  \"claude_cmd\": \"legacy-sentinel\"\n}\n";
    std::fs::write(&legacy, legacy_bytes).unwrap();
    let location = ConfigLocation::for_repo(&repo, &config_env(tmp.path())).unwrap();
    assert_eq!(DifConfig::load(&location.file).claude_cmd, "claude");
    config::set(&location, "codex_cmd", "codex --search").unwrap();
    assert_eq!(std::fs::read(&legacy).unwrap(), legacy_bytes);
    assert_eq!(names(&repo.join(".difit")), ["dif.config.json"]);
    let loaded = DifConfig::load(&location.file);
    assert_eq!(loaded.claude_cmd, "claude");
    assert_eq!(loaded.codex_cmd, "codex --search");
}

#[test]
fn set_writes_owner_only_directories_and_one_atomic_file() {
    let tmp = tempfile::tempdir().unwrap();
    let location = ConfigLocation::for_repo_key(&config_env(tmp.path()), "owner/repo").unwrap();
    config::set(&location, "claude_cmd", "  claude --model opus  ").unwrap();
    for dir in [
        location.root.clone(),
        location.root.join("owner"),
        location.root.join("owner/repo"),
    ] {
        assert_eq!(mode(&dir), 0o700, "{}", dir.display());
    }
    assert_eq!(mode(&location.file), 0o600);
    assert_eq!(names(location.dir()), ["dif.config.json"]);
    assert_eq!(
        std::fs::read_to_string(&location.file).unwrap(),
        "{\n  \"claude_cmd\": \"claude --model opus\"\n}\n"
    );
}

#[test]
fn set_keeps_unknown_keys_and_rejects_unknown_names() {
    let tmp = tempfile::tempdir().unwrap();
    let location = ConfigLocation::for_repo_key(&config_env(tmp.path()), "owner/repo").unwrap();
    std::fs::create_dir_all(location.dir()).unwrap();
    std::fs::write(&location.file, "{\"theme\": \"dark\"}\n").unwrap();
    config::set(&location, "codex-cmd", "codex").unwrap();
    let json: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(&location.file).unwrap()).unwrap();
    assert_eq!(json["theme"], "dark");
    assert_eq!(json["codex_cmd"], "codex");
    assert_eq!(mode(location.dir()), 0o700);
    let error = config::set(&location, "editor", "vim").unwrap_err();
    assert!(
        error
            .to_string()
            .contains("unknown config variable `editor`"),
        "{error}"
    );
}

#[test]
fn set_names_the_directory_it_could_not_create() {
    let tmp = tempfile::tempdir().unwrap();
    std::fs::write(tmp.path().join("config"), "not a directory").unwrap();
    let location = ConfigLocation::for_repo_key(&config_env(tmp.path()), "owner/repo").unwrap();
    let error = config::set(&location, "claude_cmd", "claude").unwrap_err();
    let message = format!("{error:#}");
    assert!(
        message.contains(&location.dir().display().to_string()),
        "{message}"
    );
    assert!(!location.file.exists());
}

#[test]
fn invalid_home_fallback_never_writes_a_relative_config() {
    if !support::have("git", "--version") {
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    init_repo(&repo);
    for home in ["", "relative-home"] {
        let output = Command::new(env!("CARGO_BIN_EXE_dif"))
            .args(["config", "set", "claude_cmd=custom"])
            .current_dir(&repo)
            .env("XDG_CONFIG_HOME", "")
            .env("HOME", home)
            .output()
            .unwrap();
        assert!(!output.status.success(), "invalid HOME {home:?} succeeded");
        assert!(!repo.join(".config").exists());
        assert!(!repo.join("relative-home").exists());
    }
}

#[test]
fn list_help_mentions_the_config_path() {
    let output = Command::new(env!("CARGO_BIN_EXE_dif"))
        .args(["config", "list", "--help"])
        .output()
        .unwrap();
    assert!(String::from_utf8_lossy(&output.stdout).contains("config file path"));
}

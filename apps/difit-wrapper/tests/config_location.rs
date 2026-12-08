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
use dif::protocol::lock::{self, LockOptions};

fn run_git(directory: &Path, arguments: &[&str]) {
    let output = git_command(directory)
        .args(arguments)
        .output()
        .expect("run git");
    assert!(output.status.success(), "git {arguments:?}: {output:?}");
}

fn initialize_repository(directory: &Path) {
    std::fs::create_dir_all(directory).unwrap();
    run_git(directory, &["init", "-q", "-b", "work"]);
    run_git(
        directory,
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

fn initialize_repository_with_origin(directory: &Path, origin_url: &str) {
    initialize_repository(directory);
    run_git(directory, &["remote", "add", "origin", origin_url]);
}

fn create_config_environment(temporary_directory: &Path) -> ConfigEnv {
    ConfigEnv {
        xdg_config_home: Some(temporary_directory.join("config").display().to_string()),
        home: temporary_directory.join("home"),
    }
}

fn get_mode_from_path(path: &Path) -> u32 {
    std::fs::metadata(path).unwrap().permissions().mode() & 0o777
}

fn get_names_from_directory(directory: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(directory)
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
    let temporary_directory = tempfile::tempdir().unwrap();
    let repository = temporary_directory.path().join("repo");
    initialize_repository_with_origin(&repository, "git@github.com:AvandarLabs/Avandar.git");
    let location = ConfigLocation::for_repo(
        &repository,
        &create_config_environment(temporary_directory.path()),
    )
    .unwrap();
    let state_environment = StateEnv {
        xdg_state_home: Some(
            temporary_directory
                .path()
                .join("state")
                .display()
                .to_string(),
        ),
        home: temporary_directory.path().join("home"),
    };
    let review_paths =
        resolve_review_paths_from_git(&repository, "develop", &state_environment).unwrap();
    assert_eq!(review_paths.repo_key, "avandarlabs/avandar");
    assert_eq!(
        location.root,
        temporary_directory.path().join("config/difit-wrapper")
    );
    assert_eq!(
        location.file,
        location
            .root
            .join(&review_paths.repo_key)
            .join("dif.config.json")
    );
}

#[test]
fn linked_worktrees_without_origin_share_one_config_file() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let temporary_directory = tempfile::tempdir().unwrap();
    let main_worktree = temporary_directory.path().join("main");
    initialize_repository(&main_worktree);
    let linked_worktree = temporary_directory.path().join("linked");
    run_git(
        &main_worktree,
        &[
            "worktree",
            "add",
            "-q",
            linked_worktree.to_str().unwrap(),
            "-b",
            "other",
        ],
    );
    let config_environment = create_config_environment(temporary_directory.path());
    let main_location = ConfigLocation::for_repo(&main_worktree, &config_environment).unwrap();
    let linked_location = ConfigLocation::for_repo(&linked_worktree, &config_environment).unwrap();
    assert_eq!(main_location, linked_location);
    let repository_key = main_location
        .directory()
        .strip_prefix(&main_location.root)
        .unwrap();
    assert!(
        repository_key.to_string_lossy().starts_with("_local/main-"),
        "{}",
        repository_key.display()
    );
}

#[test]
fn inherited_git_overrides_do_not_move_the_config_file() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let temporary_directory = tempfile::tempdir().unwrap();
    let repository = temporary_directory.path().join("repo");
    initialize_repository_with_origin(&repository, "git@github.com:Owner/Repo.git");
    let other_repository = temporary_directory.path().join("other");
    initialize_repository_with_origin(&other_repository, "git@github.com:other/elsewhere.git");
    let output = Command::new(env!("CARGO_BIN_EXE_dif"))
        .args(["config", "list"])
        .current_dir(&repository)
        .env("XDG_CONFIG_HOME", temporary_directory.path().join("config"))
        .env("HOME", temporary_directory.path().join("home"))
        .env("NO_COLOR", "1")
        .env("GIT_DIR", other_repository.join(".git"))
        .env("GIT_WORK_TREE", &other_repository)
        .env("GIT_COMMON_DIR", other_repository.join(".git"))
        .output()
        .unwrap();
    assert!(output.status.success(), "{output:?}");
    let stdout = String::from_utf8(output.stdout).unwrap();
    let expected_config_path = temporary_directory
        .path()
        .join("config/difit-wrapper/owner/repo/dif.config.json");
    let path_line = format!("config file: {}", expected_config_path.display());
    assert_eq!(stdout.lines().next(), Some(path_line.as_str()), "{stdout}");
    assert!(
        stdout.contains("claude_cmd") && stdout.contains("codex_cmd"),
        "{stdout}"
    );
    assert!(
        !expected_config_path.exists(),
        "list never creates the file"
    );
}

#[test]
fn a_legacy_repository_config_is_never_read_or_written() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let temporary_directory = tempfile::tempdir().unwrap();
    let repository = temporary_directory.path().join("repo");
    initialize_repository(&repository);
    let legacy = repository.join(".difit").join("dif.config.json");
    std::fs::create_dir_all(legacy.parent().unwrap()).unwrap();
    let legacy_bytes = b"{\n  \"claude_cmd\": \"legacy-sentinel\"\n}\n";
    std::fs::write(&legacy, legacy_bytes).unwrap();
    let location = ConfigLocation::for_repo(
        &repository,
        &create_config_environment(temporary_directory.path()),
    )
    .unwrap();
    assert_eq!(DifConfig::load(&location.file).claude_cmd, "claude");
    config::set(&location, "codex_cmd", "codex --search").unwrap();
    assert_eq!(std::fs::read(&legacy).unwrap(), legacy_bytes);
    assert_eq!(
        get_names_from_directory(&repository.join(".difit")),
        ["dif.config.json"]
    );
    let loaded = DifConfig::load(&location.file);
    assert_eq!(loaded.claude_cmd, "claude");
    assert_eq!(loaded.codex_cmd, "codex --search");
}

#[test]
fn set_writes_owner_only_directories() {
    let temporary_directory = tempfile::tempdir().unwrap();
    let location = ConfigLocation::for_repo_key(
        &create_config_environment(temporary_directory.path()),
        "owner/repo",
    )
    .unwrap();
    config::set(&location, "claude_cmd", "  claude --model opus  ").unwrap();
    let directory_modes = [
        location.root.clone(),
        location.root.join("owner"),
        location.root.join("owner/repo"),
    ]
    .map(|directory| get_mode_from_path(&directory));
    assert_eq!(directory_modes, [0o700; 3]);
}

#[test]
fn set_writes_one_owner_only_atomic_file() {
    let temporary_directory = tempfile::tempdir().unwrap();
    let location = ConfigLocation::for_repo_key(
        &create_config_environment(temporary_directory.path()),
        "owner/repo",
    )
    .unwrap();
    config::set(&location, "claude_cmd", "  claude --model opus  ").unwrap();
    assert_eq!(get_mode_from_path(&location.file), 0o600);
    assert_eq!(
        get_names_from_directory(location.directory()),
        ["dif.config.json"]
    );
    assert_eq!(
        std::fs::read_to_string(&location.file).unwrap(),
        "{\n  \"claude_cmd\": \"claude --model opus\"\n}\n"
    );
}

#[test]
fn set_keeps_unknown_keys() {
    let temporary_directory = tempfile::tempdir().unwrap();
    let location = ConfigLocation::for_repo_key(
        &create_config_environment(temporary_directory.path()),
        "owner/repo",
    )
    .unwrap();
    std::fs::create_dir_all(location.directory()).unwrap();
    std::fs::write(&location.file, "{\"theme\": \"dark\"}\n").unwrap();
    config::set(&location, "codex-cmd", "codex").unwrap();
    let saved_config: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(&location.file).unwrap()).unwrap();
    assert_eq!(saved_config["theme"], "dark");
    assert_eq!(saved_config["codex_cmd"], "codex");
    assert_eq!(get_mode_from_path(location.directory()), 0o700);
}

#[test]
fn set_rejects_unknown_names() {
    let temporary_directory = tempfile::tempdir().unwrap();
    let location = ConfigLocation::for_repo_key(
        &create_config_environment(temporary_directory.path()),
        "owner/repo",
    )
    .unwrap();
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
    let temporary_directory = tempfile::tempdir().unwrap();
    std::fs::write(temporary_directory.path().join("config"), "not a directory").unwrap();
    let location = ConfigLocation::for_repo_key(
        &create_config_environment(temporary_directory.path()),
        "owner/repo",
    )
    .unwrap();
    let error = config::set(&location, "claude_cmd", "claude").unwrap_err();
    let message = format!("{error:#}");
    assert!(
        message.contains(&location.directory().display().to_string()),
        "{message}"
    );
    assert!(!location.file.exists());
}

#[test]
fn invalid_home_fallback_never_writes_a_relative_config() {
    if !support::have("git", "--version") {
        return;
    }
    let temporary_directory = tempfile::tempdir().unwrap();
    let repository = temporary_directory.path().join("repo");
    initialize_repository(&repository);
    let exit_successes = ["", "relative-home"].map(|home_value| {
        Command::new(env!("CARGO_BIN_EXE_dif"))
            .args(["config", "set", "claude_cmd=custom"])
            .current_dir(&repository)
            .env("XDG_CONFIG_HOME", "")
            .env("HOME", home_value)
            .output()
            .unwrap()
            .status
            .success()
    });
    assert_eq!(exit_successes, [false, false]);
    assert!(!repository.join(".config").exists());
    assert!(!repository.join("relative-home").exists());
}

#[test]
fn list_help_mentions_the_config_path() {
    let output = Command::new(env!("CARGO_BIN_EXE_dif"))
        .args(["config", "list", "--help"])
        .output()
        .unwrap();
    assert!(String::from_utf8_lossy(&output.stdout).contains("config file path"));
}

#[test]
fn a_config_set_can_retry_without_losing_a_concurrent_update() {
    let temporary_directory = tempfile::tempdir().unwrap();
    let environment = create_config_environment(temporary_directory.path());
    let location = ConfigLocation::for_repo_key(&environment, "owner/repo").unwrap();
    std::fs::create_dir_all(location.directory()).unwrap();
    let lock_path = lock::lock_path_for(&location.file);
    let first_writer = lock::acquire(&lock_path, &LockOptions::default()).unwrap();

    assert!(config::set(&location, "codex_cmd", "codex --search").is_err());
    std::fs::write(&location.file, r#"{"claude_cmd":"claude --model opus"}"#).unwrap();
    drop(first_writer);

    config::set(&location, "codex_cmd", "codex --search").unwrap();
    assert_eq!(
        DifConfig::load(&location.file),
        DifConfig {
            claude_cmd: "claude --model opus".into(),
            codex_cmd: "codex --search".into(),
        }
    );
}

#[test]
fn set_preserves_values_after_repairing_directory_permissions() {
    let temporary_directory = tempfile::tempdir().unwrap();
    let environment = create_config_environment(temporary_directory.path());
    let location = ConfigLocation::for_repo_key(&environment, "owner/repo").unwrap();
    config::set(&location, "claude_cmd", "claude --model opus").unwrap();
    let restricted_permissions = std::fs::Permissions::from_mode(0o600);
    std::fs::set_permissions(location.directory(), restricted_permissions).unwrap();

    config::set(&location, "codex_cmd", "codex --search").unwrap();
    assert_eq!(
        DifConfig::load(&location.file).claude_cmd,
        "claude --model opus"
    );
}

#[test]
fn set_leaves_an_unreadable_existing_file_intact() {
    let temporary_directory = tempfile::tempdir().unwrap();
    let environment = create_config_environment(temporary_directory.path());
    let location = ConfigLocation::for_repo_key(&environment, "owner/repo").unwrap();
    config::set(&location, "claude_cmd", "claude --model opus").unwrap();
    std::fs::set_permissions(&location.file, std::fs::Permissions::from_mode(0o000)).unwrap();
    if std::fs::read_to_string(&location.file).is_ok() {
        return; // The effective user can bypass file permissions.
    }

    let result = config::set(&location, "codex_cmd", "codex --search");
    std::fs::set_permissions(&location.file, std::fs::Permissions::from_mode(0o600)).unwrap();
    assert!(result.is_err());
    assert_eq!(
        DifConfig::load(&location.file).claude_cmd,
        "claude --model opus"
    );
}

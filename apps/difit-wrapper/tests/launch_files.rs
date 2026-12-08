//! What a launch writes: canonical files and owner-only private files under
//! the review state root, nothing under the repository's `.difit/`, and the
//! config file only under the XDG config directory.

mod support;

use std::os::unix::fs::PermissionsExt;
use std::path::Path;

use dif::bridge::difit_api::DifitComments;
use dif::bridge::live::BridgeLive;
use dif::bridge::sync::{BridgeConfig, BridgeSync};
use dif::bridge::{difit_api::SaveAcknowledgment, difit_shape::DifitSnapshot};
use dif::config::{ConfigEnv, ConfigLocation};
use dif::git_watcher::SignatureSource;
use dif::github::content::PrContent;
use dif::github::registry::SharedRegistry;
use dif::protocol::git_inputs::{StateEnv, git_command, resolve_review_paths_from_git};
use dif::protocol::lock::LockOptions;
use dif::viewer_state::held::HeldComments;
use dif::viewer_state::llm_session::write_session_id;
use dif::viewer_state::runtime::{self, RuntimeMeta};
use dif::viewer_state::storage::ReviewStorage;
use dif::web::WebShell;
use serde_json::{Value, json};

struct OneBrowserComment;

impl DifitComments for OneBrowserComment {
    fn fetch(&self) -> Option<DifitSnapshot> {
        None
    }
    fn save(&self, threads: &[Value], base_version: i64) -> anyhow::Result<SaveAcknowledgment> {
        Ok(SaveAcknowledgment {
            snapshot: DifitSnapshot {
                selection_revision: 0,
                threads: threads.to_vec(),
                version: base_version + 1,
            },
            merged: false,
        })
    }
    fn diff(&self, _query: &str) -> Option<Vec<u8>> {
        None
    }
}

fn mode(path: &Path) -> u32 {
    std::fs::metadata(path).unwrap().permissions().mode() & 0o777
}

fn git(dir: &Path, args: &[&str]) {
    assert!(
        git_command(dir).args(args).status().unwrap().success(),
        "git {args:?}"
    );
}

#[test]
fn a_launch_writes_owner_only_review_state_and_nothing_under_dot_difit() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    init_repo(&repo);
    let env = StateEnv {
        xdg_state_home: Some(tmp.path().join("state").display().to_string()),
        home: tmp.path().join("home"),
    };
    let storage =
        ReviewStorage::prepare(resolve_review_paths_from_git(&repo, "develop", &env).unwrap());
    assert!(storage.is_ready());

    write_viewer_files(&storage);

    adopt_browser_comment(&storage);

    let shell_port = support::free_port();
    let config = support::shell_config(
        support::free_port(),
        shell_port,
        storage.paths.clone(),
        repo.clone(),
    );
    let shell = WebShell::start(config, support::channels(SharedRegistry::in_memory())).unwrap();
    drop(shell);

    assert!(
        !repo.join(".difit").exists(),
        "nothing is written under .difit/"
    );
    assert_review_state(&storage);
}

#[test]
fn the_config_command_writes_only_its_xdg_file() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let temporary_directory = tempfile::tempdir().unwrap();
    let repo = temporary_directory.path().join("repo");
    init_repo(&repo);
    let config_environment = ConfigEnv {
        xdg_config_home: Some(
            temporary_directory
                .path()
                .join("config")
                .display()
                .to_string(),
        ),
        home: temporary_directory.path().join("home"),
    };
    let location = ConfigLocation::for_repo(&repo, &config_environment).unwrap();
    dif::config::set(&location, "claude_cmd", "claude --model opus").unwrap();
    assert!(
        !repo.join(".difit").exists(),
        "nothing is written under .difit/"
    );
    assert!(
        !temporary_directory.path().join("home").exists(),
        "the home fallback is unused"
    );
    let entries: Vec<_> = std::fs::read_dir(location.directory())
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();
    assert_eq!(entries, ["dif.config.json"]);
    assert_eq!(mode(&location.file), 0o600);
}

fn init_repo(repo: &Path) {
    std::fs::create_dir(repo).unwrap();
    git(repo, &["init", "-q", "-b", "feat/x"]);
    git(
        repo,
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

fn write_viewer_files(storage: &ReviewStorage) {
    let viewer = &storage.viewer;
    runtime::write(
        &viewer.session,
        &RuntimeMeta {
            pid: 1,
            difit_port: 4600,
            shell_port: 4601,
            shell_url: "http://127.0.0.1:4601/".into(),
            comparison: "develop".into(),
            started_at: "2026-12-07T00:00:00Z".into(),
        },
    )
    .unwrap();
    SharedRegistry::load(viewer.github.clone()).mark_pending(&["pr-1".to_owned()]);
    HeldComments::load(storage.when_ready(&viewer.held)).save(&["m2".to_owned()]);
    write_session_id(&viewer.claude_session, "session-id").unwrap();
}

fn adopt_browser_comment(storage: &ReviewStorage) {
    let mut bridge = BridgeSync::new(
        BridgeConfig {
            threads_path: storage.when_ready(&storage.paths.threads_json()),
            guide_path: storage.paths.guide_json(),
            reviewer: "jp".into(),
            lock: LockOptions::default(),
            commit: Box::new(|| None),
            signature: SignatureSource::default(),
            live: BridgeLive::default(),
        },
        Box::new(OneBrowserComment),
    );
    let browser = DifitSnapshot {
        selection_revision: 0,
        version: 1,
        threads: vec![json!({"id": "b1", "filePath": "a.rs",
        "position": {"side": "new", "line": 1},
        "messages": [{"id": "b1", "body": "hi", "author": "User",
                      "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]})],
    };
    bridge.seed(&DifitSnapshot::default(), &PrContent::default());
    bridge.tick(&browser, &|_: &str| false, &PrContent::default());
}

fn assert_review_state(storage: &ReviewStorage) {
    let viewer = &storage.viewer;
    for dir in [&storage.paths.review_dir, &viewer.dir] {
        assert_eq!(mode(dir), 0o700, "{}", dir.display());
    }
    for file in [
        &storage.paths.threads_json(),
        &viewer.github,
        &viewer.held,
        &viewer.session,
        &viewer.claude_session,
    ] {
        assert_eq!(mode(file), 0o600, "{}", file.display());
    }
    let threads = std::fs::read_to_string(storage.paths.threads_json()).unwrap();
    assert!(threads.contains("\"b1\"") && !threads.contains("pr-1"));
}

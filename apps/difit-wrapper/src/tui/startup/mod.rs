//! Resolve the review and launch difit, the shell, and the LLM pane.

use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use anyhow::Result;

use crate::bridge::live::BridgeLive;
use crate::cli::Cli;
use crate::comparison::ComparisonKey;
use crate::config::{ConfigEnv, ConfigLocation, DifConfig};
use crate::difit::imports::reviewer_name;
use crate::difit::poller::Poller;
use crate::difit::server;
use crate::git::{self, Git};
use crate::git_watcher::GitWatcher;
use crate::github::registry::SharedRegistry;
use crate::inject::dispatcher::Dispatcher;
use crate::inject::mode::DispatchControl;
use crate::inject::prompt::PromptTarget;
use crate::inject::reply_watcher::ReplyWatcher;
use crate::ports;
use crate::protocol::addressing::ReviewPaths;
use crate::protocol::git_inputs::{self, StateEnv};
use crate::protocol::guide::GuideDoc;
use crate::protocol::store::{ReadOutcome, read_doc};
use crate::pty_pane::PtyPane;
use crate::session::AgentKind;
use crate::viewer_state::held::HeldComments;
use crate::viewer_state::storage::ReviewStorage;
use crate::web;

use super::app::{App, DiffSettlement, Panel};
use super::guide::Guide;
use super::main_diff_view::MainDiffView;
use super::mouse::PaneAreas;
use super::multi_click::ClickTracker;
use super::start_review::StartReviewModal;
use super::vim::VimState;

mod llm_command;
mod surface;

use llm_command::spawn_llm;
pub(crate) use llm_command::{fresh_llm_command, fresh_llm_command_with_prompt};
use surface::start_launch_surface;

/// Placeholder PTY size; the first draw resizes both panes to the real layout.
const INITIAL_ROWS: u16 = 24;
/// Placeholder PTY columns.
const INITIAL_COLS: u16 = 80;

struct LaunchSurface {
    comment_channels: web::CommentChannels,
    git_watcher: GitWatcher,
    difit: PtyPane,
    poller: Poller,
    web_shell: Option<web::WebShell>,
    open_url: String,
}

/// Everything a launch resolves before starting anything.
pub(crate) struct LaunchTarget {
    pub(crate) repo_root: PathBuf,
    agent_kind: AgentKind,
    llm_cmd: String,
    pub(crate) host: String,
    worktree: String,
    pub(crate) comparison: ComparisonKey,
    pub(crate) storage: ReviewStorage,
    pub(crate) port: u16,
    pub(crate) shell_port: u16,
    pub(crate) reviewer: String,
}

/// Launch the LLM pane, difit, the poller, and the browser shell.
pub fn launch(cli: &Cli) -> Result<App> {
    let target = resolve_launch_target(cli)?;
    let git_watcher = GitWatcher::start(target.repo_root.clone(), Duration::from_secs(1));
    let channels = comment_channels(&target);
    let surface = start_launch_surface(&target, channels, git_watcher)?;
    let panes = prepare_panes(&target);
    let app = create_app(target, surface, panes);
    app.log_launch_notices();
    app.dismiss_changed_viewed();
    app.write_runtime_meta();
    if !app.guide_ready {
        app.difit
            .write_to_screen(&preparing_notice(&app.comparison_label));
    }
    Ok(app)
}

/// Resolve the repository, comparison, review storage, LLM, and ports.
fn resolve_launch_target(cli: &Cli) -> Result<LaunchTarget> {
    let repo_root = git::repo_root()?;
    let comparison = git::resolve_comparison_key(cli.comparison_key.as_deref(), &Git(&repo_root));
    let paths = git_inputs::resolve_review_paths_from_git(
        &repo_root,
        &comparison.key(),
        &StateEnv::from_process(),
    )?;
    let config = launch_config(&paths, &ConfigEnv::from_process());
    let (agent_kind, llm_cmd) = selected_agent(cli, config);
    let storage = ReviewStorage::prepare(paths);
    Ok(LaunchTarget {
        worktree: web::meta::worktree_name(&repo_root, &storage.paths.branch),
        port: server::pick_port(ports::port_for(&storage.paths, "")),
        shell_port: server::pick_port(ports::port_for(&storage.paths, "-shell")),
        reviewer: reviewer_name(),
        repo_root,
        agent_kind,
        llm_cmd,
        host: cli.host.clone(),
        comparison,
        storage,
    })
}

/// The launch's config: the file keyed by the review's repository key, so the
/// review state and the config always name the same repository. An unavailable
/// config location or file yields the defaults.
fn launch_config(paths: &ReviewPaths, environment: &ConfigEnv) -> DifConfig {
    ConfigLocation::for_repo_key(environment, &paths.repo_key).map_or_else(
        |_| DifConfig::default(),
        |location| DifConfig::load(&location.file),
    )
}

/// The comment channels: the private GitHub record (in memory when storage
/// is disabled), dispatch control, and the bridge's shared state.
fn comment_channels(target: &LaunchTarget) -> web::CommentChannels {
    let github = target
        .storage
        .when_ready(&target.storage.viewer.github)
        .map_or_else(SharedRegistry::in_memory, SharedRegistry::load);
    web::CommentChannels {
        dispatch: Arc::new(DispatchControl::new()),
        github,
        live: BridgeLive::default(),
    }
}

/// Whether a review is prepared: a valid v1 `guide.json` and `guide.md`.
pub(crate) fn review_ready(paths: &ReviewPaths) -> bool {
    matches!(
        read_doc::<GuideDoc>(&paths.guide_json()),
        ReadOutcome::Valid { .. }
    ) && paths.guide_md().is_file()
}

struct LaunchPanes {
    llm: Option<PtyPane>,
    session_id_path: Option<PathBuf>,
    held: HeldComments,
    guide: Guide,
    test_plan: Guide,
    prompts: PromptTarget,
    start_review: Option<StartReviewModal>,
}

fn prepare_panes(target: &LaunchTarget) -> LaunchPanes {
    let storage = &target.storage;
    let prompts = PromptTarget {
        agent: target.agent_kind,
        comparison: storage.paths.comparison.clone(),
    };
    let start_review = (!review_ready(&storage.paths))
        .then(|| StartReviewModal::new(&prompts, comparison_label(&target.comparison)));
    let session_id_path = storage.when_ready(storage.viewer.llm_session(target.agent_kind));
    LaunchPanes {
        llm: spawn_llm(
            &target.repo_root,
            session_id_path.as_deref(),
            target.agent_kind,
            &target.llm_cmd,
        ),
        session_id_path,
        held: HeldComments::load(storage.when_ready(&storage.viewer.held)),
        guide: Guide::new(storage.paths.guide_md()),
        test_plan: Guide::new(storage.paths.test_plan_md()),
        prompts,
        start_review,
    }
}

/// Assemble the running panes and initialize the app's event state.
fn create_app(target: LaunchTarget, surface: LaunchSurface, panes: LaunchPanes) -> App {
    App {
        llm: panes.llm,
        served_sig: surface.git_watcher.current(),
        git_watcher: surface.git_watcher,
        guide_ready: panes.start_review.is_none(),
        difit: surface.difit,
        agent_kind: target.agent_kind,
        llm_cmd: target.llm_cmd,
        focus: initial_focus(),
        port: target.port,
        difit_host: target.host,
        comparison_label: comparison_label(&target.comparison),
        repo_root: target.repo_root,
        comparison: target.comparison,
        session_id_path: panes.session_id_path,
        storage: target.storage,
        dispatcher: Dispatcher::restoring(panes.held.ids().to_vec(), panes.prompts.clone()),
        held_comments: panes.held,
        comment_channels: surface.comment_channels,
        reply_watcher: ReplyWatcher::new(),
        poller: Some(surface.poller),
        diff_settlement: DiffSettlement::default(),
        warned_sig: None,
        last_inject_at: None,
        active_diff_view: MainDiffView::Log,
        guide: panes.guide,
        test_plan: panes.test_plan,
        vim: VimState::new(),
        palette: None,
        help_open: false,
        pane_areas: PaneAreas::default(),
        selection: None,
        clicks: ClickTracker::default(),
        notice: None,
        web_shell: surface.web_shell,
        open_url: Some(surface.open_url),
        shell_port: target.shell_port,
        start_review: panes.start_review,
        prompts: panes.prompts,
        should_quit: false,
    }
}

/// The banner shown in the difit pane when the diff is live but no review has
/// been prepared. Says the diff is fully usable as-is, and how to start a review
/// if the modal was dismissed (nothing runs one automatically).
fn preparing_notice(comparison_label: &str) -> String {
    format!(
        "\r\n\x1b[36m[dif] No prepared diff review for {comparison_label}: the diff is live anyway.\x1b[0m\r\n\
         \x1b[36m[dif] Nothing is generating a review: choose Prepare in the prompt, or run review-prep in the LLM pane yourself.\x1b[0m\r\n\
         \x1b[36m[dif] Comment now if you like: your comments are saved and queued to the LLM.\x1b[0m\r\n"
    )
}

/// The initial keyboard focus for a new TUI launch.
const fn initial_focus() -> Panel {
    Panel::Llm
}

fn selected_agent(cli: &Cli, config: DifConfig) -> (AgentKind, String) {
    if cli.codex {
        (AgentKind::Codex, config.codex_cmd)
    } else {
        (AgentKind::Claude, config.claude_cmd)
    }
}

/// Text for the comparison shown in the review.
pub(crate) fn comparison_label(comparison: &ComparisonKey) -> String {
    comparison.difit_args().join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn the_preparing_notice_points_at_review_prep() {
        let notice = preparing_notice("@ develop");
        assert!(notice.contains("@ develop") && notice.contains("the diff is live"));
        assert!(notice.contains("review-prep"), "{notice}");
        assert!(!notice.contains("/diff-review"), "{notice}");
    }
    #[test]
    fn a_review_is_ready_with_a_valid_v1_guide_and_its_markdown() {
        let tmp = tempfile::tempdir().unwrap();
        let state = tmp.path().display().to_string();
        let paths = crate::protocol::addressing::create_review_paths_from_inputs(
            &crate::protocol::addressing::AddressInputs {
                xdg_state_home: Some(&state),
                home: tmp.path(),
                origin_url: None,
                common_git_dir: tmp.path(),
                branch: "b",
                comparison: "develop",
            },
        )
        .unwrap();
        fs::create_dir_all(&paths.review_dir).unwrap();
        assert!(!review_ready(&paths));
        fs::write(paths.guide_md(), "# guide").unwrap();
        fs::write(paths.guide_json(), "[]").unwrap();
        assert!(
            !review_ready(&paths),
            "a legacy bare-array guide is not ready"
        );
        fs::write(
            paths.guide_json(),
            "{\"version\": 1, \"comparison\": \"develop\", \"generatedAt\": \"2026-12-07T00:00:00Z\", \"groups\": []}\n",
        )
        .unwrap();
        assert!(review_ready(&paths));
        fs::remove_file(paths.guide_md()).unwrap();
        assert!(!review_ready(&paths), "the markdown guide is required too");
        assert!(
            !paths.threads_json().exists(),
            "readiness never creates threads.json"
        );
    }

    #[test]
    fn initial_focus_starts_on_llm_panel() {
        assert_eq!(initial_focus(), Panel::Llm);
    }

    #[test]
    fn the_launch_uses_defaults_when_the_config_root_is_unavailable() {
        let temporary_directory = tempfile::tempdir().unwrap();
        let paths = crate::protocol::addressing::create_review_paths_from_inputs(
            &crate::protocol::addressing::AddressInputs {
                xdg_state_home: temporary_directory.path().to_str(),
                home: temporary_directory.path(),
                origin_url: None,
                common_git_dir: temporary_directory.path(),
                branch: "b",
                comparison: "develop",
            },
        )
        .unwrap();
        let environment = ConfigEnv {
            xdg_config_home: Some("relative/config".into()),
            home: "relative/home".into(),
        };
        assert_eq!(launch_config(&paths, &environment), DifConfig::default());
    }

    #[test]
    fn the_launch_config_is_keyed_by_the_review_repository() {
        let temporary_directory = tempfile::tempdir().unwrap();
        let state = temporary_directory
            .path()
            .join("state")
            .display()
            .to_string();
        let paths = crate::protocol::addressing::create_review_paths_from_inputs(
            &crate::protocol::addressing::AddressInputs {
                xdg_state_home: Some(&state),
                home: temporary_directory.path(),
                origin_url: Some("git@github.com:Owner/Repo.git"),
                common_git_dir: temporary_directory.path(),
                branch: "b",
                comparison: "develop",
            },
        )
        .unwrap();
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
        assert_eq!(
            launch_config(&paths, &config_environment),
            DifConfig::default()
        );
        let file = temporary_directory
            .path()
            .join("config/difit-wrapper/owner/repo/dif.config.json");
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(&file, "{\"claude_cmd\": \"claude --model opus\"}\n").unwrap();
        assert_eq!(
            launch_config(&paths, &config_environment).claude_cmd,
            "claude --model opus"
        );
    }
}

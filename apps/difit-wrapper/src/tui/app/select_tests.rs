use std::sync::Arc;
use std::time::{Duration, Instant};

use crossterm::event::{Event, KeyModifiers, MouseButton, MouseEvent, MouseEventKind};
use ratatui::{Terminal, backend::TestBackend};
use tempfile::TempDir;

use crate::bridge::live::BridgeLive;
use crate::comparison::ComparisonKey;
use crate::git_watcher::GitWatcher;
use crate::github::registry::SharedRegistry;
use crate::inject::{dispatcher::Dispatcher, prompt::PromptTarget, reply_watcher::ReplyWatcher};
use crate::protocol::addressing::{AddressInputs, create_review_paths_from_inputs};
use crate::pty_pane::PtyPane;
use crate::session::AgentKind;
use crate::tui::{draw::draw, guide::Guide, main_diff_view::MainDiffView, vim::VimState};
use crate::viewer_state::{held::HeldComments, storage::ReviewStorage};
use crate::web::CommentChannels;

use super::{App, Panel};
use crate::tui::app::DiffSettlement;
use ratatui_mouse::HitAreas;

fn fixture() -> (TempDir, App) {
    let dir = tempfile::tempdir().unwrap();
    let repo_root = dir.path().to_path_buf();
    let storage = ReviewStorage::prepare(
        create_review_paths_from_inputs(&AddressInputs {
            xdg_state_home: dir.path().to_str(),
            home: dir.path(),
            origin_url: None,
            common_git_dir: dir.path(),
            branch: "fixture",
            comparison: ".",
        })
        .unwrap(),
    );
    let markdown = repo_root.join("document.md");
    std::fs::write(&markdown, "file.rs:12 other\n\n".repeat(20)).unwrap();
    let mut guide = Guide::new(markdown.clone());
    let mut test_plan = Guide::new(markdown);
    guide.refresh();
    test_plan.refresh();
    let pane =
        || PtyPane::spawn_shell_command_with_env("exec sleep 30", &[], &repo_root, 24, 80).unwrap();
    let prompts = PromptTarget {
        agent: AgentKind::Claude,
        comparison: ".".into(),
    };
    let app = App {
        prompts: prompts.clone(),
        llm: Some(pane()),
        difit: pane(),
        agent_kind: prompts.agent,
        llm_cmd: String::new(),
        focus: Panel::Llm,
        port: 0,
        difit_host: String::new(),
        comparison_label: ".".into(),
        git_watcher: GitWatcher::start(repo_root.clone(), Duration::from_millis(10)),
        repo_root,
        comparison: ComparisonKey::Uncommitted,
        session_id_path: None,
        storage,
        dispatcher: Dispatcher::new(prompts),
        held_comments: HeldComments::load(None),
        comment_channels: CommentChannels {
            dispatch: Arc::default(),
            github: SharedRegistry::in_memory(),
            live: BridgeLive::default(),
        },
        reply_watcher: ReplyWatcher::new(),
        poller: None,
        diff_settlement: DiffSettlement::default(),
        served_sig: None,
        warned_sig: None,
        last_inject_at: None,
        active_diff_view: MainDiffView::Guide,
        guide,
        test_plan,
        vim: VimState::new(),
        palette: None,
        help_open: false,
        mouse: crate::tui::mouse::controller(),
        hit_areas: HitAreas::new(),
        notice: None,
        web_shell: None,
        open_url: None,
        guide_ready: true,
        shell_port: 0,
        start_review: None,
        should_quit: false,
    };
    (dir, app)
}

fn frame(app: &mut App) -> Terminal<TestBackend> {
    let mut terminal = Terminal::new(TestBackend::new(100, 12)).unwrap();
    terminal.draw(|f| draw(f, app)).unwrap();
    terminal
}

fn mouse(kind: MouseEventKind, column: u16, row: u16) -> Event {
    Event::Mouse(MouseEvent {
        kind,
        column,
        row,
        modifiers: KeyModifiers::NONE,
    })
}

#[test]
fn nearby_double_click_drags_by_words_and_reports_the_copy() {
    use MouseEventKind::{Down, Drag, Up};
    let (_dir, mut app) = fixture();
    frame(&mut app);
    let now = Instant::now();
    let mut copies = Vec::new();
    let mut copy = |text: &str| {
        copies.push(text.to_owned());
        Ok(())
    };

    for (index, (kind, column)) in [
        (Down(MouseButton::Left), 1),
        (Up(MouseButton::Left), 1),
        (Down(MouseButton::Left), 2),
        (Up(MouseButton::Left), 2),
    ]
    .into_iter()
    .enumerate()
    {
        app.route_mouse(
            &mouse(kind, column, 3),
            now + Duration::from_millis(index as u64),
            &mut copy,
        );
    }
    assert_eq!(app.focus, Panel::Difit);
    assert_eq!(app.notice.as_ref().unwrap().0, "Copied 10 characters");

    let later = now + Duration::from_secs(1);
    for (kind, column) in [
        (Down(MouseButton::Left), 1),
        (Up(MouseButton::Left), 1),
        (Down(MouseButton::Left), 2),
        (Drag(MouseButton::Left), 13),
        (Up(MouseButton::Left), 13),
    ] {
        app.route_mouse(&mouse(kind, column, 3), later, &mut copy);
    }
    assert_eq!(copies, ["file.rs:12", "file.rs:12 other"]);
}

#[test]
fn wheel_moves_only_the_hovered_markdown_cursor_and_a_modal_blocks_it() {
    let (_dir, mut app) = fixture();
    frame(&mut app);
    let now = Instant::now();
    let mut copy = |_: &str| panic!("wheel must not copy");
    let wheel = mouse(MouseEventKind::ScrollDown, 1, 3);

    app.route_mouse(&wheel, now, &mut copy);
    assert_eq!(app.guide.cursor_screen_pos((0, 0)), Some((0, 3)));
    assert_eq!(app.focus, Panel::Llm);

    app.cycle_main_view_prev();
    frame(&mut app);
    app.route_mouse(&wheel, now, &mut copy);
    assert_eq!(app.test_plan.cursor_screen_pos((0, 0)), Some((0, 3)));
    assert_eq!(app.guide.cursor_screen_pos((0, 0)), Some((0, 3)));

    app.open_palette();
    app.route_mouse(&wheel, now, &mut copy);
    assert_eq!(app.test_plan.cursor_screen_pos((0, 0)), Some((0, 3)));
}

#[test]
fn idle_ticks_scroll_a_drag_and_the_highlight_belongs_to_the_drawn_view() {
    let (_dir, mut app) = fixture();
    let mut terminal = frame(&mut app);
    let now = Instant::now();
    let mut copy = |_: &str| Ok(());
    app.route_mouse(
        &mouse(MouseEventKind::Down(MouseButton::Left), 1, 3),
        now,
        &mut copy,
    );
    app.route_mouse(
        &mouse(MouseEventKind::Drag(MouseButton::Left), 5, 11),
        now,
        &mut copy,
    );
    let before = app.guide.scroll().0;
    for ms in [100, 200, 300, 400, 500] {
        app.tick_mouse(now + Duration::from_millis(ms));
    }
    assert!(app.guide.scroll().0 > before);
    app.route_mouse(
        &mouse(MouseEventKind::Up(MouseButton::Left), 5, 11),
        now + Duration::from_secs(1),
        &mut copy,
    );
    terminal.draw(|f| draw(f, &mut app)).unwrap();
    assert!(app.selection_highlight().is_some());
    app.cycle_main_view_prev();
    terminal.draw(|f| draw(f, &mut app)).unwrap();
    assert!(app.selection_highlight().is_none());
}

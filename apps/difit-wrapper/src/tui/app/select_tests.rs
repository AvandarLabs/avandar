use std::sync::Arc;
use std::time::{Duration, Instant};

use crossterm::event::{
    Event, KeyCode, KeyEvent, KeyModifiers, MouseButton, MouseEvent, MouseEventKind,
};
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
use crate::tui::{
    draw::draw, event_loop::dispatch_input, guide::Guide, main_diff_view::MainDiffView,
    vim::VimState,
};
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

#[test]
fn a_scrolled_markdown_view_copies_from_its_cursor_derived_origin() {
    let (_dir, mut app) = fixture();
    let mut terminal = frame(&mut app);
    app.guide
        .set_lines((0..20).map(|i| format!("row-{i}.rs:12")).collect());
    app.guide.cursor_down(12);
    app.guide.set_viewport(7, 48);
    let first_row = app.guide.scroll().0;
    assert!(first_row > 0);
    let now = Instant::now();
    let mut copied = String::new();
    let mut copy = |text: &str| {
        copied = text.to_owned();
        Ok(())
    };
    app.route_mouse(
        &mouse(MouseEventKind::Down(MouseButton::Left), 1, 3),
        now,
        &mut copy,
    );
    app.route_mouse(
        &mouse(MouseEventKind::Drag(MouseButton::Left), 18, 3),
        now,
        &mut copy,
    );
    app.route_mouse(
        &mouse(MouseEventKind::Up(MouseButton::Left), 18, 3),
        now,
        &mut copy,
    );
    assert_eq!(copied, format!("row-{first_row}.rs:12"));
    assert_eq!(app.guide.scroll().0, first_row);
    app.cycle_main_view_prev();
    terminal.draw(|f| draw(f, &mut app)).unwrap();
    assert!(app.selection_highlight().is_none());
}

#[test]
fn removed_markdown_documents_cannot_be_copied_with_the_keyboard() {
    for view in [MainDiffView::Guide, MainDiffView::TestPlan] {
        let (_dir, mut app) = fixture();
        app.set_main_view(view);
        let mut terminal = frame(&mut app);
        let now = Instant::now();
        let mut copies = Vec::new();
        let mut copy = |text: &str| {
            copies.push(text.to_owned());
            Ok(())
        };
        let mut enter_key = |app: &mut App, character| {
            let key = KeyEvent::new(KeyCode::Char(character), KeyModifiers::NONE);
            dispatch_input(app, &Event::Key(key), now, &mut copy);
        };

        app.select_text();
        assert!(app.select_mode_position().is_some());
        enter_key(&mut app, 'g');
        enter_key(&mut app, 'V');
        std::fs::remove_file(app.guide.path()).unwrap();
        app.update_difit_log();
        terminal.draw(|f| draw(f, &mut app)).unwrap();
        enter_key(&mut app, 'y');

        app.select_text();
        enter_key(&mut app, 'g');
        enter_key(&mut app, 'V');
        enter_key(&mut app, 'y');
        assert!(copies.is_empty(), "{view:?} copied hidden text: {copies:?}");
    }
}

#[test]
fn keyboard_selection_keeps_the_end_of_a_wide_markdown_line_on_screen() {
    let (_dir, mut app) = fixture();
    std::fs::write(
        app.guide.path(),
        format!("```\n{}Z\n```\n", "x".repeat(100)),
    )
    .unwrap();
    app.update_difit_log();
    app.focus_difit();
    let mut terminal = frame(&mut app);
    app.select_text();
    let now = Instant::now();
    let mut copy = |_: &str| panic!("moving the selection cursor must not copy");
    for code in [KeyCode::Char('g'), KeyCode::End] {
        let key = KeyEvent::new(code, KeyModifiers::NONE);
        dispatch_input(&mut app, &Event::Key(key), now, &mut copy);
    }
    terminal.draw(|f| draw(f, &mut app)).unwrap();

    let cursor = terminal.get_cursor_position().unwrap();
    assert_eq!(terminal.backend().buffer()[cursor].symbol(), "Z");
}

#[test]
fn the_selection_hint_stays_visible_after_wheeling_away_from_the_cursor() {
    let (_dir, mut app) = fixture();
    let mut terminal = frame(&mut app);
    app.llm
        .as_ref()
        .unwrap()
        .write_to_screen(&"history\r\n".repeat(64));
    app.select_text();
    let now = Instant::now();
    for _ in 0..5 {
        app.route_mouse(&mouse(MouseEventKind::ScrollUp, 51, 1), now, &mut |_| {
            panic!("wheel must not copy")
        });
    }
    terminal.draw(|f| draw(f, &mut app)).unwrap();

    assert!(app.select_mode_position().is_none());
    let buffer = terminal.backend().buffer();
    let footer: String = (0..100).map(|x| buffer[(x, 11)].symbol()).collect();
    assert!(footer.contains("Select text"), "visible footer: {footer}");
}

#[test]
fn an_open_palette_does_not_keep_an_expired_mouse_deadline() {
    let (_dir, mut app) = fixture();
    frame(&mut app);
    let now = Instant::now();
    let mut copy = |_: &str| panic!("opening the palette must not copy");
    dispatch_input(
        &mut app,
        &mouse(MouseEventKind::Down(MouseButton::Left), 1, 3),
        now,
        &mut copy,
    );
    let palette = KeyEvent::new(KeyCode::Char('p'), KeyModifiers::CONTROL);
    dispatch_input(&mut app, &Event::Key(palette), now, &mut copy);
    assert!(app.palette_open());

    app.tick_mouse(now + Duration::from_secs(1));
    assert_eq!(app.mouse.next_deadline(), None);
}

#[test]
fn copying_agent_and_log_history_preserves_each_viewport() {
    let (_dir, mut app) = fixture();
    app.active_diff_view = MainDiffView::Log;
    frame(&mut app);
    for (target, panel) in [
        (crate::tui::mouse::Target::Agent, Panel::Llm),
        (
            crate::tui::mouse::Target::Main(MainDiffView::Log),
            Panel::Difit,
        ),
    ] {
        let pane = app.pane_for(panel).unwrap();
        pane.write_to_screen(&"file.rs:12\r\n".repeat(64));
        pane.scroll_up(16);
        let offset = pane.scrollback_offset();
        assert_eq!(offset, 16);

        let area = app.hit_areas.area_of(&target).unwrap();
        let now = Instant::now();
        let mut copied = String::new();
        let mut copy = |text: &str| {
            copied = text.to_owned();
            Ok(())
        };
        for (kind, column) in [
            (MouseEventKind::Down(MouseButton::Left), area.x),
            (MouseEventKind::Drag(MouseButton::Left), area.x + 9),
            (MouseEventKind::Up(MouseButton::Left), area.x + 9),
        ] {
            app.route_mouse(&mouse(kind, column, area.y), now, &mut copy);
        }
        assert_eq!(copied, "file.rs:12");
        assert_eq!(app.notice.as_ref().unwrap().0, "Copied 10 characters");
        assert_eq!(app.pane_for(panel).unwrap().scrollback_offset(), offset);
    }
}

#[path = "forward_tests.rs"]
mod forwarding;

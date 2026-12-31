use std::fs;
use std::path::Path;
use std::thread;
use std::time::{Duration, Instant};

use crossterm::event::{
    Event, KeyCode, KeyEvent, KeyModifiers, MouseButton, MouseEvent, MouseEventKind,
};
use tempfile::TempDir;

use crate::pty_pane::PtyPane;
use crate::tui::{event_loop::dispatch_input, main_diff_view::MainDiffView, mouse::Target};

use super::{App, Panel, fixture, frame};

fn mouse_event(kind: MouseEventKind, column: u16, row: u16, modifiers: KeyModifiers) -> Event {
    Event::Mouse(MouseEvent {
        kind,
        column,
        row,
        modifiers,
    })
}

fn key(code: KeyCode, modifiers: KeyModifiers) -> Event {
    Event::Key(KeyEvent::new(code, modifiers))
}

fn with_recording_agent() -> (TempDir, App) {
    let (dir, mut app) = fixture();
    let input = dir.path().join("input");
    app.llm = Some(
        PtyPane::spawn_shell_command_with_env(
            r#"stty raw -echo; printf 'file.rs:12 other\r\nready'; exec cat > "$DIF_TEST_INPUT""#,
            &[("DIF_TEST_INPUT".into(), input.to_str().unwrap().into())],
            dir.path(),
            24,
            80,
        )
        .unwrap(),
    );
    let deadline = Instant::now() + Duration::from_secs(5);
    while !input.exists() {
        assert!(Instant::now() < deadline, "agent did not open input file");
        thread::sleep(Duration::from_millis(5));
    }
    frame(&mut app);
    let pane = app.llm.as_ref().unwrap();
    while !pane
        .parser
        .read()
        .unwrap()
        .screen()
        .contents()
        .contains("ready")
    {
        assert!(Instant::now() < deadline, "agent did not render fixture");
        thread::sleep(Duration::from_millis(5));
    }
    (dir, app)
}

fn capture_through(path: &Path, marker: u8) -> Vec<u8> {
    let deadline = Instant::now() + Duration::from_secs(5);
    loop {
        let bytes = fs::read(path).unwrap();
        if let Some(index) = bytes.iter().position(|byte| *byte == marker) {
            return bytes[..=index].to_vec();
        }
        assert!(
            Instant::now() < deadline,
            "missing marker {marker} after {bytes:?}"
        );
        thread::sleep(Duration::from_millis(5));
    }
}

#[test]
fn ctrl_n_isolates_the_new_agent_from_the_previous_mouse_session() {
    check_agent_replacement(false);
}

#[test]
fn starting_a_review_isolates_the_new_agent_from_the_previous_mouse_session() {
    check_agent_replacement(true);
}

fn check_agent_replacement(start_review: bool) {
    use crate::tui::start_review::StartReviewModal;
    use MouseEventKind::{Down, Drag, Up};

    let (dir, mut app) = fixture();
    frame(&mut app);
    let old = app.llm.as_ref().unwrap();
    let old_reader = old.parser.clone();
    old.write_to_screen(&"history\r\n".repeat(30));
    old.write_to_screen("\x1b[?1049h\x1b[?1h\x1b[?1000h\x1b[?1006h");
    let area = app.hit_areas.area_of(&Target::Agent).unwrap();
    let event = |kind, x| mouse_event(kind, area.x + x, area.y, KeyModifiers::NONE);
    let left = MouseButton::Left;
    let now = Instant::now();
    let mut copied = Vec::new();
    let mut copy = |s: &str| {
        copied.push(s.to_owned());
        Ok(())
    };
    dispatch_input(&mut app, &event(Down(left), 0), now, &mut copy);
    assert_eq!(app.mouse.gesture_owner(), Some(&Target::Agent));

    let input = dir.path().join("replacement");
    app.llm_cmd = "stty raw -echo; exec cat > replacement #".into();
    let deadline = Instant::now() + Duration::from_secs(5);
    if start_review {
        let old = app.llm.as_mut().unwrap();
        old.kill_child();
        while old.is_alive() {
            assert!(Instant::now() < deadline);
            thread::sleep(Duration::from_millis(5));
        }
        app.start_review = Some(StartReviewModal::new(&app.prompts, ".".into()));
        app.confirm_start_review();
    } else {
        dispatch_input(
            &mut app,
            &key(KeyCode::Char('n'), KeyModifiers::CONTROL),
            now,
            &mut copy,
        );
    }
    while !input.exists() {
        assert!(Instant::now() < deadline, "replacement did not start");
        thread::sleep(Duration::from_millis(5));
    }
    // A read completed on the previous PTY after the new writer was installed.
    old_reader
        .write()
        .unwrap()
        .process(b"\x1b[?1003h\x1b[?1005h");
    let pane = app.llm.as_ref().unwrap();
    {
        let parser = pane.parser.read().unwrap();
        let screen = parser.screen();
        assert!(!screen.alternate_screen());
        assert!(!screen.application_cursor());
        assert_eq!(screen.mouse_protocol_mode(), vt100::MouseProtocolMode::None);
        assert_eq!(
            screen.mouse_protocol_encoding(),
            vt100::MouseProtocolEncoding::Default
        );
        drop(parser);
    }
    pane.scroll_up(5);
    assert_eq!(pane.scrollback_offset(), 5);
    assert!(
        pane.parser
            .read()
            .unwrap()
            .screen()
            .contents()
            .contains("history")
    );
    pane.scroll_down(5);
    pane.write_to_screen("\x1b[Hfile.rs:12");
    dispatch_input(&mut app, &event(Up(left), 0), now, &mut copy);
    for (kind, x) in [(Down(left), 0), (Drag(left), 9), (Up(left), 9)] {
        dispatch_input(&mut app, &event(kind, x), now, &mut copy);
    }
    app.llm.as_ref().unwrap().send(vec![b'~']);
    assert_eq!(capture_through(&input, b'~'), b"~");
    app.llm
        .as_ref()
        .unwrap()
        .write_to_screen("\x1b[?1000h\x1b[?1006h");
    for kind in [Down(left), Up(left)] {
        dispatch_input(&mut app, &event(kind, 0), now, &mut copy);
    }
    assert_eq!(copied, ["file.rs:12"]);
    app.llm.as_ref().unwrap().send(vec![b'!']);
    assert_eq!(capture_through(&input, b'!'), b"~\x1b[<0;1;1M\x1b[<0;1;1m!");
}

#[test]
fn forwards_only_agent_mouse_bytes_and_keeps_modified_copy_and_modals_local() {
    let (dir, mut app) = with_recording_agent();
    app.active_diff_view = MainDiffView::Log;
    frame(&mut app);
    app.focus_difit();
    app.llm
        .as_ref()
        .unwrap()
        .write_to_screen("\x1b[?1000h\x1b[?1006h");
    app.difit.write_to_screen("\x1b[?1000h\x1b[?1006hlog.rs:12");
    let log = app
        .hit_areas
        .area_of(&Target::Main(MainDiffView::Log))
        .unwrap();
    let agent = app.hit_areas.area_of(&Target::Agent).unwrap();
    let mut copies = Vec::new();
    let mut copy = |text: &str| {
        copies.push(text.to_owned());
        Ok(())
    };
    let left = MouseButton::Left;
    let now = Instant::now();
    let click = |kind, modifiers| mouse_event(kind, agent.x, agent.y, modifiers);

    for kind in [MouseEventKind::Down(left), MouseEventKind::Up(left)] {
        dispatch_input(&mut app, &click(kind, KeyModifiers::NONE), now, &mut copy);
    }
    assert_eq!(app.focus, Panel::Llm);
    app.open_palette();
    for kind in [
        MouseEventKind::Down(left),
        MouseEventKind::Up(left),
        MouseEventKind::ScrollUp,
    ] {
        dispatch_input(&mut app, &click(kind, KeyModifiers::NONE), now, &mut copy);
    }
    app.close_palette();

    let mut at = now;
    for modifier in [KeyModifiers::SHIFT, KeyModifiers::ALT] {
        at += Duration::from_secs(1);
        app.focus_difit();
        for (kind, column) in [
            (MouseEventKind::Down(left), agent.x),
            (MouseEventKind::Drag(left), agent.x + 9),
            (MouseEventKind::Up(left), agent.x + 9),
        ] {
            dispatch_input(
                &mut app,
                &mouse_event(kind, column, agent.y, modifier),
                at,
                &mut copy,
            );
        }
        assert_eq!(app.focus, Panel::Llm);
    }
    for (kind, column) in [
        (MouseEventKind::Down(left), log.x),
        (MouseEventKind::Drag(left), log.x + 8),
        (MouseEventKind::Up(left), log.x + 8),
    ] {
        dispatch_input(
            &mut app,
            &mouse_event(kind, column, log.y, KeyModifiers::NONE),
            at,
            &mut copy,
        );
    }
    assert_eq!(app.focus, Panel::Difit);
    assert_eq!(copies, ["file.rs:12", "file.rs:12", "log.rs:12"]);
    app.llm.as_ref().unwrap().send(b"~".to_vec());
    assert_eq!(
        capture_through(&dir.path().join("input"), b'~'),
        b"\x1b[<0;1;1M\x1b[<0;1;1m~"
    );
}

#[test]
fn alternate_agent_wheel_follows_application_cursor_mode() {
    let (dir, mut app) = with_recording_agent();
    app.llm
        .as_ref()
        .unwrap()
        .write_to_screen("\x1b[?1049h\x1b[?1h");
    let area = app.hit_areas.area_of(&Target::Agent).unwrap();
    let now = Instant::now();
    let mut copy = |_: &str| panic!("wheel must not copy");
    for kind in [MouseEventKind::ScrollUp, MouseEventKind::ScrollDown] {
        dispatch_input(
            &mut app,
            &mouse_event(kind, area.x, area.y, KeyModifiers::NONE),
            now,
            &mut copy,
        );
    }
    app.llm.as_ref().unwrap().send(b"~".to_vec());
    assert_eq!(
        capture_through(&dir.path().join("input"), b'~'),
        b"\x1bOA\x1bOA\x1bOA\x1bOB\x1bOB\x1bOB~"
    );
}

#[test]
fn mouse_copy_in_select_mode_shows_the_result_then_restores_the_hint() {
    use MouseEventKind::{Down, Drag, Up};

    for (succeed, expected) in [
        (true, "Copied 10 characters"),
        (false, "Copy failed: clipboard unavailable"),
    ] {
        let (_dir, mut app) = fixture();
        frame(&mut app);
        app.llm
            .as_ref()
            .unwrap()
            .write_to_screen("file.rs:12 other");
        app.select_text();
        let area = app.hit_areas.area_of(&Target::Agent).unwrap();
        let left = MouseButton::Left;
        for (kind, offset) in [(Down(left), 0), (Drag(left), 9), (Up(left), 9)] {
            let event = mouse_event(kind, area.x + offset, area.y, KeyModifiers::NONE);
            dispatch_input(&mut app, &event, Instant::now(), &mut |text| {
                assert_eq!(text, "file.rs:12");
                anyhow::ensure!(succeed, "clipboard unavailable");
                Ok(())
            });
        }
        let footer = |app: &mut App| {
            let terminal = frame(app);
            let buffer = terminal.backend().buffer();
            (0..buffer.area.width)
                .map(|x| buffer[(x, buffer.area.bottom() - 1)].symbol())
                .collect::<String>()
        };
        let result = footer(&mut app);
        assert!(result.contains(expected), "{result}");
        app.notice.as_mut().unwrap().1 -= Duration::from_secs(3);
        assert!(footer(&mut app).contains("Select text"));
    }
}

#[test]
fn select_text_hint_fits_beside_shortcuts_at_80_columns() {
    use ratatui::{Terminal, backend::TestBackend};

    let (_dir, mut app) = fixture();
    let mut terminal = Terminal::new(TestBackend::new(80, 24)).unwrap();
    terminal
        .draw(|f| crate::tui::draw::draw(f, &mut app))
        .unwrap();
    app.llm.as_ref().unwrap().write_to_screen("file.rs:12");
    app.select_text();
    terminal
        .draw(|f| crate::tui::draw::draw(f, &mut app))
        .unwrap();
    let buffer = terminal.backend().buffer();
    let footer: String = (0..80).map(|x| buffer[(x, 23)].symbol()).collect();
    for hint in ["Select text", "y copy", "Esc cancel", "Alt+S shortcuts"] {
        assert!(footer.contains(hint), "{footer}");
    }
}

#[test]
fn palette_select_text_consumes_agent_keys_and_copies_once() {
    let (dir, mut app) = with_recording_agent();
    app.llm
        .as_ref()
        .unwrap()
        .write_to_screen("\x1b[?1000h\x1b[?1006h");
    let now = Instant::now();
    let mut copies = Vec::new();
    let mut copy = |text: &str| {
        copies.push(text.to_owned());
        Ok(())
    };
    dispatch_input(
        &mut app,
        &key(KeyCode::Char('p'), KeyModifiers::CONTROL),
        now,
        &mut copy,
    );
    for character in "Select text".chars() {
        dispatch_input(
            &mut app,
            &key(KeyCode::Char(character), KeyModifiers::NONE),
            now,
            &mut copy,
        );
    }
    dispatch_input(
        &mut app,
        &key(KeyCode::Enter, KeyModifiers::NONE),
        now,
        &mut copy,
    );
    assert_eq!(app.mouse.select_mode_target(), Some(&Target::Agent));
    assert!(app.select_mode_position().is_some());
    for character in ['z', 'g', 'W', 'y', '~'] {
        let modifiers = if character == 'W' {
            KeyModifiers::SHIFT
        } else {
            KeyModifiers::NONE
        };
        dispatch_input(
            &mut app,
            &key(KeyCode::Char(character), modifiers),
            now,
            &mut copy,
        );
    }
    assert_eq!(copies, ["file.rs:12"]);
    assert!(app.mouse.select_mode_target().is_none());
    assert_eq!(capture_through(&dir.path().join("input"), b'~'), b"~");
}

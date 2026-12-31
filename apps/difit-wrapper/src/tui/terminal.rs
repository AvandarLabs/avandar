//! Terminal lifecycle for the drawing stream, including panic cleanup.

use std::io::{Stdout, Write, stdout};
use std::panic::{AssertUnwindSafe, catch_unwind, resume_unwind, set_hook, take_hook};
use std::sync::Arc;

use anyhow::{Context, Result};
use crossterm::cursor::Show;
use crossterm::execute;
use crossterm::terminal::{
    EnterAlternateScreen, LeaveAlternateScreen, disable_raw_mode, enable_raw_mode,
};
use ratatui::{Terminal, backend::CrosstermBackend};
use ratatui_mouse::{disable_mouse_reporting, enable_mouse_reporting};

type DrawingTerminal = Terminal<CrosstermBackend<Stdout>>;

/// Run the event loop with reporting enabled and restore the drawing stream
/// before returning or reporting a panic on the drawing thread.
pub(super) fn with_terminal(run: impl FnOnce(&mut DrawingTerminal) -> Result<()>) -> Result<()> {
    enable_raw_mode().context("enabling raw mode")?;

    let owner = std::thread::current().id();
    let previous = Arc::new(take_hook());
    let panic_reporter = Arc::clone(&previous);
    set_hook(Box::new(move |info| {
        if std::thread::current().id() == owner {
            let _ = restore(&mut stdout());
        }
        panic_reporter(info);
    }));

    let result = catch_unwind(AssertUnwindSafe(|| {
        let mut out = stdout();
        execute!(out, EnterAlternateScreen).context("entering alternate screen")?;
        enable_mouse_reporting(&mut out).context("enabling mouse reporting")?;
        let mut terminal =
            Terminal::new(CrosstermBackend::new(out)).context("creating terminal")?;
        run(&mut terminal)
    }));
    set_hook(Box::new(move |info| previous(info)));

    match result {
        Ok(result) => {
            let cleanup = restore(&mut stdout());
            result.and(cleanup)
        }
        Err(payload) => resume_unwind(payload),
    }
}

fn restore(out: &mut impl Write) -> Result<()> {
    // Try every step even if an earlier write or flush failed.
    let mouse = disable_mouse_reporting(out).context("disabling mouse reporting");
    let alternate = execute!(out, LeaveAlternateScreen).context("leaving alternate screen");
    let cursor = execute!(out, Show).context("showing cursor");
    let raw = disable_raw_mode().context("disabling raw mode");
    mouse.and(alternate).and(cursor).and(raw)
}

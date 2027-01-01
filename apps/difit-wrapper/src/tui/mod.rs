//! The terminal UI: a two-pane shell (difit log + LLM) with live comment
//! injection. [`run`] owns terminal setup/teardown around the event loop.

pub mod app;
pub mod change_alert;
pub mod draw;
pub mod draw_help;
pub mod draw_palette;
pub mod event_loop;
pub mod guide;
pub mod keymap;
pub mod main_diff_view;
pub mod markdown;
pub mod modal_layout;
pub mod mouse;
pub mod open_target;
pub mod palette;
pub mod shortcuts;
pub mod start_review;
pub mod startup;
pub mod vim;

mod terminal;

use anyhow::Result;

use crate::cli::Cli;

/// Launch the review and run the TUI to completion.
///
/// difit, the LLM session, and the poller are all torn down when the
/// returned [`App`](app::App) drops at the end of this function.
pub fn run(cli: &Cli) -> Result<()> {
    let mut app = startup::launch(cli)?;
    let result = terminal::with_terminal(|terminal| event_loop::run_event_loop(terminal, &mut app));
    if let Some(path) = app.storage.when_ready(&app.storage.viewer.session) {
        crate::viewer_state::runtime::remove(&path);
    }
    result
}

#[cfg(all(test, unix))]
mod terminal_tests;

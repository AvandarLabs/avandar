//! Hit targets and defaults for the dif mouse controller.

use ratatui_mouse::{MouseController, MouseSettings};

use super::main_diff_view::MainDiffView;
/// Interactive targets registered by the most recent frame.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Target {
    /// The visible main pane, identified by its view.
    Main(MainDiffView),
    /// The agent terminal.
    Agent,
    /// A tab in the main pane's view strip.
    Tab(MainDiffView),
}

pub(super) fn controller() -> MouseController<Target> {
    let mut settings = MouseSettings::default();
    settings.is_passthrough_enabled = false;
    settings.is_wheel_to_arrows_enabled = false;
    MouseController::new(settings)
}

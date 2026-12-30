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

/// Create the controller that handles gestures over dif's pane and tab targets.
pub(super) fn controller() -> MouseController<Target> {
    MouseController::new(MouseSettings::default())
}

//! Window geometry restoration, native menu coordination, shutdown arbitration, and part startup.

pub mod bounds;
pub mod menu;
pub mod runtime;
pub mod shutdown;
pub mod startup;

pub use crate::host::CloseReason;
pub use bounds::{
    APP_IDENTIFIER, DEFAULT_WINDOW_HEIGHT, DEFAULT_WINDOW_WIDTH, GEOMETRY_FILENAME,
    MIN_WINDOW_HEIGHT, MIN_WINDOW_WIDTH, Rect, collect_available_work_areas, default_bounds,
    geometry_file_path, load_saved_geometry, persist_window_geometry, rect_from_physical,
    restore_bounds, restore_window_geometry, save_geometry,
};
pub use menu::{
    EditAction, MenuDispatch, MenuItemId, MenuItemSpec, MenuPlatform, MenuSpec, SubmenuEntry,
    SubmenuSpec, WindowAction, build_menu_spec, build_tauri_menu, default_bootstrap_menu_labels,
    dispatch_menu_id, dispatch_menu_item,
};
pub use runtime::{
    AboutDeliveryState, ManagedWindowState, WindowWorkState, apply_close_reply, apply_menu_labels,
    handle_menu_event, handle_run_event, handle_window_event, restore_main_window,
};
pub use shutdown::{
    CleanupOutcome, CloseAction, DEFAULT_CLEANUP_TIMEOUT, PendingClose, ShutdownCoordinator,
    run_bounded_cleanup,
};
pub use startup::{
    DefaultPartLauncher, FocusableWindow, PartLaunchOutcome, PartLauncher, bootstrap_host_parts,
    build_host_state, focus_main_window, part_state_from_outcome, restore_and_focus_window,
};

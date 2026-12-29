//! Window geometry restoration, native menu coordination, shutdown arbitration, and part startup.

pub mod bounds;
pub mod menu;
pub mod runtime;
pub mod shutdown;
pub mod startup;

pub use crate::host::CloseReason;
pub use bounds::{
    APP_IDENTIFIER, DEFAULT_GEOMETRY_DEBOUNCE, DEFAULT_WINDOW_HEIGHT, DEFAULT_WINDOW_WIDTH,
    DebouncedGeometryWriter, GEOMETRY_FILENAME, MIN_WINDOW_HEIGHT, MIN_WINDOW_WIDTH, Rect,
    capture_window_geometry, collect_available_work_areas, content_area_within, default_bounds,
    geometry_file_path, load_saved_geometry, outer_bounds_from_content, persist_window_geometry,
    rect_from_physical, rect_from_virtual_desktop_physical, restore_bounds, restore_framed_bounds,
    restore_window_geometry, save_geometry, scaled_default_bounds, scaled_default_framed_bounds,
    should_capture_window_geometry,
};
pub use menu::{
    EditAction, MenuDispatch, MenuItemId, MenuItemSpec, MenuPlatform, MenuSpec, SubmenuEntry,
    SubmenuSpec, WindowAction, build_menu_spec, build_tauri_menu, default_bootstrap_menu_labels,
    dispatch_menu_id, dispatch_menu_item,
};
pub use runtime::{
    AboutDeliveryState, CloseExitMode, ManagedWindowState, WindowWorkState, apply_close_reply,
    apply_menu_labels, deliver_close_request_with, exit_mode_for_reason, finish_close_reply,
    finish_renderer_snapshot, flush_deferred_about_with, handle_menu_event, handle_run_event,
    handle_window_event, reemit_pending_close_after_snapshot_with, restore_main_window,
    should_flush_geometry_on_run_event,
};
pub use shutdown::{
    CleanupOutcome, CloseAction, DEFAULT_CLEANUP_TIMEOUT, PendingClose, ShutdownCoordinator,
    run_bounded_cleanup,
};
pub use startup::{
    DefaultPartLauncher, FocusableWindow, PartLaunchOutcome, PartLauncher, bootstrap_host_parts,
    bootstrap_host_parts_with_errors, build_host_state, focus_main_window, part_error_from_outcome,
    part_state_from_outcome, part_transition_from_outcome, restore_and_focus_window,
};

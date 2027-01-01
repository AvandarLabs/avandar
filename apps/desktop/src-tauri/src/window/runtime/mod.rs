//! Thin Tauri runtime integration for window placement, menus, and shutdown coordination.
//!
//! # Lock ordering
//!
//! Whenever both [`crate::host::ManagedHost`] and [`ManagedWindowState`] are accessed in one
//! call chain, locks are acquired in the strict acyclic order:
//! `ManagedHost` -> `ManagedWindowState::coordinator` / `ManagedWindowState::work_state`.
//! Because `tauri-runtime-wry`'s `AppHandle::run_on_main_thread` executes inline when already
//! called on the main UI thread, handlers invoked while `ManagedHost` is locked
//! ([`apply_menu_labels`] and [`apply_close_reply`]) never re-enter `ManagedHost` or start
//! shutdown inline. Instead, [`finish_renderer_snapshot`] and [`finish_close_reply`] run strictly
//! after `ManagedHost::with_state` drops its guard.

mod handlers;
mod state;

pub use handlers::{
    apply_close_reply, apply_menu_labels, finish_close_reply, finish_renderer_snapshot,
    handle_menu_event, handle_page_load, handle_run_event, handle_window_event,
    restore_main_window,
};
pub use state::{
    AboutDeliveryState, CloseExitMode, ManagedWindowState, WindowWorkState,
    deliver_close_request_with, exit_mode_for_reason, flush_deferred_about_with,
    handle_main_document_load_start, reemit_pending_close_after_snapshot_with,
};

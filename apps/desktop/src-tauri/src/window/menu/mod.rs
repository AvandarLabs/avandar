//! Native desktop menu specification, platform shortcuts, Tauri builder, and dispatch.

mod spec;
mod tauri_menu;

pub use spec::{
    EditAction, MenuDispatch, MenuItemId, MenuItemSpec, MenuPlatform, MenuSpec, SubmenuEntry,
    SubmenuSpec, WindowAction, build_menu_spec, default_bootstrap_menu_labels, dispatch_menu_id,
    dispatch_menu_item,
};
pub use tauri_menu::build_tauri_menu;

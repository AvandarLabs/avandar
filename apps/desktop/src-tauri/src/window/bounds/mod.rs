//! Window bounds validation, DPI conversion, and debounced geometry-only persistence.

mod adapter;
mod geometry;
mod persistence;

pub use adapter::{
    capture_window_geometry, collect_available_work_areas, restore_window_geometry,
    should_capture_window_geometry,
};
pub use geometry::{
    APP_IDENTIFIER, DEFAULT_GEOMETRY_DEBOUNCE, DEFAULT_WINDOW_HEIGHT, DEFAULT_WINDOW_WIDTH,
    GEOMETRY_FILENAME, MIN_WINDOW_HEIGHT, MIN_WINDOW_WIDTH, Rect, content_area_within,
    default_bounds, outer_bounds_from_content, rect_from_physical,
    rect_from_virtual_desktop_physical, restore_bounds, restore_framed_bounds,
    scaled_default_bounds, scaled_default_framed_bounds,
};
pub use persistence::{DebouncedGeometryWriter, load_saved_geometry, save_geometry};

//! Tauri `WebviewWindow` monitor discovery, restore, and geometry capture adapters.

use std::path::Path;

#[cfg(not(target_os = "windows"))]
use tauri::{LogicalPosition, LogicalSize};
#[cfg(target_os = "windows")]
use tauri::{PhysicalPosition, PhysicalSize};
use tauri::{Position, Runtime, Size, WebviewWindow};

use super::geometry::Rect;
#[cfg(not(target_os = "windows"))]
use super::geometry::{default_bounds, rect_from_physical, restore_bounds};
#[cfg(target_os = "windows")]
use super::geometry::{
    rect_from_virtual_desktop_physical, restore_framed_bounds, scaled_default_framed_bounds,
};
use super::persistence::load_saved_geometry;

fn monitor_work_area_to_rect(monitor: &tauri::Monitor) -> Option<Rect> {
    let area = monitor.work_area();
    #[cfg(target_os = "windows")]
    {
        rect_from_virtual_desktop_physical(
            area.position.x,
            area.position.y,
            area.size.width,
            area.size.height,
        )
    }
    #[cfg(not(target_os = "windows"))]
    {
        rect_from_physical(
            area.position.x,
            area.position.y,
            area.size.width,
            area.size.height,
            monitor.scale_factor(),
        )
    }
}

/// Collects connected monitor work areas with the primary monitor first.
#[must_use]
pub fn collect_available_work_areas<R: Runtime>(window: &WebviewWindow<R>) -> Vec<Rect> {
    let primary_rect = window
        .primary_monitor()
        .ok()
        .flatten()
        .as_ref()
        .and_then(monitor_work_area_to_rect);

    let mut areas = Vec::new();
    if let Some(primary) = primary_rect {
        areas.push(primary);
    }

    if let Ok(monitors) = window.available_monitors() {
        for monitor in &monitors {
            if let Some(rect) =
                monitor_work_area_to_rect(monitor).filter(|rect| !areas.contains(rect))
            {
                areas.push(rect);
            }
        }
    }
    areas
}

/// Pure predicate deciding whether normal window bounds should be captured and persisted.
#[must_use]
pub const fn should_capture_window_geometry(
    is_minimized: bool,
    is_maximized: bool,
    is_fullscreen: bool,
) -> bool {
    !is_minimized && !is_maximized && !is_fullscreen
}

#[cfg(target_os = "windows")]
fn round_f64_to_i32(value: f64) -> i32 {
    let clamped = value
        .round()
        .clamp(f64::from(i32::MIN), f64::from(i32::MAX));
    format!("{clamped:.0}").parse::<i32>().unwrap_or(0)
}

#[cfg(target_os = "windows")]
fn round_f64_to_u32(value: f64) -> u32 {
    let clamped = value.round().clamp(1.0, f64::from(u32::MAX));
    format!("{clamped:.0}").parse::<u32>().unwrap_or(1)
}

#[cfg(target_os = "windows")]
fn window_frame_extents<R: Runtime>(window: &WebviewWindow<R>) -> (u32, u32) {
    let Ok(outer) = window.outer_size() else {
        return (0, 0);
    };
    let Ok(inner) = window.inner_size() else {
        return (0, 0);
    };
    (
        outer.width.saturating_sub(inner.width),
        outer.height.saturating_sub(inner.height),
    )
}

#[cfg(target_os = "windows")]
fn apply_windows_framed_bounds<R: Runtime>(
    window: &WebviewWindow<R>,
    saved: Option<Rect>,
    available: &[Rect],
    primary_scale: f64,
    frame: (u32, u32),
) {
    let target = saved.map_or_else(
        || {
            scaled_default_framed_bounds(
                available,
                primary_scale,
                f64::from(frame.0),
                f64::from(frame.1),
            )
        },
        |rect| restore_framed_bounds(rect, available, f64::from(frame.0), f64::from(frame.1)),
    );
    let _ = window.set_position(Position::Physical(PhysicalPosition::new(
        round_f64_to_i32(target.x),
        round_f64_to_i32(target.y),
    )));
    let _ = window.set_size(Size::Physical(PhysicalSize::new(
        round_f64_to_u32(target.width),
        round_f64_to_u32(target.height),
    )));
}

/// Restores saved geometry onto `window` (or centers default `1280x800`), clamped into view.
///
/// Applies position before size so moving onto a monitor with a different scale factor does
/// not distort the restored window dimensions.
pub fn restore_window_geometry<R: Runtime>(window: &WebviewWindow<R>, path: Option<&Path>) {
    let available = collect_available_work_areas(window);
    #[cfg(target_os = "windows")]
    {
        let saved = path.and_then(load_saved_geometry);
        let primary_scale = window
            .primary_monitor()
            .ok()
            .flatten()
            .map_or(1.0, |monitor| monitor.scale_factor());
        let initial_frame = window_frame_extents(window);
        apply_windows_framed_bounds(window, saved, &available, primary_scale, initial_frame);

        let settled_frame = window_frame_extents(window);
        let outer_fits = match (window.outer_position(), window.outer_size()) {
            (Ok(position), Ok(size)) => {
                rect_from_virtual_desktop_physical(position.x, position.y, size.width, size.height)
                    .is_some_and(|outer| available.iter().any(|area| area.contains_rect(outer)))
            }
            _ => true,
        };
        if !available.is_empty() && (settled_frame != initial_frame || !outer_fits) {
            apply_windows_framed_bounds(window, saved, &available, primary_scale, settled_frame);
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let target = path.and_then(load_saved_geometry).map_or_else(
            || default_bounds(&available),
            |saved| restore_bounds(saved, &available),
        );
        let _ = window.set_position(Position::Logical(LogicalPosition::new(target.x, target.y)));
        let _ = window.set_size(Size::Logical(LogicalSize::new(target.width, target.height)));
    }
}

/// Captures `window`'s current normal geometry (skipping minimized, maximized, and fullscreen).
#[must_use]
pub fn capture_window_geometry<R: Runtime>(window: &WebviewWindow<R>) -> Option<Rect> {
    let is_minimized = window.is_minimized().unwrap_or(false);
    let is_maximized = window.is_maximized().unwrap_or(false);
    let is_fullscreen = window.is_fullscreen().unwrap_or(false);
    if !should_capture_window_geometry(is_minimized, is_maximized, is_fullscreen) {
        return None;
    }
    let position = window.outer_position().ok()?;
    let size = window.inner_size().ok()?;
    #[cfg(target_os = "windows")]
    {
        rect_from_virtual_desktop_physical(position.x, position.y, size.width, size.height)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let scale_factor = window.scale_factor().ok()?;
        rect_from_physical(
            position.x,
            position.y,
            size.width,
            size.height,
            scale_factor,
        )
    }
}

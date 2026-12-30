//! Pure window bounds, DPI conversion, and monitor clamping math.

use std::time::Duration;

use serde::{Deserialize, Serialize};

/// Bundle identifier under which desktop window geometry is persisted.
pub const APP_IDENTIFIER: &str = "com.avandarlabs.desktop";

/// Filename storing only the serialized window geometry.
pub const GEOMETRY_FILENAME: &str = "window-geometry.json";

/// Default logical window width in display-independent points.
pub const DEFAULT_WINDOW_WIDTH: f64 = 1280.0;

/// Default logical window height in display-independent points.
pub const DEFAULT_WINDOW_HEIGHT: f64 = 800.0;

/// Minimum logical window width enforced when restoring geometry.
pub const MIN_WINDOW_WIDTH: f64 = 320.0;

/// Minimum logical window height enforced when restoring geometry.
pub const MIN_WINDOW_HEIGHT: f64 = 240.0;

/// Default coalesce delay before writing captured window geometry off the UI thread.
pub const DEFAULT_GEOMETRY_DEBOUNCE: Duration = Duration::from_millis(250);

/// Window or monitor work-area rectangle.
///
/// Coordinates use logical display-independent points on macOS and Linux, and
/// unified Win32 virtual-desktop physical pixels on Windows so mixed-DPI monitors
/// stay contiguous without double-scaling offsets.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rect {
    /// Horizontal origin.
    pub x: f64,
    /// Vertical origin.
    pub y: f64,
    /// Rectangle width.
    pub width: f64,
    /// Rectangle height.
    pub height: f64,
}

impl Rect {
    /// Constructs a rectangle from origin and dimensions.
    #[must_use]
    pub const fn new(x: f64, y: f64, width: f64, height: f64) -> Self {
        Self {
            x,
            y,
            width,
            height,
        }
    }

    /// Returns `true` when every coordinate and dimension is finite.
    #[must_use]
    pub const fn is_finite(self) -> bool {
        self.x.is_finite()
            && self.y.is_finite()
            && self.width.is_finite()
            && self.height.is_finite()
    }

    /// Returns `true` when all coordinates are finite and width and height are positive.
    #[must_use]
    pub fn is_valid_area(self) -> bool {
        self.is_finite() && self.width > 0.0 && self.height > 0.0
    }

    /// Returns `true` when `inner` lies completely inside `self`.
    #[must_use]
    pub fn contains_rect(self, inner: Self) -> bool {
        self.is_valid_area()
            && inner.is_valid_area()
            && inner.x >= self.x
            && inner.y >= self.y
            && inner.x + inner.width <= self.x + self.width
            && inner.y + inner.height <= self.y + self.height
    }

    /// Computes the overlapping area between `self` and `other`, or `0.0` if disjoint/invalid.
    #[must_use]
    pub fn intersection_area(self, other: Self) -> f64 {
        if !self.is_valid_area() || !other.is_valid_area() {
            return 0.0;
        }
        let left = self.x.max(other.x);
        let top = self.y.max(other.y);
        let right = (self.x + self.width).min(other.x + other.width);
        let bottom = (self.y + self.height).min(other.y + other.height);
        let overlap_width = (right - left).max(0.0);
        let overlap_height = (bottom - top).max(0.0);
        overlap_width * overlap_height
    }
}

fn sanitize_dimension(value: f64, minimum: f64, default: f64) -> f64 {
    if value.is_finite() && value > 0.0 {
        value.max(minimum)
    } else {
        default
    }
}

fn clamp_into_area(saved: Rect, target: Rect) -> Rect {
    let raw_width = sanitize_dimension(saved.width, MIN_WINDOW_WIDTH, DEFAULT_WINDOW_WIDTH);
    let raw_height = sanitize_dimension(saved.height, MIN_WINDOW_HEIGHT, DEFAULT_WINDOW_HEIGHT);
    let width = raw_width.min(target.width);
    let height = raw_height.min(target.height);

    let extra_x = (target.width - width).max(0.0);
    let extra_y = (target.height - height).max(0.0);
    let x = if saved.x.is_finite() {
        saved.x.clamp(target.x, target.x + extra_x)
    } else {
        target.x + extra_x / 2.0
    };
    let y = if saved.y.is_finite() {
        saved.y.clamp(target.y, target.y + extra_y)
    } else {
        target.y + extra_y / 2.0
    };
    Rect::new(x, y, width, height)
}

/// Restores saved window bounds clamped into connected monitor work areas.
///
/// Non-finite or non-positive saved dimensions fall back to the `1280x800` default clamped
/// into the primary work area. A saved rectangle on a disconnected display is clamped into
/// view on the primary connected work area.
#[must_use]
pub fn restore_bounds(saved: Rect, available: &[Rect]) -> Rect {
    let areas: Vec<Rect> = available
        .iter()
        .copied()
        .filter(|area| area.is_valid_area())
        .collect();
    let Some(&primary) = areas.first() else {
        let width = sanitize_dimension(saved.width, MIN_WINDOW_WIDTH, DEFAULT_WINDOW_WIDTH);
        let height = sanitize_dimension(saved.height, MIN_WINDOW_HEIGHT, DEFAULT_WINDOW_HEIGHT);
        let x = if saved.x.is_finite() { saved.x } else { 0.0 };
        let y = if saved.y.is_finite() { saved.y } else { 0.0 };
        return Rect::new(x, y, width, height);
    };

    let target = if saved.x.is_finite() && saved.y.is_finite() {
        let candidate = Rect::new(
            saved.x,
            saved.y,
            sanitize_dimension(saved.width, MIN_WINDOW_WIDTH, DEFAULT_WINDOW_WIDTH),
            sanitize_dimension(saved.height, MIN_WINDOW_HEIGHT, DEFAULT_WINDOW_HEIGHT),
        );
        areas
            .into_iter()
            .fold((primary, 0.0_f64), |(best_area, best_overlap), area| {
                let overlap = area.intersection_area(candidate);
                if overlap > best_overlap {
                    (area, overlap)
                } else {
                    (best_area, best_overlap)
                }
            })
            .0
    } else {
        primary
    };

    clamp_into_area(saved, target)
}

/// Computes centered default `1280x800` bounds clamped into connected monitor work areas.
#[must_use]
pub fn default_bounds(available: &[Rect]) -> Rect {
    restore_bounds(
        Rect::new(
            f64::NAN,
            f64::NAN,
            DEFAULT_WINDOW_WIDTH,
            DEFAULT_WINDOW_HEIGHT,
        ),
        available,
    )
}

/// Computes centered default bounds scaled by `scale_factor` (used in physical-pixel spaces
/// such as Win32 mixed-DPI virtual desktops) and clamped into `available`.
#[must_use]
pub fn scaled_default_bounds(available: &[Rect], scale_factor: f64) -> Rect {
    let effective_scale = if scale_factor.is_finite() && scale_factor > 0.0 {
        scale_factor
    } else {
        1.0
    };
    restore_bounds(
        Rect::new(
            f64::NAN,
            f64::NAN,
            DEFAULT_WINDOW_WIDTH * effective_scale,
            DEFAULT_WINDOW_HEIGHT * effective_scale,
        ),
        available,
    )
}

const fn sanitize_frame_extent(value: f64) -> f64 {
    if value.is_finite() && value > 0.0 {
        value
    } else {
        0.0
    }
}

/// Computes the usable content-area rectangle inside `area` after reserving non-client
/// window frame extents `(frame_width, frame_height)`.
#[must_use]
pub fn content_area_within(area: Rect, frame_width: f64, frame_height: f64) -> Rect {
    if !area.is_valid_area() {
        return area;
    }
    let fw = sanitize_frame_extent(frame_width);
    let fh = sanitize_frame_extent(frame_height);
    let min_width = 1.0_f64.min(area.width);
    let min_height = 1.0_f64.min(area.height);
    Rect::new(
        area.x,
        area.y,
        (area.width - fw).max(min_width),
        (area.height - fh).max(min_height),
    )
}

/// Expands a content-area rectangle by the window's non-client frame extents.
#[must_use]
pub fn outer_bounds_from_content(content: Rect, frame_width: f64, frame_height: f64) -> Rect {
    let fw = sanitize_frame_extent(frame_width);
    let fh = sanitize_frame_extent(frame_height);
    Rect::new(
        content.x,
        content.y,
        content.width + fw,
        content.height + fh,
    )
}

/// Restores saved content bounds so the full decorated outer footprint fits inside `available`.
#[must_use]
pub fn restore_framed_bounds(
    saved: Rect,
    available: &[Rect],
    frame_width: f64,
    frame_height: f64,
) -> Rect {
    let content_areas: Vec<Rect> = available
        .iter()
        .copied()
        .filter(|area| area.is_valid_area())
        .map(|area| content_area_within(area, frame_width, frame_height))
        .collect();
    restore_bounds(saved, &content_areas)
}

/// Computes scaled default content bounds so the full decorated outer footprint fits inside `available`.
#[must_use]
pub fn scaled_default_framed_bounds(
    available: &[Rect],
    scale_factor: f64,
    frame_width: f64,
    frame_height: f64,
) -> Rect {
    let content_areas: Vec<Rect> = available
        .iter()
        .copied()
        .filter(|area| area.is_valid_area())
        .map(|area| content_area_within(area, frame_width, frame_height))
        .collect();
    scaled_default_bounds(&content_areas, scale_factor)
}

/// Converts physical pixel coordinates to logical points under `scale_factor`.
///
/// Returns `None` when `scale_factor` is non-finite or non-positive, or when
/// dimensions are zero.
#[must_use]
pub fn rect_from_physical(
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    scale_factor: f64,
) -> Option<Rect> {
    if !scale_factor.is_finite() || scale_factor <= 0.0 || width == 0 || height == 0 {
        return None;
    }
    let rect = Rect::new(
        f64::from(x) / scale_factor,
        f64::from(y) / scale_factor,
        f64::from(width) / scale_factor,
        f64::from(height) / scale_factor,
    );
    rect.is_valid_area().then_some(rect)
}

/// Converts Win32 virtual-desktop physical pixel coordinates without per-monitor scaling
/// distortion so mixed-DPI monitors remain contiguous in one coordinate space.
#[must_use]
pub fn rect_from_virtual_desktop_physical(x: i32, y: i32, width: u32, height: u32) -> Option<Rect> {
    rect_from_physical(x, y, width, height, 1.0)
}

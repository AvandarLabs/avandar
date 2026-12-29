//! Window bounds validation, DPI conversion, and geometry-only persistence.

use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};

use atomic_write_file::AtomicWriteFile;
use serde::{Deserialize, Serialize};
use tauri::{LogicalPosition, LogicalSize, Position, Runtime, Size, WebviewWindow};

/// Bundle identifier under which desktop window geometry is persisted.
pub const APP_IDENTIFIER: &str = "com.avandarlabs.desktop";

/// Filename storing only the serialized logical window geometry.
pub const GEOMETRY_FILENAME: &str = "window-geometry.json";

/// Default logical window width in display-independent points.
pub const DEFAULT_WINDOW_WIDTH: f64 = 1280.0;

/// Default logical window height in display-independent points.
pub const DEFAULT_WINDOW_HEIGHT: f64 = 800.0;

/// Minimum logical window width enforced when restoring geometry.
pub const MIN_WINDOW_WIDTH: f64 = 320.0;

/// Minimum logical window height enforced when restoring geometry.
pub const MIN_WINDOW_HEIGHT: f64 = 240.0;

const MAX_GEOMETRY_FILE_BYTES: u64 = 4_096;

/// Logical window or monitor work-area rectangle.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rect {
    /// Horizontal origin in logical points.
    pub x: f64,
    /// Vertical origin in logical points.
    pub y: f64,
    /// Width in logical points.
    pub width: f64,
    /// Height in logical points.
    pub height: f64,
}

impl Rect {
    /// Constructs a logical rectangle from origin and dimensions.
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
        let mut best_area = primary;
        let mut best_overlap = 0.0_f64;
        for area in areas {
            let overlap = area.intersection_area(candidate);
            if overlap > best_overlap {
                best_overlap = overlap;
                best_area = area;
            }
        }
        best_area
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

/// Builds the geometry file path scoped under `identifier`.
#[must_use]
pub fn geometry_file_path(base_config_dir: &Path, identifier: &str) -> PathBuf {
    base_config_dir.join(identifier).join(GEOMETRY_FILENAME)
}

/// Loads saved logical window geometry if present and strictly valid.
#[must_use]
pub fn load_saved_geometry(path: &Path) -> Option<Rect> {
    let file = fs::File::open(path).ok()?;
    let mut raw = String::new();
    let mut limited = file.take(MAX_GEOMETRY_FILE_BYTES.saturating_add(1));
    limited.read_to_string(&mut raw).ok()?;
    if u64::try_from(raw.len()).is_ok_and(|len| len > MAX_GEOMETRY_FILE_BYTES) {
        return None;
    }
    let rect: Rect = serde_json::from_str(&raw).ok()?;
    rect.is_valid_area().then_some(rect)
}

/// Atomically persists only logical window geometry to `path`.
///
/// # Errors
///
/// Returns [`io::ErrorKind::InvalidInput`] if `rect` has non-finite or non-positive values,
/// or an I/O error if directory creation or atomic file commit fails.
pub fn save_geometry(path: &Path, rect: Rect) -> io::Result<()> {
    if !rect.is_valid_area() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "window geometry must be finite with positive dimensions",
        ));
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let mut file = AtomicWriteFile::options().open(path)?;
    serde_json::to_writer(&mut file, &rect).map_err(io::Error::other)?;
    file.commit()
}

/// Collects connected monitor work areas in logical points with the primary monitor first.
#[must_use]
pub fn collect_available_work_areas<R: Runtime>(window: &WebviewWindow<R>) -> Vec<Rect> {
    let primary_rect = window.primary_monitor().ok().flatten().and_then(|monitor| {
        let area = monitor.work_area();
        rect_from_physical(
            area.position.x,
            area.position.y,
            area.size.width,
            area.size.height,
            monitor.scale_factor(),
        )
    });

    let mut areas = Vec::new();
    if let Some(primary) = primary_rect {
        areas.push(primary);
    }

    if let Ok(monitors) = window.available_monitors() {
        for monitor in monitors {
            let area = monitor.work_area();
            if let Some(rect) = rect_from_physical(
                area.position.x,
                area.position.y,
                area.size.width,
                area.size.height,
                monitor.scale_factor(),
            ) && !areas.contains(&rect)
            {
                areas.push(rect);
            }
        }
    }
    areas
}

/// Restores saved geometry onto `window` (or centers default `1280x800`), clamped into view.
pub fn restore_window_geometry<R: Runtime>(window: &WebviewWindow<R>, path: Option<&Path>) {
    let available = collect_available_work_areas(window);
    let target = path.and_then(load_saved_geometry).map_or_else(
        || default_bounds(&available),
        |saved| restore_bounds(saved, &available),
    );
    let _ = window.set_size(Size::Logical(LogicalSize::new(target.width, target.height)));
    let _ = window.set_position(Position::Logical(LogicalPosition::new(target.x, target.y)));
}

/// Captures `window`'s current normal geometry under its active DPI scale and persists it.
pub fn persist_window_geometry<R: Runtime>(window: &WebviewWindow<R>, path: Option<&Path>) {
    let Some(geometry_path) = path else {
        return;
    };
    if window.is_minimized().unwrap_or(false) || window.is_fullscreen().unwrap_or(false) {
        return;
    }
    let Ok(position) = window.outer_position() else {
        return;
    };
    let Ok(size) = window.inner_size() else {
        return;
    };
    let Ok(scale_factor) = window.scale_factor() else {
        return;
    };
    if let Some(rect) = rect_from_physical(
        position.x,
        position.y,
        size.width,
        size.height,
        scale_factor,
    ) {
        let _ = save_geometry(geometry_path, rect);
    }
}

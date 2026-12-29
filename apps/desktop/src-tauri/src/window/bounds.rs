//! Window bounds validation, DPI conversion, and debounced geometry-only persistence.

use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use atomic_write_file::AtomicWriteFile;
use serde::{Deserialize, Serialize};
#[cfg(not(target_os = "windows"))]
use tauri::{LogicalPosition, LogicalSize};
#[cfg(target_os = "windows")]
use tauri::{PhysicalPosition, PhysicalSize};
use tauri::{Position, Runtime, Size, WebviewWindow};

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

const MAX_GEOMETRY_FILE_BYTES: u64 = 4_096;
const GEOMETRY_FLUSH_TIMEOUT: Duration = Duration::from_millis(500);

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

/// Builds the geometry file path scoped under `identifier`.
#[must_use]
pub fn geometry_file_path(base_config_dir: &Path, identifier: &str) -> PathBuf {
    base_config_dir.join(identifier).join(GEOMETRY_FILENAME)
}

/// Loads saved window geometry if present and strictly valid.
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

/// Atomically persists only window geometry to `path`.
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

#[derive(Debug, Default)]
struct GeometryWriteState {
    latest: Option<Rect>,
    last_written: Option<Rect>,
    deadline: Option<Instant>,
    generation: u64,
    written_generation: u64,
    flush_now: bool,
    stopped: bool,
}

/// Background coalescing writer that persists window geometry off the main UI thread.
pub struct DebouncedGeometryWriter {
    path: PathBuf,
    debounce: Duration,
    state: Arc<(Mutex<GeometryWriteState>, Condvar)>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl DebouncedGeometryWriter {
    /// Creates a debounced geometry writer targeting `path`.
    #[must_use]
    pub fn new(path: PathBuf, debounce: Duration) -> Self {
        Self {
            path,
            debounce,
            state: Arc::new((Mutex::new(GeometryWriteState::default()), Condvar::new())),
            worker: Mutex::new(None),
        }
    }

    /// Returns the configured target geometry file path.
    #[must_use]
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Captures `rect` in memory and schedules an off-main-thread coalesced disk write.
    pub fn record(&self, rect: Rect) {
        if !rect.is_valid_area() {
            return;
        }
        self.ensure_worker_started();
        let (lock, condvar) = &*self.state;
        if let Ok(mut guard) = lock.lock() {
            if guard.latest == Some(rect) && guard.written_generation == guard.generation {
                return;
            }
            guard.latest = Some(rect);
            guard.generation = guard.generation.saturating_add(1);
            guard.deadline = Some(Instant::now() + self.debounce);
            condvar.notify_all();
        }
    }

    /// Immediately flushes the latest captured geometry to disk, waiting up to a short bound.
    pub fn flush(&self) {
        let target_generation = {
            let (lock, condvar) = &*self.state;
            let Ok(mut guard) = lock.lock() else {
                return;
            };
            if guard.latest.is_none() || guard.written_generation >= guard.generation {
                return;
            }
            guard.flush_now = true;
            let target = guard.generation;
            condvar.notify_all();
            target
        };

        let has_worker = self
            .worker
            .lock()
            .is_ok_and(|worker_guard| worker_guard.is_some());
        if !has_worker {
            self.write_latest_directly(target_generation);
            return;
        }

        let deadline = Instant::now() + GEOMETRY_FLUSH_TIMEOUT;
        let (lock, condvar) = &*self.state;
        if let Ok(mut guard) = lock.lock() {
            while guard.written_generation < target_generation && !guard.stopped {
                let remaining = deadline.saturating_duration_since(Instant::now());
                if remaining.is_zero() {
                    break;
                }
                let Ok((next_guard, timeout)) = condvar.wait_timeout(guard, remaining) else {
                    break;
                };
                guard = next_guard;
                if timeout.timed_out() {
                    break;
                }
            }
        }
    }

    fn write_latest_directly(&self, target_generation: u64) {
        let (lock, condvar) = &*self.state;
        let pending = lock.lock().ok().and_then(|guard| guard.latest);
        if let Some(rect) = pending {
            let _ = save_geometry(&self.path, rect);
            if let Ok(mut guard) = lock.lock() {
                guard.last_written = Some(rect);
                guard.written_generation = guard.written_generation.max(target_generation);
                guard.flush_now = false;
                guard.deadline = None;
                condvar.notify_all();
            }
        }
    }

    fn ensure_worker_started(&self) {
        let Ok(mut worker_guard) = self.worker.lock() else {
            return;
        };
        if worker_guard.is_some() {
            return;
        }
        let shared = Arc::clone(&self.state);
        let path = self.path.clone();
        if let Ok(handle) = thread::Builder::new()
            .name("avandar-geometry-writer".to_owned())
            .spawn(move || geometry_writer_loop(&shared, &path))
        {
            *worker_guard = Some(handle);
        }
    }
}

impl Drop for DebouncedGeometryWriter {
    fn drop(&mut self) {
        let (lock, condvar) = &*self.state;
        if let Ok(mut guard) = lock.lock() {
            guard.flush_now = true;
            guard.stopped = true;
            condvar.notify_all();
        }
        if let Some(handle) = self.worker.lock().ok().and_then(|mut guard| guard.take()) {
            let _ = handle.join();
        }
    }
}

fn geometry_writer_loop(shared: &(Mutex<GeometryWriteState>, Condvar), path: &Path) {
    let (lock, condvar) = shared;
    loop {
        let job = {
            let Ok(mut guard) = lock.lock() else {
                return;
            };
            loop {
                let has_pending =
                    guard.latest.is_some() && guard.written_generation < guard.generation;
                if has_pending {
                    let due = guard.flush_now
                        || guard.stopped
                        || guard
                            .deadline
                            .is_none_or(|deadline| Instant::now() >= deadline);
                    if due {
                        let rect = guard.latest;
                        let generation = guard.generation;
                        let skip_write = guard.last_written == rect;
                        guard.flush_now = false;
                        guard.deadline = None;
                        if skip_write {
                            guard.written_generation = generation;
                            condvar.notify_all();
                            if guard.stopped {
                                return;
                            }
                            continue;
                        }
                        break rect.map(|value| (generation, value));
                    }
                    if let Some(deadline) = guard.deadline {
                        let wait_for = deadline.saturating_duration_since(Instant::now());
                        let Ok((next_guard, _)) = condvar.wait_timeout(guard, wait_for) else {
                            return;
                        };
                        guard = next_guard;
                        continue;
                    }
                }
                if guard.stopped {
                    return;
                }
                let Ok(next_guard) = condvar.wait(guard) else {
                    return;
                };
                guard = next_guard;
            }
        };

        if let Some((generation, rect)) = job {
            let write_ok = save_geometry(path, rect).is_ok();
            if let Ok(mut guard) = lock.lock() {
                if write_ok {
                    guard.last_written = Some(rect);
                }
                guard.written_generation = guard.written_generation.max(generation);
                condvar.notify_all();
            }
        }
    }
}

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
        let target = saved.map_or_else(
            || {
                scaled_default_framed_bounds(
                    &available,
                    primary_scale,
                    f64::from(initial_frame.0),
                    f64::from(initial_frame.1),
                )
            },
            |rect| {
                restore_framed_bounds(
                    rect,
                    &available,
                    f64::from(initial_frame.0),
                    f64::from(initial_frame.1),
                )
            },
        );
        let _ = window.set_position(Position::Physical(PhysicalPosition::new(
            round_f64_to_i32(target.x),
            round_f64_to_i32(target.y),
        )));
        let _ = window.set_size(Size::Physical(PhysicalSize::new(
            round_f64_to_u32(target.width),
            round_f64_to_u32(target.height),
        )));

        let settled_frame = window_frame_extents(window);
        let outer_fits = match (window.outer_position(), window.outer_size()) {
            (Ok(position), Ok(size)) => {
                rect_from_virtual_desktop_physical(position.x, position.y, size.width, size.height)
                    .is_some_and(|outer| available.iter().any(|area| area.contains_rect(outer)))
            }
            _ => true,
        };
        if !available.is_empty() && (settled_frame != initial_frame || !outer_fits) {
            let adjusted = saved.map_or_else(
                || {
                    scaled_default_framed_bounds(
                        &available,
                        primary_scale,
                        f64::from(settled_frame.0),
                        f64::from(settled_frame.1),
                    )
                },
                |rect| {
                    restore_framed_bounds(
                        rect,
                        &available,
                        f64::from(settled_frame.0),
                        f64::from(settled_frame.1),
                    )
                },
            );
            let _ = window.set_position(Position::Physical(PhysicalPosition::new(
                round_f64_to_i32(adjusted.x),
                round_f64_to_i32(adjusted.y),
            )));
            let _ = window.set_size(Size::Physical(PhysicalSize::new(
                round_f64_to_u32(adjusted.width),
                round_f64_to_u32(adjusted.height),
            )));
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

/// Captures `window`'s current normal geometry and persists it directly to `path`.
pub fn persist_window_geometry<R: Runtime>(window: &WebviewWindow<R>, path: Option<&Path>) {
    let Some(geometry_path) = path else {
        return;
    };
    if let Some(rect) = capture_window_geometry(window) {
        let _ = save_geometry(geometry_path, rect);
    }
}

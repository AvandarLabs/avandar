//! Atomic disk persistence and off-main-thread coalesced geometry writer.

use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use atomic_write_file::AtomicWriteFile;

use super::geometry::Rect;

const MAX_GEOMETRY_FILE_BYTES: u64 = 4_096;
const GEOMETRY_FLUSH_TIMEOUT: Duration = Duration::from_millis(500);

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

fn wait_for_next_geometry_job(
    shared: &(Mutex<GeometryWriteState>, Condvar),
) -> Option<(u64, Rect)> {
    let (lock, condvar) = shared;
    let mut guard = lock.lock().ok()?;
    loop {
        let has_pending = guard.latest.is_some() && guard.written_generation < guard.generation;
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
                        return None;
                    }
                    continue;
                }
                return rect.map(|value| (generation, value));
            }
            if let Some(deadline) = guard.deadline {
                let wait_for = deadline.saturating_duration_since(Instant::now());
                guard = condvar.wait_timeout(guard, wait_for).ok()?.0;
                continue;
            }
        }
        if guard.stopped {
            return None;
        }
        guard = condvar.wait(guard).ok()?;
    }
}

fn geometry_writer_loop(shared: &(Mutex<GeometryWriteState>, Condvar), path: &Path) {
    let (lock, condvar) = shared;
    while let Some((generation, rect)) = wait_for_next_geometry_job(shared) {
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

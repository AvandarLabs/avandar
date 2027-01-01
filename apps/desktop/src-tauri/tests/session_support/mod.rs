//! What the tests of the session part share: the started app, waits, and a way to
//! stop one call in the middle.

use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

mod app;
mod gate;

pub use app::App;
pub use gate::{Gate, Paused, pass, pause};

/// Longest wait for something that must happen.
pub const PATIENCE: Duration = Duration::from_secs(5);

pub fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().expect("test state")
}

/// Waits for a condition that another thread brings about.
pub async fn until(what: &str, mut is_met: impl FnMut() -> bool) {
    let waiting = async {
        while !is_met() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    };
    tokio::time::timeout(PATIENCE, waiting)
        .await
        .unwrap_or_else(|_| panic!("never happened: {what}"));
}

//! A sign-in server on this computer, a credential store, and one app that can
//! quit and start again on the same computer.

use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use uuid::Uuid;

mod app;
mod computer;
mod gate;
mod server;
mod store;

pub use app::App;
pub use computer::{Computer, assert_restart_ends_signed_out};
pub use gate::Paused;
pub use server::{SignInServer, refused};
pub use store::FakeStore;

pub const PERSON: Uuid = Uuid::from_u128(7);
pub const PERSON_NAME: &str = "Zoë Marker Person";
pub const EMAIL: &str = "seed@example.test";
pub const PASSWORD: &str = "seed-password";
pub const CODE: &str = "one-time-code";
pub const VERIFIER: &str = "a-verifier-that-is-long-enough-for-the-pkce-rules";
const PATIENCE: Duration = Duration::from_secs(5);

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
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

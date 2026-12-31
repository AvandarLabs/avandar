//! A sign-in server and one computer, on which the app can quit and start again,
//! and whose clock the test sets.

use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use crossbeam_channel::{Receiver, Sender, unbounded};
use uuid::Uuid;

mod app;
mod computer;
mod server;

pub use app::{App, OpenedPage, link};
pub use computer::Computer;
pub use server::SignInServer;

const RETURN_ADDRESS: &str = "avandar-test://auth";
pub const CODE: &str = "MARKER-one-time-code";
/// The person who signs in through the browser.
pub const PERSON: Uuid = Uuid::from_u128(7);
/// The person who used this computer before.
pub const EARLIER_PERSON: Uuid = Uuid::from_u128(8);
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

/// Stops one call until the test lets it go on.
struct Gate {
    entered: Sender<()>,
    resumed: Receiver<()>,
}

/// The test's side of a [`Gate`]. Dropping it lets the call go on.
pub struct Paused {
    entered: Receiver<()>,
    _resume: Sender<()>,
}

impl Paused {
    pub async fn entered(&self) {
        until("the paused call", || self.entered.try_recv().is_ok()).await;
    }
}

fn pause(gate: &Mutex<Option<Gate>>) -> Paused {
    let (entered, was_entered) = unbounded();
    let (resume, resumed) = unbounded();
    *lock(gate) = Some(Gate { entered, resumed });
    Paused {
        entered: was_entered,
        _resume: resume,
    }
}

fn pass(gate: &Mutex<Option<Gate>>) {
    let gate = lock(gate).take();
    if let Some(gate) = gate {
        let _ = gate.entered.send(());
        let _ = gate.resumed.recv_timeout(PATIENCE);
    }
}

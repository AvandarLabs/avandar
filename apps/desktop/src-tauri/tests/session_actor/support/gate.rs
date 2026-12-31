//! Stops one call of the server or of the store in the middle.

use std::sync::Mutex;

use crossbeam_channel::{Receiver, Sender, unbounded};

use super::{PATIENCE, lock, until};

/// Stops one call in the middle until the test lets it go on.
pub(super) struct Gate {
    entered: Sender<()>,
    resume: Receiver<()>,
}

/// The test's side of a [`Gate`].
pub struct Paused {
    entered: Receiver<()>,
    resume: Sender<()>,
}

impl Paused {
    pub async fn entered(&self) {
        until("the paused call", || self.entered.try_recv().is_ok()).await;
    }

    pub fn resume(&self) {
        let _ = self.resume.send(());
    }
}

pub(super) fn gate() -> (Gate, Paused) {
    let (entered, was_entered) = unbounded();
    let (resume, resumed) = unbounded();
    (
        Gate {
            entered,
            resume: resumed,
        },
        Paused {
            entered: was_entered,
            resume,
        },
    )
}

pub(super) fn pass(gate: &Mutex<Option<Gate>>) {
    let gate = lock(gate).take();
    if let Some(gate) = gate {
        let _ = gate.entered.send(());
        let _ = gate.resume.recv_timeout(PATIENCE);
    }
}

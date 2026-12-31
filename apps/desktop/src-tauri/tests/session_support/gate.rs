//! Stops one call of the server or of the store in the middle.

use std::sync::Mutex;

use crossbeam_channel::{Receiver, Sender, unbounded};

use super::{PATIENCE, lock, until};

/// Stops one call in the middle until the test lets it go on.
pub struct Gate {
    entered: Sender<()>,
    resumed: Receiver<()>,
}

/// The test's side of a [`Gate`]. Dropping it lets the call go on too.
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

/// Lets `gate` stop the next call that passes it.
pub fn pause(gate: &Mutex<Option<Gate>>) -> Paused {
    let (entered, was_entered) = unbounded();
    let (resume, resumed) = unbounded();
    *lock(gate) = Some(Gate { entered, resumed });
    Paused {
        entered: was_entered,
        resume,
    }
}

pub fn pass(gate: &Mutex<Option<Gate>>) {
    let gate = lock(gate).take();
    if let Some(gate) = gate {
        let _ = gate.entered.send(());
        let _ = gate.resumed.recv_timeout(PATIENCE);
    }
}

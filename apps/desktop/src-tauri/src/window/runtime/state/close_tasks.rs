//! Native cleanup retained by the window and drained before resources close.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use crate::host::{CloseReason, ManagedHost};
use crate::window::shutdown::run_bounded_cleanup;

use super::ManagedWindowState;

pub(super) type CloseTask = Box<dyn FnOnce(Arc<AtomicBool>) -> bool + Send>;

impl ManagedWindowState {
    /// Registers bounded native cleanup work before its owning resources close.
    pub fn add_close_task(&self, task: impl FnOnce(Arc<AtomicBool>) -> bool + Send + 'static) {
        if let Ok(mut tasks) = self.close_tasks.lock() {
            tasks.push(Box::new(task));
        }
    }

    /// Finishes approved native work before releasing active part resources.
    ///
    /// Close tasks and guard releases share one deadline. A guard that is still
    /// being released when it passes is left to the exiting process, whose file
    /// locks the system frees.
    pub fn finish_native_close(
        &self,
        host: &ManagedHost,
        signals: &crate::signals::SignalBus,
        reason: CloseReason,
    ) {
        if self.cleanup_finished.swap(true, Ordering::AcqRel) {
            return;
        }
        let deadline = Instant::now() + self.cleanup_timeout;
        // Reject launches before subscribers can observe close. Release the
        // host lock before sending the signals and draining. The signals reach
        // every subscriber whose lease still exists, without checking that the
        // lease still owns its profile.
        let _ = host.with_state(|state| {
            state.stop_launches();
            Ok(())
        });
        signals.finish_close(reason == CloseReason::Update);
        let tasks = self
            .close_tasks
            .lock()
            .map(|mut tasks| std::mem::take(&mut *tasks))
            .unwrap_or_default();
        let remaining = deadline.saturating_duration_since(Instant::now());
        let _ = run_bounded_cleanup(remaining, move |cancelled| {
            let mut completed = true;
            for task in tasks {
                if cancelled.load(Ordering::Acquire) {
                    return false;
                }
                // Failure in one service must not skip the other services.
                completed &= task(Arc::clone(&cancelled));
            }
            completed
        });
        let _ = host.with_state(crate::host::HostState::close_parts);
        host.wait_for_guard_releases(deadline);
    }
}

//! Injected desktop subsystem startup boundary and single-instance focus helpers.

use std::sync::Arc;

use tauri::{AppHandle, Manager, Runtime};

use crate::host::{HostParts, HostState, MAIN_WINDOW_LABEL, Part, PartState, TrustedOriginPolicy};

/// Result of launching or retrying one native desktop subsystem.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PartLaunchOutcome {
    /// Subsystem started cleanly.
    Ready,
    /// Subsystem is intentionally inactive in this build.
    Inactive,
    /// Temporary launch failure that may succeed on retry.
    RetryableFailure,
    /// Launch failure requiring user intervention before retry succeeds.
    ActionRequiredFailure,
}

/// Injected subsystem launcher boundary for production startup and test doubles.
///
/// Tests inject deterministic doubles through this trait without introducing
/// environment-variable or release-build backdoors.
pub trait PartLauncher: Send + Sync + 'static {
    /// Launches `part` during desktop host startup.
    fn launch(&self, part: Part) -> PartLaunchOutcome;

    /// Retries `part` after a failed launch.
    fn retry(&self, part: Part) -> PartLaunchOutcome {
        self.launch(part)
    }
}

/// Default production subsystem launcher before native services are attached.
#[derive(Clone, Copy, Debug, Default)]
pub struct DefaultPartLauncher;

impl PartLauncher for DefaultPartLauncher {
    fn launch(&self, _part: Part) -> PartLaunchOutcome {
        PartLaunchOutcome::Inactive
    }
}

/// Maps a [`PartLaunchOutcome`] to its wire [`PartState`].
#[must_use]
pub const fn part_state_from_outcome(outcome: PartLaunchOutcome) -> PartState {
    match outcome {
        PartLaunchOutcome::Ready => PartState::Ready,
        PartLaunchOutcome::Inactive => PartState::Inactive,
        PartLaunchOutcome::RetryableFailure | PartLaunchOutcome::ActionRequiredFailure => {
            PartState::Failed
        }
    }
}

/// Launches every native desktop subsystem independently via `launcher`.
#[must_use]
pub fn bootstrap_host_parts<L: PartLauncher>(launcher: &L) -> HostParts {
    HostParts {
        session: part_state_from_outcome(launcher.launch(Part::Session)),
        database: part_state_from_outcome(launcher.launch(Part::Database)),
        query: part_state_from_outcome(launcher.launch(Part::Query)),
    }
}

/// Builds a [`HostState`] initialized from `launcher` with retry wired to `launcher`.
#[must_use]
pub fn build_host_state<L: PartLauncher>(
    launcher: Arc<L>,
    policy: TrustedOriginPolicy,
) -> HostState {
    let parts = bootstrap_host_parts(launcher.as_ref());
    let mut state = HostState::new(parts, policy);
    state.set_retry_handler(move |part| part_state_from_outcome(launcher.retry(part)));
    state
}

/// Minimal window focus surface abstracted for deterministic single-instance testing.
pub trait FocusableWindow {
    /// Returns `true` when the window is currently minimized.
    fn is_minimized(&self) -> bool;
    /// Restores a minimized window.
    fn unminimize(&mut self);
    /// Ensures the window is visible.
    fn show(&mut self);
    /// Brings the window forward with keyboard focus.
    fn set_focus(&mut self);
}

/// Unminimizes, shows, and focuses the primary window on a second launch.
pub fn restore_and_focus_window<W: FocusableWindow>(window: &mut W) {
    if window.is_minimized() {
        window.unminimize();
    }
    window.show();
    window.set_focus();
}

/// Unminimizes, shows, and focuses the `main` Tauri window on a second instance launch.
///
/// Deliberately accepts no command-line arguments so second-launch arguments are never parsed.
pub fn focus_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        if window.is_minimized().unwrap_or(false) {
            let _ = window.unminimize();
        }
        let _ = window.show();
        let _ = window.set_focus();
    }
}

//! Injected desktop subsystem startup boundary and single-instance focus helpers.

use std::collections::BTreeMap;
use std::sync::Arc;

use tauri::{AppHandle, Manager, Runtime};

use crate::host::{
    HostError, HostErrorCode, HostParts, HostState, MAIN_WINDOW_LABEL, Part, PartState,
    PartTransition, TrustedOriginPolicy,
};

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

/// Maps a [`PartLaunchOutcome`] to its optional typed wire [`HostError`].
///
/// Only failed outcomes carry a [`HostError`]: temporary failures emit `retryable: true`,
/// whereas action-required failures emit `retryable: false`.
#[must_use]
pub const fn part_error_from_outcome(outcome: PartLaunchOutcome) -> Option<HostError> {
    match outcome {
        PartLaunchOutcome::Ready | PartLaunchOutcome::Inactive => None,
        PartLaunchOutcome::RetryableFailure => {
            Some(HostError::simple(HostErrorCode::InternalError, true))
        }
        PartLaunchOutcome::ActionRequiredFailure => {
            Some(HostError::simple(HostErrorCode::InternalError, false))
        }
    }
}

/// Maps a [`PartLaunchOutcome`] to a [`PartTransition`] preserving typed errors.
#[must_use]
pub const fn part_transition_from_outcome(outcome: PartLaunchOutcome) -> PartTransition {
    PartTransition {
        state: part_state_from_outcome(outcome),
        error: part_error_from_outcome(outcome),
    }
}

/// Launches every native desktop subsystem independently via `launcher`, preserving both
/// part states and typed [`HostError`] values for any failed part.
#[must_use]
pub fn bootstrap_host_parts_with_errors<L: PartLauncher>(
    launcher: &L,
) -> (HostParts, BTreeMap<Part, HostError>) {
    let mut part_errors = BTreeMap::new();
    let session_outcome = launcher.launch(Part::Session);
    if let Some(error) = part_error_from_outcome(session_outcome) {
        part_errors.insert(Part::Session, error);
    }
    let database_outcome = launcher.launch(Part::Database);
    if let Some(error) = part_error_from_outcome(database_outcome) {
        part_errors.insert(Part::Database, error);
    }
    let query_outcome = launcher.launch(Part::Query);
    if let Some(error) = part_error_from_outcome(query_outcome) {
        part_errors.insert(Part::Query, error);
    }
    let parts = HostParts {
        session: part_state_from_outcome(session_outcome),
        database: part_state_from_outcome(database_outcome),
        query: part_state_from_outcome(query_outcome),
    };
    (parts, part_errors)
}

/// Launches every native desktop subsystem independently via `launcher`.
#[must_use]
pub fn bootstrap_host_parts<L: PartLauncher>(launcher: &L) -> HostParts {
    bootstrap_host_parts_with_errors(launcher).0
}

/// Builds a [`HostState`] initialized from `launcher` with typed errors and retry wired.
#[must_use]
pub fn build_host_state<L: PartLauncher>(
    launcher: Arc<L>,
    policy: TrustedOriginPolicy,
) -> HostState {
    let (parts, part_errors) = bootstrap_host_parts_with_errors(launcher.as_ref());
    let mut state = HostState::with_part_errors(parts, part_errors, policy);
    state.set_retry_handler(move |part| part_transition_from_outcome(launcher.retry(part)));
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

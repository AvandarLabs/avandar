//! Injected desktop subsystem startup boundary and single-instance focus helpers.

use std::collections::BTreeMap;
use std::sync::Arc;

use tauri::{AppHandle, Manager, Runtime};

use crate::host::{
    HostError, HostParts, HostState, MAIN_WINDOW_LABEL, Part, PartState, PartTransition,
    TrustedOriginPolicy,
};

/// Injected subsystem launcher boundary for production startup and test doubles.
///
/// Tests inject deterministic doubles through this trait without introducing
/// environment-variable or release-build backdoors.
pub trait PartLauncher: Send + Sync + 'static {
    /// Launches `part` during desktop host startup.
    fn launch(&self, part: Part) -> PartTransition;

    /// Retries `part` after a failed launch.
    fn retry(&self, part: Part) -> PartTransition {
        self.launch(part)
    }
}

/// Default production subsystem launcher before native services are attached.
#[derive(Clone, Copy, Debug, Default)]
pub struct DefaultPartLauncher;

impl PartLauncher for DefaultPartLauncher {
    fn launch(&self, _part: Part) -> PartTransition {
        PartTransition::from_state(PartState::Inactive)
    }
}

fn record_transition_error(
    part_errors: &mut BTreeMap<Part, HostError>,
    part: Part,
    transition: PartTransition,
) -> PartState {
    if transition.state == PartState::Failed {
        if let Some(error) = transition.error {
            part_errors.insert(part, error);
        }
    }
    transition.state
}

/// Launches every native desktop subsystem independently via `launcher`, preserving both
/// part states and typed [`HostError`] values for any failed part.
#[must_use]
pub fn bootstrap_host_parts_with_errors<L: PartLauncher>(
    launcher: &L,
) -> (HostParts, BTreeMap<Part, HostError>) {
    let mut part_errors = BTreeMap::new();
    let session = record_transition_error(
        &mut part_errors,
        Part::Session,
        launcher.launch(Part::Session),
    );
    let database = record_transition_error(
        &mut part_errors,
        Part::Database,
        launcher.launch(Part::Database),
    );
    let query =
        record_transition_error(&mut part_errors, Part::Query, launcher.launch(Part::Query));
    let parts = HostParts {
        session,
        database,
        query,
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
    state.set_retry_handler(move |part| launcher.retry(part));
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

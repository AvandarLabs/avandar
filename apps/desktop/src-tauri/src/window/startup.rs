//! Injected desktop subsystem startup boundary and single-instance focus helpers.

use std::collections::BTreeMap;
use std::sync::Arc;

use tauri::{AppHandle, Manager, Runtime};

use crate::host::{
    HostError, HostParts, HostState, MAIN_WINDOW_LABEL, Part, PartReporter, PartState,
    PartTransition, TrustedOriginPolicy,
};

type AcceptedHandler = Box<dyn FnOnce(PartReporter) + Send>;

/// Injected subsystem launcher boundary for production startup and test doubles.
///
/// Tests inject deterministic doubles through this trait without introducing
/// environment-variable or release-build backdoors.
pub trait PartLauncher: Send + Sync + 'static {
    /// Launches `part` during desktop host startup.
    fn launch(&self, part: Part) -> PartTransition;

    /// Starts one attempt whose native resource is retained only while current.
    fn launch_owned(&self, part: Part) -> LaunchedPart {
        LaunchedPart::new(self.launch(part))
    }

    /// Retries one attempt with ownership separate from any earlier attempt.
    fn retry_owned(&self, part: Part) -> LaunchedPart {
        LaunchedPart::new(self.retry(part))
    }

    /// Retries `part` after a failed launch.
    fn retry(&self, part: Part) -> PartTransition {
        self.launch(part)
    }
}

/// Completed native launch with an optional resource guard, such as a profile
/// lease.
/// Stale outcomes drop only their own guard. Current guards live until close or
/// replacement.
pub struct LaunchedPart {
    /// Readiness or failure reported when the attempt finishes.
    pub transition: PartTransition,
    pub(crate) resource: Option<Box<dyn Send>>,
    pub(crate) on_accepted: Option<AcceptedHandler>,
}

impl LaunchedPart {
    /// Reports a part with no retained native resource.
    #[must_use]
    pub fn new(transition: PartTransition) -> Self {
        Self {
            transition,
            resource: None,
            on_accepted: None,
        }
    }

    /// Transfers a resource guard to the host for this attempt's lifetime.
    pub fn with_resource<T: Send + 'static>(transition: PartTransition, resource: T) -> Self {
        Self {
            transition,
            resource: Some(Box::new(resource)),
            on_accepted: None,
        }
    }

    /// Gives `handler` the means to report a later failure, once the host has
    /// accepted this attempt. An attempt that the host refuses drops the
    /// handler without a call. The handler must not block.
    #[must_use]
    pub fn on_accepted(mut self, handler: impl FnOnce(PartReporter) + Send + 'static) -> Self {
        self.on_accepted = Some(Box::new(handler));
        self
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
    if transition.state == PartState::Failed
        && let Some(error) = transition.error
    {
        part_errors.insert(part, error);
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

/// Builds starting states and deferred native work with typed retry outcomes.
/// Work begins when `ManagedHost` takes ownership of the returned state.
#[must_use]
pub fn build_host_state<L: PartLauncher>(
    launcher: Arc<L>,
    policy: TrustedOriginPolicy,
) -> HostState {
    let mut state = HostState::new(HostParts::default(), policy);
    state.set_background_launcher(move |part, retry| {
        if retry {
            launcher.retry_owned(part)
        } else {
            launcher.launch_owned(part)
        }
    });
    state.start_parts();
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

struct MainWebviewWindow<'a, R: Runtime>(&'a tauri::WebviewWindow<R>);

impl<R: Runtime> FocusableWindow for MainWebviewWindow<'_, R> {
    fn is_minimized(&self) -> bool {
        self.0.is_minimized().unwrap_or(false)
    }

    fn unminimize(&mut self) {
        let _ = self.0.unminimize();
    }

    fn show(&mut self) {
        let _ = self.0.show();
    }

    fn set_focus(&mut self) {
        let _ = self.0.set_focus();
    }
}

/// Unminimizes, shows, and focuses the `main` Tauri window on a second instance launch.
///
/// Deliberately accepts no command-line arguments so second-launch arguments are never parsed.
pub fn focus_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let mut target = MainWebviewWindow(&window);
        restore_and_focus_window(&mut target);
    }
}

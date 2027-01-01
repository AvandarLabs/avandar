//! Starts the session part.

use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use tauri::{AppHandle, Manager, Runtime};

use super::browser::system_browser;
use super::lifecycle;
use super::person::People;
use super::record::Records;
use super::service::Service;
use super::vault::Vault;
use super::{
    AuthServer, NativeSettings, OpenBrowser, ReturnLinks, Session, SessionError, SessionState,
    SessionStore, return_address,
};
use crate::backoff::Backoff;
use crate::host::{HostError, Part, PartState, PartTransition};
use crate::profile::ProfileRoot;
use crate::signals::{SignalBus, app_signals};
use crate::window::startup::LaunchedPart;
use crate::window::{DefaultPartLauncher, PartLauncher};

const LONGEST_RETRY_PAUSE: Duration = Duration::from_secs(5 * 60);

/// Tells the time of the computer's clock.
pub type Clock = Arc<dyn Fn() -> SystemTime + Send + Sync>;

/// How long the session waits for others.
#[derive(Clone, Copy, Debug)]
pub struct SessionLimits {
    /// For one call to the credential store, in which the system may ask the
    /// person for a password.
    pub store_wait: Duration,
    /// Before the first repeat of a renewal, of a save, or of a request to end a
    /// session on the server. Each further pause doubles.
    pub first_retry: Duration,
    /// At most, between two requests to end one session on the server. Shorter
    /// than for a renewal, so that the server hears of a sign-out soon after the
    /// person has a connection again.
    pub longest_sign_out_pause: Duration,
}

impl Default for SessionLimits {
    fn default() -> Self {
        Self {
            store_wait: Duration::from_secs(30),
            first_retry: Duration::from_secs(2),
            longest_sign_out_pause: Duration::from_secs(30),
        }
    }
}

/// What the session needs from the rest of the app.
pub struct SessionResources {
    /// The project's sign-in server.
    pub server: AuthServer,
    /// Where the session survives a restart.
    pub store: Arc<dyn SessionStore>,
    /// Parent of every person's local storage. It also keeps the record of an
    /// unfinished sign-out.
    pub profiles: Result<PathBuf, HostError>,
    /// Reports wake and network changes.
    pub signals: Arc<SignalBus>,
    /// Brings the links with which the browser returns to the app.
    pub links: ReturnLinks,
    /// Opens the sign-in page.
    pub open_browser: OpenBrowser,
    /// Decides when a browser sign-in is over. A timer alone cannot, because it
    /// stands still while the computer sleeps.
    pub clock: Clock,
    /// How long the session waits for others.
    pub limits: SessionLimits,
}

/// Runs the session part and leaves the other parts to
/// [`DefaultPartLauncher`].
pub struct SessionPartLauncher {
    session: Session,
    service: Result<Arc<Service>, SessionError>,
}

impl SessionPartLauncher {
    /// Prepares the session of this build. Nothing starts yet. An error makes
    /// every start of the session part fail for that reason.
    #[must_use]
    pub fn new(resources: Result<SessionResources, SessionError>) -> Self {
        let service = resources.map(|resources| {
            let SessionResources {
                server,
                store,
                profiles,
                signals,
                links,
                open_browser,
                clock,
                limits,
            } = resources;
            Arc::new(Service {
                server,
                vault: Vault::new(store, Records::new(profiles.clone()), limits.store_wait),
                people: People::default(),
                profiles,
                signals,
                links,
                open_browser,
                clock,
                retry: Backoff::new(limits.first_retry, LONGEST_RETRY_PAUSE),
                sign_out_retry: Backoff::new(limits.first_retry, limits.longest_sign_out_pause),
                server_sign_outs: Mutex::default(),
                quit_delay: Mutex::default(),
                sign_in_watch: Mutex::default(),
                #[cfg(test)]
                profile_release: Mutex::default(),
                #[cfg(test)]
                profile_opening: Mutex::default(),
            })
        });
        let state = match &service {
            Err(error) if error.hides_the_person() => SessionState::StoreLocked,
            Ok(_) | Err(_) => SessionState::SignedOut,
        };
        Self {
            session: Session::new(service.clone(), state),
            service,
        }
    }

    /// The session that this launcher starts, now and after every retry.
    #[must_use]
    pub fn session(&self) -> Session {
        self.session.clone()
    }

    fn launch_session(&self) -> LaunchedPart {
        let started = self
            .service
            .as_ref()
            .map_err(|error| error.as_part_error())
            .and_then(|service| lifecycle::start(service, &self.session));
        match started {
            Ok((actor, reporter)) => {
                LaunchedPart::with_resource(PartTransition::from_state(PartState::Ready), actor)
                    .on_accepted(move |accepted| {
                        let _ = reporter.send(accepted);
                    })
            }
            Err(error) => LaunchedPart::new(PartTransition::failed(error)),
        }
    }
}

impl PartLauncher for SessionPartLauncher {
    /// Reports the state of parts that hold nothing. The session part always
    /// holds its actor, so it only starts through [`Self::launch_owned`].
    fn launch(&self, part: Part) -> PartTransition {
        DefaultPartLauncher.launch(part)
    }

    fn launch_owned(&self, part: Part) -> LaunchedPart {
        match part {
            Part::Session => self.launch_session(),
            Part::Database | Part::Query => DefaultPartLauncher.launch_owned(part),
        }
    }

    fn retry_owned(&self, part: Part) -> LaunchedPart {
        self.launch_owned(part)
    }
}

/// Prepares this build's session with the system's credential store and browser,
/// and lets the app's commands reach it as managed [`Session`] state. The app
/// already manages its [`ReturnLinks`].
pub fn launcher<R: Runtime>(app: &AppHandle<R>) -> SessionPartLauncher {
    prepare(
        app,
        system_store(&app.config().identifier),
        system_browser(),
    )
}

/// Like [`launcher`], with another credential store and another way to open the
/// sign-in page.
pub fn launcher_with_store<R: Runtime>(
    app: &AppHandle<R>,
    store: Arc<dyn SessionStore>,
    open_browser: OpenBrowser,
) -> SessionPartLauncher {
    prepare(app, Ok(store), open_browser)
}

fn prepare<R: Runtime>(
    app: &AppHandle<R>,
    store: Result<Arc<dyn SessionStore>, SessionError>,
    open_browser: OpenBrowser,
) -> SessionPartLauncher {
    let resources = store.and_then(|store| {
        let settings = NativeSettings::from_build()?;
        Ok(SessionResources {
            server: AuthServer::new(&settings, &return_address(app.config())?)?,
            store,
            profiles: app
                .state::<ProfileRoot>()
                .path()
                .map(std::path::Path::to_path_buf),
            signals: Arc::clone(app_signals()),
            links: app.state::<ReturnLinks>().inner().clone(),
            open_browser,
            clock: Arc::new(SystemTime::now),
            limits: SessionLimits::default(),
        })
    });
    let launcher = SessionPartLauncher::new(resources);
    app.manage(launcher.session());
    launcher
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn system_store(app_identifier: &str) -> Result<Arc<dyn SessionStore>, SessionError> {
    Ok(Arc::new(super::NativeSessionStore::new(app_identifier)?))
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn system_store(_app_identifier: &str) -> Result<Arc<dyn SessionStore>, SessionError> {
    Err(SessionError::StoreUnavailable)
}

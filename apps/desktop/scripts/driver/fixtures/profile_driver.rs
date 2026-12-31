// This module is embedded only in a staged WebDriver build.
mod profile_driver {
    use crate::file_session_store::FileSessionStore;
    use crate::files::{self, Digest, WorkspaceId};
    use crate::host::{
        CloseReason, HostError, HostErrorCode, ManagedHost, Part, PartState, PartTransition,
    };
    use crate::profile::{Lease, Profile, ProfileRoot};
    use crate::session::{self, NativeSettings, OpenBrowser, SessionPartLauncher};
    use crate::session_sign_in::{self, Credentials};
    use crate::signals::{self, Signal, SignalKind};
    use crate::window::{self, ManagedWindowState, PartLauncher, startup::LaunchedPart};
    use crossbeam_channel::Receiver;
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::sync::Arc;
    use std::thread;
    use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
    use tauri::{AppHandle, Manager};
    use uuid::Uuid;

    // The release guard refuses a binary that contains this text.
    const OBSERVATION: &str = "avandar-driver: isolated observation";

    // Observe actual visible frames from document creation. WebDriver may
    // connect after the initial handshake and miss an intervening alert.
    pub fn observer() -> tauri::plugin::TauriPlugin<tauri::Wry> {
        let started = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_millis();
        let script = r#"
        (() => {
          const frames = window.__desktopFrames = [];
          const observe = () => {
            const body = document.body;
            if (body && body.innerText.trim() && document.visibilityState === 'visible') {
              const action = body.querySelector('button[aria-expanded]');
              const failed = body.querySelector('[role="alert"]');
              const state = action?.innerText.trim() === 'Continue in your browser'
                ? (failed ? 'failedPart' : 'signedOut')
                : (failed ? 'handshakeRecovery' : 'starting');
              if (frames.at(-1)?.state !== state) {
                frames.push({state, elapsedMs: Date.now() - START_TIME});
              }
            }
            if (frames.length < 30 && Date.now() - START_TIME < 20000) {
              requestAnimationFrame(observe);
            }
          };
          requestAnimationFrame(observe);
        })();
        "#
        .replace("START_TIME", &started.to_string());
        tauri::plugin::Builder::new("desktop-observer")
            .js_init_script(script)
            .setup(|app, _| {
                app.manage(signals::subscribe_signals());
                Ok(())
            })
            .build()
    }

    fn wait_for(mut ready: impl FnMut() -> bool) -> bool {
        let start = Instant::now();
        while !ready() {
            if start.elapsed() > Duration::from_secs(60) {
                return false;
            }
            thread::sleep(Duration::from_millis(20));
        }
        true
    }

    fn save(home: &Path, name: &str, bytes: impl AsRef<[u8]>) {
        let pending = home.join(format!(".{name}.pending"));
        fs::write(&pending, bytes).expect(OBSERVATION);
        fs::rename(pending, home.join(name)).expect(OBSERVATION);
    }

    fn observe_focus(app: AppHandle, home: PathBuf) {
        let main = app.get_webview_window("main").expect("main window");
        if !wait_for(|| home.join("request-minimize").exists()) {
            return;
        }
        main.minimize().expect("minimize original");
        if wait_for(|| {
            matches!(main.is_minimized(), Ok(true)) && matches!(main.is_focused(), Ok(false))
        }) {
            save(&home, "minimized", []);
            if wait_for(|| {
                matches!(main.is_minimized(), Ok(false)) && matches!(main.is_focused(), Ok(true))
            }) {
                save(&home, "focused", []);
            }
        }
    }

    fn observe_signals(app: &AppHandle, home: &Path, active: &Receiver<Signal>) {
        if !wait_for(|| home.join("sample-signals").exists()) {
            return;
        }
        let source = app.state::<Receiver<Signal>>();
        let start = source
            .recv_timeout(Duration::from_secs(1))
            .expect("native startup");
        assert_eq!(start.kind, SignalKind::Start);

        // Launch focus varies with the active macOS application. Establish a
        // minimized baseline outside the coalescing interval, then trigger a
        // real focus change through the same restore path as a second launch.
        let main = app.get_webview_window("main").expect("main window");
        main.minimize().expect("minimize before focus");
        assert!(wait_for(
            || matches!(main.is_minimized(), Ok(true)) && matches!(main.is_focused(), Ok(false))
        ));
        thread::sleep(Duration::from_millis(300));
        assert!(
            source
                .try_iter()
                .all(|event| event.kind == SignalKind::Foreground)
        );
        window::focus_main_window(app);
        let foreground = source
            .recv_timeout(Duration::from_secs(3))
            .expect("native focus");
        assert_eq!(foreground.kind, SignalKind::Foreground);

        let bus = signals::app_signals();
        for kind in [SignalKind::Wake, SignalKind::Network] {
            bus.record_now(kind);
            bus.record_now(kind);
        }
        let window = app.state::<ManagedWindowState>();
        window.finish_native_close(&app.state::<ManagedHost>(), bus, CloseReason::Update);
        let delivered: Vec<_> = active.try_iter().map(|event| event.kind).collect();
        assert_eq!(
            delivered
                .iter()
                .filter(|&&kind| kind == SignalKind::Wake)
                .count(),
            1
        );
        assert!(delivered.ends_with(&[SignalKind::BeforeClose, SignalKind::BeforeUpdate]));
        let observed: Vec<_> = [start, foreground]
            .into_iter()
            .chain(source.try_iter())
            .collect();
        save(home, "signals.json", serde_json::to_vec(&observed).unwrap());
    }

    fn observe_profile(app: AppHandle, home: PathBuf, active: Receiver<Signal>, scenario: &str) {
        match scenario {
            "wake" => {
                // Physical sleep check. No synthetic event is injected here.
                while let Ok(event) = active.recv_timeout(Duration::from_secs(120)) {
                    if event.kind == SignalKind::Wake {
                        thread::sleep(Duration::from_secs(1));
                        let duplicates = active
                            .try_iter()
                            .filter(|s| s.kind == SignalKind::Wake)
                            .count();
                        save(&home, "system-wake", (1 + duplicates).to_string());
                        break;
                    }
                }
            }
            "slow-start" | "slow-retry" => {
                if wait_for(|| home.join("request-quit").exists()) {
                    app.state::<ManagedWindowState>().add_close_task(move |_| {
                        if active.try_iter().any(|s| s.kind == SignalKind::BeforeClose) {
                            save(&home, "quit-complete", "beforeClose");
                            return true;
                        }
                        false
                    });
                    window::handle_menu_event(&app, "menu.quit");
                }
            }
            _ => observe_signals(&app, &home, &active),
        }
    }

    /// Leaves the address of the sign-in page to the spec, and opens nothing.
    fn open_browser(home: PathBuf) -> OpenBrowser {
        Arc::new(move |address| {
            save(&home, "opened-address", address.as_str());
            Ok(())
        })
    }

    /// Signs the seed user in when the spec asks for it, if the run has its
    /// credentials. The spec reads the outcome from the run folder.
    fn sign_in_on_request(app: AppHandle, home: PathBuf, launcher: &SessionPartLauncher) {
        let (Ok(email), Ok(password)) = (
            std::env::var("AVANDAR_DRIVER_SEED_EMAIL"),
            std::env::var("AVANDAR_DRIVER_SEED_PASSWORD"),
        ) else {
            return;
        };
        let session = launcher.session();
        thread::spawn(move || {
            if !wait_for(|| home.join("request-sign-in").exists()) {
                return;
            }
            let settings = NativeSettings::from_build().expect("driver build settings");
            let address = session::return_address(app.config()).expect("driver link scheme");
            let outcome = tauri::async_runtime::block_on(session_sign_in::sign_in(
                &session,
                &settings,
                &address,
                &Credentials { email, password },
            ));
            save(
                &home,
                "signed-in",
                outcome.map_or_else(|error| error, |state| format!("{state:?}")),
            );
        });
    }

    /// Quits through the menu when the spec asks for it, so the app ends as it
    /// does for a person. The spec may ask at any time while the app runs.
    fn quit_on_request(app: &AppHandle, home: &Path) {
        while !home.join("request-quit").exists() {
            thread::sleep(Duration::from_millis(20));
        }
        window::handle_menu_event(app, "menu.quit");
    }

    pub struct Launcher {
        fixture: Option<(AppHandle, PathBuf, String)>,
        session: SessionPartLauncher,
    }

    pub fn launcher(app: &tauri::App) -> Launcher {
        let Some(user) = std::env::var_os("AVANDAR_DRIVER_USER_DIR") else {
            return Launcher {
                fixture: None,
                session: session::launcher(app.handle()),
            };
        };
        assert_eq!(app.config().identifier, "com.avandarlabs.desktop.test");
        let home = PathBuf::from(user);
        assert!(home.is_absolute() && home == PathBuf::from(std::env::var_os("HOME").unwrap()));
        // The app itself prints nothing at a normal start. With this line a
        // spec can tell that it reads the output of the app.
        eprintln!("{OBSERVATION}");
        let scenario = std::env::var("AVANDAR_DRIVER_SCENARIO").unwrap_or_default();
        let spec = PathBuf::from(std::env::var_os("AVANDAR_DRIVER_SPEC").unwrap());
        let handle = app.handle().clone();
        let session = session::launcher_with_store(
            &handle,
            Arc::new(FileSessionStore::in_run_folder(&home)),
            open_browser(home.clone()),
        );
        sign_in_on_request(handle.clone(), home.clone(), &session);
        if spec.ends_with("launch.spec.ts") {
            let folder = home.clone();
            let original = handle.clone();
            thread::spawn(move || observe_focus(original, folder));
        }
        if spec.ends_with("session.spec.ts") {
            let folder = home.clone();
            let original = handle.clone();
            thread::spawn(move || quit_on_request(&original, &folder));
        }
        let has_fixture = spec.ends_with("profile.spec.ts") || scenario == "failed";
        Launcher {
            fixture: has_fixture.then_some((handle, home, scenario)),
            session,
        }
    }

    fn open_profiles(app: &AppHandle, home: &Path) -> Result<Arc<Lease>, HostError> {
        let profile = app.state::<ProfileRoot>();
        let root = profile.path()?;
        assert!(
            root == home
                .join("Library/Application Support")
                .join(&app.config().identifier)
                .join("profiles.noindex"),
            "The native profile must use the provisioned driver home"
        );
        let project = Uuid::from_u128(1);
        let person = Uuid::from_u128(2);
        let lease = Arc::new(Profile::open(root, project, person)?);
        assert!(matches!(
            Profile::open(root, project, person),
            Err(HostError {
                code: HostErrorCode::ProfileInUse,
                ..
            })
        ));
        let other = Profile::open(root, project, Uuid::from_u128(3))?;
        assert!(lease.root() != other.root());
        other.close();
        let bytes = b"synthetic profile";
        let mut temp = files::stage(&lease, WorkspaceId::try_from(Uuid::from_u128(4))?)?;
        temp.write_bytes(bytes)?;
        files::publish(temp, bytes.len() as u64, Digest::of(bytes))?;
        Ok(lease)
    }

    fn delayed(home: &Path, scenario: &str) -> PartTransition {
        save(
            home,
            "delay-started",
            format!("{scenario} {}", std::process::id()),
        );
        thread::sleep(Duration::from_secs(10));
        save(home, "delay-complete", scenario);
        PartTransition::from_state(PartState::Ready)
    }

    impl PartLauncher for Launcher {
        fn launch(&self, part: Part) -> PartTransition {
            if let Some((_, home, scenario)) = &self.fixture {
                match (part, scenario.as_str()) {
                    (Part::Query, "slow-start") => return delayed(home, scenario),
                    (Part::Query, "slow-retry" | "failed") => {
                        return PartTransition::failed(HostError::simple(
                            HostErrorCode::InternalError,
                            true,
                        ));
                    }
                    _ => {}
                }
            }
            window::DefaultPartLauncher.launch(part)
        }

        fn launch_owned(&self, part: Part) -> LaunchedPart {
            if part == Part::Session {
                return self.session.launch_owned(part);
            }
            if let (Part::Database, Some((app, home, scenario))) = (part, &self.fixture) {
                if scenario != "failed" {
                    let lease = match open_profiles(app, home) {
                        Ok(lease) => lease,
                        Err(error) => return LaunchedPart::new(PartTransition::failed(error)),
                    };
                    let active = signals::app_signals().subscribe_for_lease(&lease);
                    let (app, home, scenario) = (app.clone(), home.clone(), scenario.clone());
                    save(&home, "profile-open", "exclusive");
                    thread::spawn(move || observe_profile(app, home, active, &scenario));
                    return LaunchedPart::with_resource(
                        PartTransition::from_state(PartState::Ready),
                        lease,
                    );
                }
            }
            LaunchedPart::new(self.launch(part))
        }

        fn retry_owned(&self, part: Part) -> LaunchedPart {
            if part == Part::Session {
                return self.session.retry_owned(part);
            }
            LaunchedPart::new(self.retry(part))
        }

        fn retry(&self, part: Part) -> PartTransition {
            if let Some((_, home, scenario)) = &self.fixture {
                if part == Part::Query && scenario == "slow-retry" {
                    return delayed(home, scenario);
                }
            }
            self.launch(part)
        }
    }
}

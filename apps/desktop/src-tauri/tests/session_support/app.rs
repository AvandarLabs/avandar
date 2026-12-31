//! One start of the app, as the window and the diagnostics see it.

use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use avandar_desktop::host::{
    CallerContext, CloseReason, HostEvent, HostEventPayload, HostSnapshot, ManagedHost, PartState,
    SessionSnapshot, TrustedOriginPolicy,
};
use avandar_desktop::session::{
    Session, SessionError, SessionPartLauncher, SessionResources, SessionState,
};
use avandar_desktop::signals::SignalBus;
use avandar_desktop::window::{ManagedWindowState, build_host_state};
use serde_json::json;

use super::{lock, until};

pub struct App {
    pub host: ManagedHost,
    pub session: Session,
    pub signals: Arc<SignalBus>,
    events: Arc<Mutex<Vec<HostEvent>>>,
}

fn caller() -> CallerContext {
    CallerContext {
        window_label: "main".into(),
        webview_label: "main".into(),
        origin_url: if cfg!(windows) {
            "https://tauri.localhost/"
        } else {
            "tauri://localhost/"
        }
        .into(),
        is_main_frame: true,
    }
}

impl App {
    pub fn start(
        resources: Result<SessionResources, SessionError>,
        signals: Arc<SignalBus>,
    ) -> Self {
        let launcher = Arc::new(SessionPartLauncher::new(resources));
        let session = launcher.session();
        let events = Arc::new(Mutex::new(Vec::new()));
        let recorded = Arc::clone(&events);
        let mut state = build_host_state(
            launcher,
            TrustedOriginPolicy::for_runtime(None, false, false),
        );
        let shown = session.clone();
        state.set_session_source(move || shown.state());
        let host = ManagedHost::with_event_sink(state, move |event| {
            lock(&recorded).push(event.clone());
            Ok(())
        });
        host.follow_session(&session);
        Self {
            host,
            session,
            signals,
            events,
        }
    }

    pub fn snapshot(&self) -> HostSnapshot {
        self.host
            .with_state(|state| Ok(state.snapshot()))
            .expect("snapshot")
    }

    /// The session as the window reads it.
    pub fn shown(&self) -> SessionSnapshot {
        self.host
            .with_state(|state| Ok(state.session_snapshot()))
            .expect("session snapshot")
    }

    /// Everything that the window was told, oldest first.
    pub fn events(&self) -> Vec<HostEvent> {
        lock(&self.events).clone()
    }

    /// The states of all session events, oldest first.
    pub fn shown_states(&self) -> Vec<SessionState> {
        self.events()
            .iter()
            .filter_map(|event| match &event.payload {
                HostEventPayload::Session(session) => Some(session.state),
                _ => None,
            })
            .collect()
    }

    pub fn part(&self) -> PartState {
        self.snapshot().parts.session
    }

    pub fn state(&self) -> SessionState {
        self.session.state().state
    }

    pub async fn wait_until_part_settled(&self) {
        until("the session part starts", || {
            self.part() != PartState::Starting
        })
        .await;
    }

    pub async fn wait_until_settled(&self) {
        self.wait_until_part_settled().await;
        until("the renewal ends", || {
            self.state() != SessionState::Refreshing
        })
        .await;
    }

    /// Asks for a retry as the window does, and waits for its outcome.
    pub async fn retry(&self) {
        self.host
            .retry(
                &caller(),
                &tauri::ipc::InvokeBody::Json(json!({ "part": "session" })),
            )
            .await
            .expect("accepted retry");
        assert_ne!(
            self.part(),
            PartState::Starting,
            "the retry was acknowledged before its outcome"
        );
        self.wait_until_settled().await;
    }

    pub fn quit(&self) {
        ManagedWindowState::new(None).finish_native_close(
            &self.host,
            &self.signals,
            CloseReason::Quit,
        );
    }

    /// Quits, and calls `resume` after `pause`. Returns whether quitting has
    /// waited until then, and how long it took.
    pub fn quit_during(&self, pause: Duration, resume: impl FnOnce()) -> (bool, Duration) {
        std::thread::scope(|scope| {
            let started = Instant::now();
            let quitting = scope.spawn(|| self.quit());
            std::thread::sleep(pause);
            let has_waited = !quitting.is_finished();
            resume();
            quitting.join().expect("quit");
            (has_waited, started.elapsed())
        })
    }

    /// Everything that the window and the diagnostics received.
    pub fn visible_text(&self) -> String {
        let events = serde_json::to_string(&self.events()).expect("events");
        let snapshot = serde_json::to_string(&self.snapshot()).expect("snapshot");
        let diagnostics = self
            .host
            .with_state(|state| Ok(format!("{:?}", state.diagnostics())))
            .expect("diagnostics");
        [events, snapshot, diagnostics].join("\n")
    }
}

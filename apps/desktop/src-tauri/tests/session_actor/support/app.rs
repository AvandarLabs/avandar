//! The started app as the window and the diagnostics see it.

use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use avandar_desktop::host::{
    CallerContext, CloseReason, HostError, HostEvent, HostEventPayload, HostPartsPayload,
    HostSnapshot, ManagedHost, Part, PartState, SessionSnapshot, TrustedOriginPolicy,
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

    /// The states of all session events, oldest first.
    pub fn shown_states(&self) -> Vec<SessionState> {
        lock(&self.events)
            .iter()
            .filter_map(|event| match &event.payload {
                HostEventPayload::Session(session) => Some(session.state),
                _ => None,
            })
            .collect()
    }

    /// The last failure of the session part directly follows its state.
    pub fn assert_failure_was_shown_with(&self, state: SessionState) {
        self.assert_session_part_change_was_shown_with(
            state,
            |before, after| {
                let error = after.part_errors.get(&Part::Session);
                error.is_some() && before.is_none_or(|b| b.part_errors.get(&Part::Session) != error)
            },
            "the failure came without its state",
        );
    }

    /// The last start of the session part directly follows the session's state,
    /// so the window never shows that state with an earlier failure.
    pub fn assert_start_was_shown_with(&self, state: SessionState) {
        self.assert_session_part_change_was_shown_with(
            state,
            |before, after| {
                after.parts().session == PartState::Starting
                    && before.is_none_or(|b| b.parts().session != PartState::Starting)
            },
            "the start came without its state",
        );
    }

    /// The event directly before the last change of the session part is its
    /// state. Every parts event repeats the session part, so only the event
    /// that first tells of the change counts.
    fn assert_session_part_change_was_shown_with(
        &self,
        state: SessionState,
        is_change: impl Fn(Option<&HostPartsPayload>, &HostPartsPayload) -> bool,
        failure: &str,
    ) {
        let events = lock(&self.events).clone();
        let mut previous = None;
        let mut changed = None;
        for (index, event) in events.iter().enumerate() {
            if let HostEventPayload::Parts(parts) = &event.payload {
                if is_change(previous, parts) {
                    changed = Some(index);
                }
                previous = Some(parts);
            }
        }
        let changed = changed.expect("a change of the session part");
        let before = changed.checked_sub(1).map(|index| &events[index]);
        assert!(
            before.is_some_and(|event| event.seq + 1 == events[changed].seq
                && matches!(&event.payload, HostEventPayload::Session(shown)
                    if shown.state == state)),
            "{failure}"
        );
    }

    pub fn part(&self) -> PartState {
        self.snapshot().parts.session
    }

    /// Why the session part failed.
    pub fn part_error(&self) -> HostError {
        let snapshot = self.snapshot();
        assert_eq!(snapshot.parts.session, PartState::Failed);
        snapshot.part_errors[&Part::Session].clone()
    }

    pub fn state(&self) -> SessionState {
        self.session.state().state
    }

    pub async fn part_settled(&self) {
        until("the session part starts", || {
            self.part() != PartState::Starting
        })
        .await;
    }

    pub async fn settled(&self) {
        self.part_settled().await;
        until("the renewal ends", || {
            self.state() != SessionState::Refreshing
        })
        .await;
    }

    pub async fn failed(&self) -> HostError {
        until("the session part fails", || {
            self.part() == PartState::Failed
        })
        .await;
        self.part_error()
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
        self.settled().await;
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
        let events = serde_json::to_string(&*lock(&self.events)).expect("events");
        let snapshot = serde_json::to_string(&self.snapshot()).expect("snapshot");
        let diagnostics = self
            .host
            .with_state(|state| Ok(format!("{:?}", state.diagnostics())))
            .expect("diagnostics");
        [events, snapshot, diagnostics].join("\n")
    }
}

//! Managed host state, native background launches, and guard releases.

use std::io;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::{Arc, Mutex, Weak};
use std::time::Instant;

use super::super::state::{GuardRelease, GuardReleases};
use super::super::{CallerContext, HostError, HostErrorCode, HostEvent, HostState, Part};
use crate::session::{Session, SessionChange};

mod part_reporter;
#[cfg(test)]
mod tests;

pub use part_reporter::PartReporter;

type EventSink = Arc<dyn Fn(&HostEvent) -> Result<(), HostError> + Send + Sync>;
type WorkerTask = Box<dyn FnOnce() + Send>;
type WorkerSpawner = fn(WorkerTask) -> io::Result<()>;

fn spawn_part_worker(task: WorkerTask) -> io::Result<()> {
    std::thread::Builder::new()
        .name("avandar-part-worker".into())
        .spawn(task)
        .map(|_| ())
}

/// Records a worker that could not start, without the system's own message.
fn record_spawn_failure(state: &mut HostState, event: &'static str, error: Option<&io::Error>) {
    state.record_diagnostic(
        event,
        Some(HostErrorCode::InternalError),
        None,
        error
            .and_then(io::Error::raw_os_error)
            .and_then(|code| u64::try_from(code).ok()),
    );
}

fn record_release_panic(state: &mut HostState) {
    state.record_diagnostic(
        "guard_release_panicked",
        Some(HostErrorCode::InternalError),
        None,
        None,
    );
}

/// Releases one guard and records its panic. Call it without the state lock.
fn release_guard(state: &Weak<Mutex<HostState>>, release: GuardRelease) {
    release.finish(|| {
        let Some(state) = state.upgrade() else {
            return;
        };
        if let Ok(mut state) = state.lock() {
            record_release_panic(&mut state);
        }
    });
}

/// Thread-safe host state that executes native launches and releases their
/// guards outside its state lock.
pub struct ManagedHost {
    state: Arc<Mutex<HostState>>,
    guard_releases: Arc<GuardReleases>,
    sink: Option<EventSink>,
    spawn: WorkerSpawner,
}

impl ManagedHost {
    /// Creates a managed host instance wrapping `state`.
    #[must_use]
    pub fn new(state: HostState) -> Self {
        Self::from_state(state, None)
    }

    /// Connects background completions to the ordered renderer event stream.
    pub fn with_event_sink<F>(state: HostState, sink: F) -> Self
    where
        F: Fn(&HostEvent) -> Result<(), HostError> + Send + Sync + 'static,
    {
        Self::from_state(state, Some(Arc::new(sink)))
    }

    fn from_state(state: HostState, sink: Option<EventSink>) -> Self {
        Self::from_state_with_spawner(state, sink, spawn_part_worker)
    }

    fn from_state_with_spawner(
        state: HostState,
        sink: Option<EventSink>,
        spawn: WorkerSpawner,
    ) -> Self {
        let host = Self {
            guard_releases: state.guard_releases(),
            state: Arc::new(Mutex::new(state)),
            sink,
            spawn,
        };
        let _ = host.with_state(|_| Ok(()));
        host
    }

    /// Releases each guard on its own worker, so that a slow one delays only
    /// the next launch of its own part.
    fn spawn_releases(&self, releases: Vec<GuardRelease>) {
        for release in releases {
            let state = Arc::downgrade(&self.state);
            // A task that gets no worker is dropped on this thread. Only then
            // can a slow guard hold up the caller, and a quit beyond its
            // deadline, and only then can a guard's panic arrive here.
            let spawned = catch_unwind(AssertUnwindSafe(|| {
                (self.spawn)(Box::new(move || release_guard(&state, release)))
            }));
            if matches!(spawned, Ok(Ok(()))) {
                continue;
            }
            let _ = self.with_state(|state| {
                if spawned.is_err() {
                    record_release_panic(state);
                }
                let error = spawned
                    .as_ref()
                    .ok()
                    .and_then(|result| result.as_ref().err());
                record_spawn_failure(state, "guard_release_spawn_failed", error);
                Ok(())
            });
        }
    }

    /// Waits until every retired guard is released and all urgent work has
    /// finished, or records that `deadline` passed first.
    pub(crate) fn wait_for_guard_releases(&self, deadline: Instant) {
        if self.guard_releases.wait_until(deadline) {
            return;
        }
        let _ = self.with_state(|state| {
            state.record_diagnostic(
                "guard_release_timed_out",
                Some(HostErrorCode::InternalError),
                None,
                None,
            );
            Ok(())
        });
    }

    fn spawn_launches(
        &self,
        launches: Vec<super::super::state::PartLaunchWork>,
    ) -> Vec<tokio::sync::oneshot::Receiver<()>> {
        let mut completions = Vec::with_capacity(launches.len());
        for work in launches {
            let (completed, completion) = tokio::sync::oneshot::channel();
            completions.push(completion);
            let state = Arc::downgrade(&self.state);
            let guard_releases = Arc::clone(&self.guard_releases);
            let sink = self.sink.clone();
            let spawn = self.spawn;
            let part = work.part;
            let generation = work.generation;
            let result = (self.spawn)(Box::new(move || {
                // The part's previous attempt or guard may still own what this
                // attempt opens, such as a profile lock.
                guard_releases.wait_for_part(part);
                // Dispatch releases the state lock before spawning. Close or
                // replacement may have won the race to start this attempt.
                let admitted = state.upgrade().and_then(|state| {
                    let state = state.lock().ok()?;
                    state.admit_launch(part, generation)
                });
                let Some(attempt) = admitted else {
                    return;
                };
                let mut outcome = catch_unwind(AssertUnwindSafe(work.run)).unwrap_or_else(|_| {
                    crate::window::startup::LaunchedPart::new(
                        super::super::state::PartTransition::failed(HostError::internal()),
                    )
                });
                let on_accepted = outcome.on_accepted.take();
                let (accepted, releases) = {
                    let Some(state) = state.upgrade() else {
                        return;
                    };
                    let Ok(mut state) = state.lock() else {
                        return;
                    };
                    let settled = state.finish_launch(part, generation, outcome);
                    if let Some(sink) = &sink {
                        Self::emit_queued(&mut state, |event| sink(event));
                    }
                    (settled.ok().flatten(), state.take_releases())
                };
                if let (Some(on_accepted), Some(generation)) = (on_accepted, accepted) {
                    on_accepted(PartReporter {
                        state: Weak::clone(&state),
                        guard_releases,
                        sink,
                        spawn,
                        part,
                        generation,
                    });
                }
                for release in releases {
                    release_guard(&state, release);
                }
                drop(attempt);
                let _ = completed.send(());
            }));
            if let Err(error) = result {
                let _ = self.with_state(|state| {
                    record_spawn_failure(state, "part_launch_spawn_failed", Some(&error));
                    state.finish_launch(
                        part,
                        generation,
                        crate::window::startup::LaunchedPart::new(
                            super::super::state::PartTransition::failed(HostError::internal()),
                        ),
                    )?;
                    if let Some(sink) = &self.sink {
                        Self::emit_queued(state, |event| sink(event));
                    }
                    Ok(())
                });
            }
        }
        completions
    }

    /// Retries one native part and acknowledges after its background attempt
    /// settles.
    /// The state mutex is released before waiting, so other IPC and close
    /// remain independent.
    ///
    /// # Errors
    /// Returns typed caller, payload, state, or internal failures.
    pub async fn retry(
        &self,
        caller: &CallerContext,
        body: &tauri::ipc::InvokeBody,
    ) -> Result<(), HostError> {
        let ((), completions) = self.with_state_and_completions(|state| {
            state.dispatch_invoke_body(caller, "host_retry", body)?;
            if let Some(sink) = &self.sink {
                Self::emit_queued(state, |event| sink(event));
            }
            Ok(())
        })?;
        for completion in completions {
            let _ = completion.await;
        }
        Ok(())
    }

    /// Sends every later change of `session` to the window, and the current
    /// status at once. The state must already read this session as its source.
    ///
    /// A sign-out beside a stopped session part also starts that part again. A
    /// quit waits until a sign-out is recorded, whatever state the part is in.
    pub fn follow_session(&self, session: &Session) {
        let state = Arc::downgrade(&self.state);
        let guard_releases = Arc::clone(&self.guard_releases);
        let sink = self.sink.clone();
        let spawn = self.spawn;
        let follow = move |change| {
            let Some(state) = state.upgrade() else {
                return;
            };
            let host = Self {
                state,
                guard_releases: Arc::clone(&guard_releases),
                sink: sink.clone(),
                spawn,
            };
            let _ = host.with_state(|state| {
                let followed = state.follow_session(change);
                if let Some(sink) = &host.sink {
                    Self::emit_queued(state, |event| sink(event));
                }
                followed
            });
        };
        let releases = Arc::clone(&self.guard_releases);
        session.set_quit_delay(move || Box::new(releases.begin_urgent_work(Part::Session)));
        // In the other order a change in between would be lost.
        session.set_change_handler(follow.clone());
        follow(SessionChange::Status);
    }

    /// Executes `operation` against the locked [`HostState`].
    ///
    /// Launches and guard releases that `operation` queues run on workers. They
    /// can still be in progress when this returns.
    ///
    /// # Errors
    ///
    /// Returns [`crate::host::HostErrorCode::InternalError`] if the mutex is poisoned.
    pub fn with_state<T, F>(&self, operation: F) -> Result<T, HostError>
    where
        F: FnOnce(&mut HostState) -> Result<T, HostError>,
    {
        self.with_state_and_completions(operation)
            .map(|(result, _)| result)
    }

    fn with_state_and_completions<T, F>(
        &self,
        operation: F,
    ) -> Result<(T, Vec<tokio::sync::oneshot::Receiver<()>>), HostError>
    where
        F: FnOnce(&mut HostState) -> Result<T, HostError>,
    {
        let mut guard = self.state.lock().map_err(|_| HostError::internal())?;
        let result = operation(&mut guard);
        let launches = guard.take_launches();
        let releases = guard.take_releases();
        drop(guard);
        self.spawn_releases(releases);
        let completions = self.spawn_launches(launches);
        result.map(|value| (value, completions))
    }

    /// Drains queued events and emits them synchronously in strict monotonic order while serialized.
    ///
    /// Records a redacted diagnostic entry on [`HostState`] for each emission error without
    /// releasing the lock across `.await` points.
    ///
    /// # Errors
    ///
    /// Returns [`crate::host::HostErrorCode::InternalError`] if the mutex is poisoned.
    pub fn flush_events_with<E, F>(&self, emit: F) -> Result<(), HostError>
    where
        F: FnMut(&HostEvent) -> Result<(), E>,
    {
        self.with_state(|state| {
            Self::emit_queued(state, emit);
            Ok(())
        })
    }

    fn emit_queued<E>(state: &mut HostState, mut emit: impl FnMut(&HostEvent) -> Result<(), E>) {
        for event in state.drain_events() {
            if emit(&event).is_err() {
                state.record_emit_failure(event.seq);
            }
        }
    }
}

//! Managed host state and native background launches.

use std::io;
use std::sync::{Arc, Mutex};

use super::super::{CallerContext, HostError, HostErrorCode, HostEvent, HostState};

#[cfg(test)]
mod tests;

type EventSink = Arc<dyn Fn(&HostEvent) -> Result<(), HostError> + Send + Sync>;
type LaunchTask = Box<dyn FnOnce() + Send>;
type LaunchSpawner = fn(LaunchTask) -> io::Result<()>;

fn spawn_part_launch(task: LaunchTask) -> io::Result<()> {
    std::thread::Builder::new()
        .name("avandar-part-launch".into())
        .spawn(task)
        .map(|_| ())
}

/// Thread-safe host state that executes native launches outside its state lock.
pub struct ManagedHost {
    state: Arc<Mutex<HostState>>,
    sink: Option<EventSink>,
    spawn: LaunchSpawner,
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
        Self::from_state_with_spawner(state, sink, spawn_part_launch)
    }

    fn from_state_with_spawner(
        state: HostState,
        sink: Option<EventSink>,
        spawn: LaunchSpawner,
    ) -> Self {
        let host = Self {
            state: Arc::new(Mutex::new(state)),
            sink,
            spawn,
        };
        let _ = host.with_state(|_| Ok(()));
        host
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
            let sink = self.sink.clone();
            let part = work.part;
            let generation = work.generation;
            let result = (self.spawn)(Box::new(move || {
                // Dispatch releases the state lock before spawning. Close or
                // replacement may have won the race to start this attempt.
                let admitted = state.upgrade().is_some_and(|state| {
                    state
                        .lock()
                        .is_ok_and(|guard| guard.accepts_launch(part, generation))
                });
                if !admitted {
                    return;
                }
                let outcome = std::panic::catch_unwind(std::panic::AssertUnwindSafe(work.run))
                    .unwrap_or_else(|_| {
                        crate::window::startup::LaunchedPart::new(
                            super::super::state::PartTransition::failed(HostError::internal()),
                        )
                    });
                let Some(state) = state.upgrade() else {
                    return;
                };
                let Ok(mut state) = state.lock() else {
                    return;
                };
                let _ = state.finish_launch(part, generation, outcome);
                if let Some(sink) = sink {
                    Self::emit_queued(&mut state, |event| sink(event));
                }
                let _ = completed.send(());
            }));
            if let Err(error) = result {
                let _ = self.with_state(|state| {
                    state.record_diagnostic(
                        "part_launch_spawn_failed",
                        Some(HostErrorCode::InternalError),
                        None,
                        error
                            .raw_os_error()
                            .and_then(|code| u64::try_from(code).ok()),
                    );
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

    /// Executes `operation` against the locked [`HostState`].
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
        drop(guard);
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

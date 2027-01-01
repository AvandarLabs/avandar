//! Runs one session's statements or its import in a process that can use only
//! what that session needs and read the operating system's own files.

mod engine;
mod reader;

use std::{
    io::{self, ErrorKind, Read, Write},
    process::{self, ExitCode},
    sync::{
        Arc, Condvar, Mutex, MutexGuard, PoisonError,
        mpsc::{self, Receiver, Sender},
    },
    thread,
    time::{Duration, Instant},
};

use avandar_query::{
    ImportError, QueryError, sandbox,
    wire::{ImportTask, Imported, Reply, Request, receive, send_reply},
};
use engine::Engine;

/// The broker ends a run that takes too long. A helper whose broker does not
/// do that ends itself this much later.
const OVERTIME: Duration = Duration::from_secs(5);

/// How often a cancelled run is interrupted. The engine forgets an interrupt
/// that arrives between two statements.
const INTERRUPT_INTERVAL: Duration = Duration::from_millis(5);

fn main() -> ExitCode {
    match serve() {
        Ok(()) => ExitCode::SUCCESS,
        Err(_) => ExitCode::FAILURE,
    }
}

fn serve() -> io::Result<()> {
    let (mut input, mut output) = sandbox::take_pipes()?;
    let engine = match open(receive(&mut input)?) {
        Ok(opened) => opened,
        Err(error) => {
            send_reply(&mut output, &Reply::Refused(error))?;
            return Err(io::Error::other(error));
        }
    };
    let watch = Arc::new(Watch::default());
    let (sender, requests) = mpsc::channel();
    let interrupt = engine.interrupter();
    thread::Builder::new().spawn({
        let watch = Arc::clone(&watch);
        move || watch.keep(interrupt)
    })?;
    thread::Builder::new().spawn({
        let watch = Arc::clone(&watch);
        move || read_requests(input, &watch, &sender)
    })?;
    send_reply(&mut output, &Reply::Ready)?;
    run_requests(&engine, &watch, &requests, &mut output)
}

/// What a run does.
enum Work {
    Query(String),
    Import(ImportTask),
}

/// Does one run after the other until the broker stops asking, or until the
/// session cannot go on.
fn run_requests(
    engine: &Engine,
    watch: &Watch,
    requests: &Receiver<Request>,
    output: &mut impl Write,
) -> io::Result<()> {
    while let Ok(request) = requests.recv() {
        let (run, work) = match request {
            Request::Start { run, sql } => (run, Work::Query(sql)),
            Request::Import { run, job } => (run, Work::Import(job)),
            // The run ended before this request arrived.
            Request::Cancel { .. } => continue,
            Request::Open { .. } | Request::Next { .. } => break,
        };
        watch.begin(run, Instant::now() + engine.limits().run_time + OVERTIME);
        let result = match work {
            Work::Query(sql) => engine.run(&sql, |page| deliver(run, page, requests, output)),
            Work::Import(task) => {
                let outcome = reader::import(engine, &task, &|| watch.is_cancelled(run));
                report(run, outcome, output)
            }
        };
        let result = if watch.stop_interrupts() {
            Err(QueryError::Cancelled)
        } else {
            result
        };
        let checked = engine.check_settings();
        watch.end();
        if let Err(error) = checked {
            // A run that failed keeps its own error.
            let error = result.err().unwrap_or(error);
            return send_reply(output, &Reply::Ended { run, error });
        }
        send_reply(output, &Reply::Done { run, result })?;
    }
    Ok(())
}

fn open(request: Request) -> Result<Engine, QueryError> {
    sandbox::confirm()?;
    let Request::Open {
        files,
        scratch,
        limits,
        time_zone,
    } = request
    else {
        return Err(QueryError::EngineUnavailable);
    };
    Engine::open(&files, &scratch, limits, time_zone.as_deref())
}

/// Sends what an import found. A file whose columns take more than one message
/// is not one that anybody can work with.
fn report(
    run: u64,
    outcome: Result<Imported, ImportError>,
    output: &mut impl Write,
) -> Result<(), QueryError> {
    let sent = match send_reply(output, &Reply::Imported { run, outcome }) {
        // Nothing of a message that is too long was written.
        Err(error) if error.kind() == ErrorKind::InvalidInput => {
            let outcome = Err(ImportError::BrokenFile);
            send_reply(output, &Reply::Imported { run, outcome })
        }
        sent => sent,
    };
    sent.map_err(|_| QueryError::HelperStopped)
}

/// Sends a page and waits until the broker asks for the next one.
fn deliver(
    run: u64,
    page: Vec<u8>,
    requests: &Receiver<Request>,
    output: &mut impl Write,
) -> Result<(), QueryError> {
    send_reply(output, &Reply::Page { run, page }).map_err(|_| QueryError::HelperStopped)?;
    match requests.recv() {
        Ok(Request::Next { run: requested_run }) if requested_run == run => Ok(()),
        Ok(
            Request::Open { .. }
            | Request::Start { .. }
            | Request::Import { .. }
            | Request::Next { .. }
            | Request::Cancel { .. },
        )
        | Err(_) => Err(QueryError::Cancelled),
    }
}

/// Passes requests on. Cancels take effect at once, even during a statement.
fn read_requests(mut input: impl Read, watch: &Watch, requests: &Sender<Request>) {
    while let Ok(request) = receive(&mut input) {
        if let Request::Cancel { run } = request {
            watch.cancel(run);
        }
        if requests.send(request).is_err() {
            return;
        }
    }
    // The broker is gone. Nobody needs the current run any more.
    process::exit(1);
}

/// Stops a run that is cancelled or takes too long.
#[derive(Default)]
struct Watch {
    state: Mutex<WatchState>,
    changed: Condvar,
}

#[derive(Default)]
struct WatchState {
    current: Option<CurrentRun>,
    /// The latest run that was cancelled. It may not have begun yet.
    cancelled: u64,
}

struct CurrentRun {
    number: u64,
    due: Instant,
    /// Ends before the settings are checked, which must not be interrupted.
    can_interrupt: bool,
}

impl Watch {
    fn state(&self) -> MutexGuard<'_, WatchState> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn begin(&self, number: u64, due: Instant) {
        self.state().current = Some(CurrentRun {
            number,
            due,
            can_interrupt: true,
        });
        self.changed.notify_all();
    }

    fn cancel(&self, run: u64) {
        self.state().cancelled = run;
        self.changed.notify_all();
    }

    fn is_cancelled(&self, run: u64) -> bool {
        self.state().cancelled == run
    }

    /// Returns whether the current run was cancelled.
    fn stop_interrupts(&self) -> bool {
        let mut state = self.state();
        let cancelled = state.cancelled;
        state.current.as_mut().is_some_and(|run| {
            run.can_interrupt = false;
            run.number == cancelled
        })
    }

    fn end(&self) {
        self.state().current = None;
    }

    /// Calls `interrupt` until a cancelled run stops, and ends this program
    /// when a run is overdue.
    fn keep(&self, interrupt: impl Fn()) {
        let mut state = self.state();
        loop {
            let now = Instant::now();
            let wait = state.current.as_ref().map(|run| {
                if run.due <= now {
                    process::exit(1);
                }
                let left = run.due - now;
                if run.can_interrupt && run.number == state.cancelled {
                    // Still locked, so it cannot reach the next statement.
                    interrupt();
                    left.min(INTERRUPT_INTERVAL)
                } else {
                    left
                }
            });
            state = match wait {
                None => self
                    .changed
                    .wait(state)
                    .unwrap_or_else(PoisonError::into_inner),
                Some(wait) => {
                    self.changed
                        .wait_timeout(state, wait)
                        .unwrap_or_else(PoisonError::into_inner)
                        .0
                }
            };
        }
    }
}

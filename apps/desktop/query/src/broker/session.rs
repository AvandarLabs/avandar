//! The way from a caller to a session's driver.

use std::{
    collections::{HashMap, VecDeque},
    fmt, io,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        mpsc::{self, Receiver, SyncSender},
    },
    thread::JoinHandle,
};

use uuid::Uuid;

use super::{
    active::Outcome,
    driver::Driver,
    helper::{Helper, Purpose, START_LIMIT, spawn, wait_until_ready},
    scratch::Scratch,
};
use crate::{
    ArrowPage, HelperProgram, Limits, QueryError, Scope, lock,
    wire::{ImportTask, Reply},
};

/// Where a session's driver sends the result of one call.
pub(super) type Answer<T> = SyncSender<Result<T, QueryError>>;

/// What a session's driver reacts to.
pub(super) enum Event {
    Scope(Answer<Scope>),
    Start {
        sql: String,
        answer: Answer<u64>,
    },
    /// Is answered when the import is over.
    Import {
        task: ImportTask,
        answer: Answer<Outcome>,
    },
    Next {
        run: u64,
        answer: Answer<Option<ArrowPage>>,
    },
    Cancel {
        run: u64,
        answer: Answer<()>,
    },
    Close,
    /// Ends the helper as `Close` does and answers with the scratch folder,
    /// which nothing changes any more.
    HandOver(Answer<Scratch>),
    /// Holds an error when the helper ended or broke the message format.
    Reply(io::Result<Reply>),
}

/// How runs ended that nobody was waiting for at that moment.
pub(super) type Unread = Arc<Mutex<HashMap<u64, Result<(), QueryError>>>>;

/// The way to a session's driver. The driver stops when the session's only
/// helper ends, and the session is closed from then on.
pub(super) struct Session {
    events: SyncSender<Event>,
    unread: Unread,
    /// Empty once someone waits for the driver's end.
    driver: Mutex<Option<JoinHandle<()>>>,
}

impl fmt::Debug for Session {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Session").finish_non_exhaustive()
    }
}

/// Closes a session from any thread, even while it opens.
pub struct Closer(SyncSender<Event>);

impl Closer {
    /// Returns once the session has taken notice or is already closed. Its
    /// helper ends and its scratch folder is deleted right after that.
    pub fn close(&self) {
        // Fails only when the session is already closed.
        let _ = self.0.send(Event::Close);
    }
}

/// A session whose helper has not started.
pub(super) struct Opening {
    sender: SyncSender<Event>,
    events: Receiver<Event>,
    pub(super) scratch: Scratch,
}

impl Opening {
    pub(super) fn new(scratch_root: &Path) -> Result<Self, QueryError> {
        // Without room for events, a helper cannot fill the broker's memory
        // with replies that nobody asked for.
        let (sender, events) = mpsc::sync_channel(0);
        let scratch = Scratch::create(scratch_root.join(Uuid::new_v4().to_string()))?;
        Ok(Self {
            sender,
            events,
            scratch,
        })
    }

    pub(super) fn closer(&self) -> Closer {
        Closer(self.sender.clone())
    }

    /// Returns once the engine is ready, could not start or was closed.
    pub(super) fn start(
        self,
        scope: Scope,
        program: &HelperProgram,
        files: Vec<PathBuf>,
        limits: Limits,
        purpose: Purpose,
    ) -> Result<Session, QueryError> {
        let Self {
            sender,
            events,
            scratch,
        } = self;
        let helper = Helper::launch(program, &scratch, files, limits, purpose, sender.clone())?;
        wait_until_ready(&events, START_LIMIT)?;
        let unread = Unread::default();
        let driver = Driver {
            scope,
            limits,
            events,
            helper: Some(helper),
            run_count: 0,
            waiting: VecDeque::new(),
            active: None,
            unread: Arc::clone(&unread),
            heir: None,
            scratch,
        };
        let driver = spawn(move || driver.drive())?;
        Ok(Session {
            events: sender,
            unread,
            driver: Mutex::new(Some(driver)),
        })
    }
}

impl Session {
    pub(super) fn ask<T>(&self, event: impl FnOnce(Answer<T>) -> Event) -> Result<T, QueryError> {
        let (answer, result) = mpsc::sync_channel(1);
        self.events
            .send(event(answer))
            .map_err(|_| QueryError::SessionClosed)?;
        // A driver that stops drops the questions it has not answered.
        result.recv().unwrap_or(Err(QueryError::SessionClosed))
    }

    pub(super) fn next(&self, run: u64) -> Result<Option<ArrowPage>, QueryError> {
        let result = self.ask(|answer| Event::Next { run, answer });
        // The run can have ended before its session did.
        if result == Err(QueryError::SessionClosed)
            && let Some(ended) = lock(&self.unread).remove(&run)
        {
            return ended.map(|()| None);
        }
        result
    }

    /// Returns once the scratch folder is deleted.
    pub(super) fn close(&self) {
        // Fails only when the session is already closed.
        let _ = self.events.send(Event::Close);
        let driver = lock(&self.driver).take();
        if let Some(driver) = driver {
            // Fails only when the driver panicked, which ended it too.
            let _ = driver.join();
        }
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        self.close();
    }
}

pub(super) fn reply<T>(answer: &Answer<T>, result: Result<T, QueryError>) {
    // There is room for the only answer, and the caller waits for it.
    let _ = answer.send(result);
}

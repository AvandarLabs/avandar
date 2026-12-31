//! Opens sessions and hands their results to callers one page at a time.
//!
//! A thread per session, its driver, owns the session's helper and is the only
//! one that decides anything about it. Callers and the helper's pipes send it
//! events, and it never waits for either, so it can always cancel a run or end
//! a helper that passes a limit.

use std::{
    collections::{HashMap, VecDeque},
    fmt,
    fs::{self, DirEntry, File, Metadata, ReadDir},
    io::{self, ErrorKind, Read},
    iter::Fuse,
    mem,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        mpsc::{self, Receiver, RecvTimeoutError, Sender, SyncSender},
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::{
    ApprovedFile, ArrowPage, HelperProgram, Limits, QueryError, QueryRequest, Scope, lock,
    sandbox::{self, Access, Confined, Pipes, Process},
    wire::{MAX_TEXT_BYTES, Reply, Request, receive_reply, send},
};

/// Queries of one session that can wait for their turn at once.
pub const MAX_WAITING: usize = 16;

/// How long a new helper may take to start its engine. The first start of a new
/// program is slow, because the system checks it.
const START_LIMIT: Duration = Duration::from_secs(60);

/// How long a helper may take to clean up a cancelled run.
const CANCEL_LIMIT: Duration = Duration::from_secs(5);

/// How often a session's helper and scratch folder are measured during a run.
const MEASURE_INTERVAL: Duration = Duration::from_millis(50);

/// How many entries of a scratch folder the driver counts in one turn at most.
const TURN_ENTRIES: usize = 500;

/// How long the driver counts in one turn at most.
const TURN_TIME: Duration = Duration::from_millis(10);

/// The engine writes every block larger than this to a file of its own.
const LARGEST_SHARED_BLOCK_BYTES: u64 = 256 * 1024;

const HASH_BUFFER_BYTES: usize = 64 * 1024;

/// Opaque name of one open session. It is random, so holding one session's ID
/// does not help to guess another.
#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)]
pub struct SessionId(Uuid);

/// Opaque name of one query in one session.
#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)]
pub struct QueryId {
    session: SessionId,
    run: u64,
}

/// Owns every open session and the helper behind it.
pub struct Broker {
    helper: HelperProgram,
    scratch_root: PathBuf,
    sessions: Mutex<HashMap<SessionId, Arc<Session>>>,
}

impl fmt::Debug for Broker {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Broker").finish_non_exhaustive()
    }
}

impl Broker {
    /// Prepares a broker that starts `helper` and keeps each session's scratch
    /// folder inside `scratch_root`.
    ///
    /// The broker owns `scratch_root`, so no other broker may use it at the
    /// same time. Scratch folders that are already there belong to sessions
    /// that were never closed, and are deleted. Anything else in it stays.
    ///
    /// # Errors
    ///
    /// Returns [`QueryError::ScratchUnavailable`] when `scratch_root` cannot be
    /// created, resolved or listed.
    pub fn new(helper: HelperProgram, scratch_root: &Path) -> Result<Self, QueryError> {
        let scratch_root = fs::create_dir_all(scratch_root)
            .and_then(|()| fs::canonicalize(scratch_root))
            .map_err(|_| QueryError::ScratchUnavailable)?;
        delete_leftovers(&scratch_root).map_err(|_| QueryError::ScratchUnavailable)?;
        Ok(Self {
            helper,
            scratch_root,
            sessions: Mutex::default(),
        })
    }

    /// Starts a confined helper with a fresh in-memory database that can read
    /// `files` and nothing else. Close every session with [`Broker::close`],
    /// also one that an error closed, because it still knows how its queries
    /// ended.
    ///
    /// # Errors
    ///
    /// Returns an error when the limits do not fit together, a file does not
    /// match its record, the helper is not fully confined, or the engine does
    /// not start.
    pub fn open(
        &self,
        scope: Scope,
        files: &[ApprovedFile],
        limits: Limits,
    ) -> Result<SessionId, QueryError> {
        if limits.helper_memory_bytes <= limits.memory_bytes
            || limits.scratch_entries < limits.scratch_bytes / LARGEST_SHARED_BLOCK_BYTES
        {
            return Err(QueryError::InvalidLimits);
        }
        let files = files
            .iter()
            .map(verified_path)
            .collect::<Result<Vec<_>, _>>()?;
        let id = SessionId(Uuid::new_v4());
        let session = Session::open(scope, &self.helper, &self.scratch_root, files, limits)?;
        lock(&self.sessions).insert(id, Arc::new(session));
        Ok(id)
    }

    /// Returns whose data an open session reads.
    ///
    /// # Errors
    ///
    /// Returns [`QueryError::SessionClosed`] when the session is not open.
    pub fn scope(&self, id: SessionId) -> Result<Scope, QueryError> {
        self.session(id)?.ask(Event::Scope)
    }

    /// Starts a query, or queues it behind the session's other queries. Read
    /// its result to the end with [`Broker::next`] or give it up with
    /// [`Broker::cancel`], because the queries behind it wait until then.
    ///
    /// [`Limits::run_time`] starts to count when the query's turn comes.
    ///
    /// # Errors
    ///
    /// Returns an error when the session is closed, the statement is too long
    /// or [`MAX_WAITING`] queries are already waiting.
    pub fn start(&self, id: SessionId, request: QueryRequest) -> Result<QueryId, QueryError> {
        let QueryRequest { sql } = request;
        let run = self
            .session(id)?
            .ask(|answer| Event::Start { sql, answer })?;
        Ok(QueryId { session: id, run })
    }

    /// Waits for the next page of a result and returns it, or `None` after the
    /// last one. With several statements, the result is the last one's.
    ///
    /// Every result has at least one page, which describes its columns even
    /// when it has no rows.
    ///
    /// # Errors
    ///
    /// Returns the error that ended the query, once. After that, and after the
    /// end of the result, it returns [`QueryError::QueryClosed`]. An error can
    /// follow pages that were already returned, so a result is complete only
    /// when this returns `None`.
    ///
    /// A session ends with its helper. The query that was running still returns
    /// its own error, or [`QueryError::Cancelled`]. A query that was waiting
    /// never started. It returns [`QueryError::SessionClosed`], as does every
    /// later call, and can run in a new session for the same files. A failed
    /// statement, an ordinary cancel and a limit that the engine reports itself
    /// normally keep the session and its tables. The next call returns
    /// [`QueryError::SessionClosed`] when the session has ended.
    pub fn next(&self, id: QueryId) -> Result<Option<ArrowPage>, QueryError> {
        self.session(id.session)?.next(id.run)
    }

    /// Cancels a query without waiting for its cleanup, which finishes before
    /// the session's next query starts. From now on the query returns only
    /// [`QueryError::Cancelled`]. A query that is already over is left as it
    /// is.
    ///
    /// # Errors
    ///
    /// Returns [`QueryError::SessionClosed`] when the session is not open.
    pub fn cancel(&self, id: QueryId) -> Result<(), QueryError> {
        let run = id.run;
        self.session(id.session)?
            .ask(|answer| Event::Cancel { run, answer })
    }

    /// Ends a session's helper, even during a run, and deletes its scratch
    /// folder. Closing a session that is not open does nothing.
    pub fn close(&self, id: SessionId) {
        let session = lock(&self.sessions).remove(&id);
        if let Some(session) = session {
            session.close();
        }
    }

    fn session(&self, id: SessionId) -> Result<Arc<Session>, QueryError> {
        lock(&self.sessions)
            .get(&id)
            .cloned()
            .ok_or(QueryError::SessionClosed)
    }
}

/// Where a session's driver sends the result of one call.
type Answer<T> = SyncSender<Result<T, QueryError>>;

/// What a session's driver reacts to.
enum Event {
    Scope(Answer<Scope>),
    Start {
        sql: String,
        answer: Answer<u64>,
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
    /// Holds an error when the helper ended or broke the message format.
    Reply(io::Result<Reply>),
}

/// How runs ended that nobody was waiting for at that moment.
type Unread = Arc<Mutex<HashMap<u64, Result<(), QueryError>>>>;

/// The way to a session's driver. The driver stops when the session's only
/// helper ends, and the session is closed from then on.
struct Session {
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

impl Session {
    /// Returns once the engine is ready or could not start.
    fn open(
        scope: Scope,
        program: &HelperProgram,
        scratch_root: &Path,
        files: Vec<PathBuf>,
        limits: Limits,
    ) -> Result<Self, QueryError> {
        // Without room for events, a helper cannot fill the broker's memory
        // with replies that nobody asked for.
        let (sender, events) = mpsc::sync_channel(0);
        let scratch = Scratch::create(scratch_root.join(Uuid::new_v4().to_string()))?;
        let helper = Helper::launch(program, &scratch, files, limits, sender.clone())?;
        // Nobody else can send an event yet.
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
            scratch,
        };
        let driver = spawn(move || driver.drive())?;
        Ok(Self {
            events: sender,
            unread,
            driver: Mutex::new(Some(driver)),
        })
    }

    fn ask<T>(&self, event: impl FnOnce(Answer<T>) -> Event) -> Result<T, QueryError> {
        let (answer, result) = mpsc::sync_channel(1);
        self.events
            .send(event(answer))
            .map_err(|_| QueryError::SessionClosed)?;
        // A driver that stops drops the questions it has not answered.
        result.recv().unwrap_or(Err(QueryError::SessionClosed))
    }

    fn next(&self, run: u64) -> Result<Option<ArrowPage>, QueryError> {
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
    fn close(&self) {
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

/// Waits for a new helper's first reply, which says whether its engine is ready.
fn wait_until_ready(events: &Receiver<Event>, limit: Duration) -> Result<(), QueryError> {
    match events.recv_timeout(limit) {
        Ok(Event::Reply(Ok(Reply::Ready))) => Ok(()),
        Ok(Event::Reply(Ok(Reply::Refused(error)))) => Err(error),
        Err(RecvTimeoutError::Timeout) => Err(QueryError::EngineUnavailable),
        _ => Err(QueryError::ConfinementFailed),
    }
}

/// A running helper.
struct Helper {
    requests: Sender<Request>,
    process: Process,
}

impl Helper {
    /// Starts a helper. Its first reply says whether its engine is ready.
    fn launch(
        program: &HelperProgram,
        scratch: &Scratch,
        files: Vec<PathBuf>,
        limits: Limits,
        events: SyncSender<Event>,
    ) -> Result<Self, QueryError> {
        let access = Access {
            files,
            scratch: scratch.0.clone(),
        };
        let Confined { pipes, process } =
            sandbox::launch(program, &[], &access, limits.helper_memory_bytes)
                .map_err(|_| QueryError::ConfinementFailed)?;
        let helper = Self {
            requests: connect(pipes, events)?,
            process,
        };
        helper.send(Request::Open {
            files: access.files,
            scratch: access.scratch,
            limits,
            time_zone: iana_time_zone::get_timezone().ok(),
        });
        Ok(helper)
    }

    fn send(&self, request: Request) {
        // Fails only when the helper has stopped, which its last reply reports.
        let _ = self.requests.send(request);
    }
}

/// A query that is not over yet.
struct Run {
    number: u64,
    sql: String,
    askers: VecDeque<Answer<Option<ArrowPage>>>,
}

/// The query that the helper is working on.
struct Active {
    run: Run,
    /// The helper owes a reply.
    is_awaited: bool,
    /// Its callers were told that it is over. Only its cleanup is left.
    is_cancelled: bool,
    page: Option<ArrowPage>,
    received_bytes: u64,
    /// When the broker gives up on the run or on its cleanup.
    due: Instant,
    /// When to measure the helper and its scratch folder again.
    measure_at: Instant,
    /// The part of the scratch folder that is counted so far, unless the driver
    /// is between two counts.
    count: Option<Count>,
    /// The result that the helper reported. Callers get it once the helper and
    /// its scratch folder are measured again.
    ended: Option<Result<(), QueryError>>,
}

impl Active {
    /// The helper has just been asked to start `run`.
    fn new(run: Run, run_time: Duration) -> Self {
        let now = Instant::now();
        Self {
            run,
            is_awaited: true,
            is_cancelled: false,
            page: None,
            received_bytes: 0,
            due: now + run_time,
            measure_at: now + MEASURE_INTERVAL,
            count: None,
            ended: None,
        }
    }

    /// Keeps the result of the run until everything is measured once more, from
    /// the start, because the run can have written to scratch until now.
    fn accept_end(&mut self, result: Result<(), QueryError>) {
        self.is_awaited = false;
        self.ended = Some(result);
        self.count = None;
        self.measure_at = Instant::now();
    }

    /// Measures the whole helper and the next part of its scratch folder.
    /// Returns whether that was the last part, or the limit that was passed.
    fn measure(
        &mut self,
        helper: &Helper,
        scratch: &Scratch,
        limits: &Limits,
    ) -> Result<bool, QueryError> {
        match helper.process.exceeds_memory_limit() {
            Ok(false) => {}
            Ok(true) => return Err(QueryError::MemoryLimit),
            Err(_) => return Err(QueryError::EngineUnavailable),
        }
        // A folder that cannot be counted is as good as full.
        let count = match &mut self.count {
            Some(count) => count,
            None => self
                .count
                .insert(Count::start(&scratch.0).map_err(|_| QueryError::ScratchLimit)?),
        };
        count.go_on(limits)
    }
}

/// Owns one session. It lives on a thread of its own until the session closes.
///
/// Fields drop in order: the way for callers first, and the scratch folder last,
/// after its helper.
struct Driver {
    scope: Scope,
    limits: Limits,
    events: Receiver<Event>,
    /// Empty once the session is closed.
    helper: Option<Helper>,
    run_count: u64,
    waiting: VecDeque<Run>,
    active: Option<Active>,
    unread: Unread,
    scratch: Scratch,
}

impl Driver {
    fn drive(mut self) {
        while self.helper.is_some() {
            match self.next_event() {
                Ok(event) => self.handle(event),
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return,
            }
            self.enforce_limits();
            self.start_next_run();
        }
    }

    fn next_event(&self) -> Result<Event, RecvTimeoutError> {
        let active = self.active.as_ref();
        let due = active.map(|active| active.due.min(active.measure_at));
        due.map_or_else(
            || {
                self.events
                    .recv()
                    .map_err(|_| RecvTimeoutError::Disconnected)
            },
            |due| {
                self.events
                    .recv_timeout(due.saturating_duration_since(Instant::now()))
            },
        )
    }

    fn handle(&mut self, event: Event) {
        match event {
            Event::Scope(answer) => reply(&answer, Ok(self.scope.clone())),
            Event::Start { sql, answer } => reply(&answer, self.enqueue(sql)),
            Event::Next { run, answer } => self.next(run, answer),
            Event::Cancel { run, answer } => {
                self.cancel(run);
                reply(&answer, Ok(()));
            }
            Event::Close => self.helper = None,
            Event::Reply(reply) => self.handle_reply(reply),
        }
    }

    fn enqueue(&mut self, sql: String) -> Result<u64, QueryError> {
        if sql.len() > MAX_TEXT_BYTES {
            return Err(QueryError::StatementTooLong);
        }
        if self.waiting.len() >= MAX_WAITING {
            return Err(QueryError::TooManyWaiting);
        }
        self.run_count += 1;
        self.waiting.push_back(Run {
            number: self.run_count,
            sql,
            askers: VecDeque::new(),
        });
        Ok(self.run_count)
    }

    fn next(&mut self, run: u64, asker: Answer<Option<ArrowPage>>) {
        if let Some(active) = self.current(run) {
            active.run.askers.push_back(asker);
            self.hand_over();
        } else if let Some(waiting) = self.waiting.iter_mut().find(|other| other.number == run) {
            waiting.askers.push_back(asker);
        } else {
            let result = lock(&self.unread).remove(&run);
            reply(
                &asker,
                result.map_or(Err(QueryError::QueryClosed), |result| result.map(|()| None)),
            );
        }
    }

    fn cancel(&mut self, run: u64) {
        if let Some(active) = self.current(run) {
            active.is_cancelled = true;
            // A helper that is done with the run does not answer a cancel.
            active.is_awaited = active.ended.is_none();
            active.page = None;
            active.due = active.due.min(Instant::now() + CANCEL_LIMIT);
            let askers = mem::take(&mut active.run.askers);
            self.settle(run, askers, Err(QueryError::Cancelled));
            if let Some(helper) = &self.helper {
                helper.send(Request::Cancel { run });
            }
        } else if let Some(index) = self.waiting.iter().position(|other| other.number == run)
            && let Some(waiting) = self.waiting.remove(index)
        {
            self.settle(run, waiting.askers, Err(QueryError::Cancelled));
        }
    }

    /// The active run, when it has this number and was not cancelled.
    fn current(&mut self, run: u64) -> Option<&mut Active> {
        self.active
            .as_mut()
            .filter(|active| active.run.number == run && !active.is_cancelled)
    }

    /// Gives the page to whoever asked first, and asks the helper for another
    /// only when someone still waits.
    fn hand_over(&mut self) {
        let Some(active) = &mut self.active else {
            return;
        };
        if active.page.is_some()
            && let Some(asker) = active.run.askers.pop_front()
        {
            reply(&asker, Ok(active.page.take()));
        }
        if !active.run.askers.is_empty() && !active.is_awaited && active.ended.is_none() {
            active.is_awaited = true;
            if let Some(helper) = &self.helper {
                helper.send(Request::Next {
                    run: active.run.number,
                });
            }
        }
    }

    fn handle_reply(&mut self, reply: io::Result<Reply>) {
        let is_awaited = |run: u64| {
            self.active
                .as_ref()
                .is_some_and(|active| active.run.number == run && active.is_awaited)
        };
        match reply {
            Ok(Reply::Page { run, page }) if is_awaited(run) => self.accept_page(page),
            Ok(Reply::Done { run, result }) if is_awaited(run) => {
                if let Some(active) = &mut self.active {
                    active.accept_end(result);
                }
            }
            Ok(Reply::Ended { run, error }) if is_awaited(run) => self.end(error),
            // The helper is gone, or nothing that it says can be trusted any
            // more.
            _ => self.end(QueryError::HelperStopped),
        }
    }

    fn accept_page(&mut self, page: Vec<u8>) {
        let Some(active) = &mut self.active else {
            return;
        };
        // The cancelled run's last reply is still to come.
        if active.is_cancelled {
            return;
        }
        active.is_awaited = false;
        active.received_bytes += page.len() as u64;
        if active.received_bytes > self.limits.result_bytes {
            self.end(QueryError::ResultLimit);
            return;
        }
        active.page = Some(ArrowPage(page));
        self.hand_over();
    }

    fn enforce_limits(&mut self) {
        let now = Instant::now();
        // A session that was just closed has nothing left to measure.
        let (Some(helper), Some(active)) = (&self.helper, &mut self.active) else {
            return;
        };
        if active.due <= now {
            self.end(QueryError::TimeLimit);
        } else if active.measure_at <= now {
            match active.measure(helper, &self.scratch, &self.limits) {
                Ok(true) => self.accept_measurement(),
                // The next turn goes on with the count.
                Ok(false) => {}
                Err(error) => self.end(error),
            }
        }
    }

    /// Goes on after a measurement that found nothing above its limit.
    fn accept_measurement(&mut self) {
        let Some(active) = &mut self.active else {
            return;
        };
        active.count = None;
        active.measure_at = Instant::now() + MEASURE_INTERVAL;
        if let Some(result) = active.ended {
            self.finish(result);
        }
    }

    fn start_next_run(&mut self) {
        let Some(helper) = &self.helper else {
            return;
        };
        if self.active.is_some() {
            return;
        }
        let Some(mut run) = self.waiting.pop_front() else {
            return;
        };
        helper.send(Request::Start {
            run: run.number,
            sql: mem::take(&mut run.sql),
        });
        self.active = Some(Active::new(run, self.limits.run_time));
    }

    /// Closes the session. The helper is gone when the active run gets `error`.
    /// The runs that wait never start.
    fn end(&mut self, error: QueryError) {
        self.helper = None;
        self.finish(Err(error));
    }

    fn finish(&mut self, result: Result<(), QueryError>) {
        if let Some(active) = self.active.take()
            && !active.is_cancelled
        {
            self.settle(active.run.number, active.run.askers, result);
        }
    }

    /// Tells everyone who waits for a run how it ended, or keeps the result for
    /// the next call.
    fn settle(
        &self,
        run: u64,
        askers: VecDeque<Answer<Option<ArrowPage>>>,
        result: Result<(), QueryError>,
    ) {
        if askers.is_empty() {
            lock(&self.unread).insert(run, result);
        }
        for asker in askers {
            reply(&asker, result.map(|()| None));
        }
    }
}

fn reply<T>(answer: &Answer<T>, result: Result<T, QueryError>) {
    // There is room for the only answer, and the caller waits for it.
    let _ = answer.send(result);
}

/// Moves messages between a helper's pipes and its session's driver, so a
/// helper that stops reading or writing never holds up the driver. Both threads
/// end once the helper is gone.
fn connect(pipes: Pipes, events: SyncSender<Event>) -> Result<Sender<Request>, QueryError> {
    let Pipes {
        mut input,
        mut output,
    } = pipes;
    let (sender, requests) = mpsc::channel::<Request>();
    spawn(move || {
        for request in requests {
            if send(&mut input, &request).is_err() {
                return;
            }
        }
    })?;
    spawn(move || {
        loop {
            let reply = receive_reply(&mut output);
            let is_last = reply.is_err();
            if events.send(Event::Reply(reply)).is_err() || is_last {
                return;
            }
        }
    })?;
    Ok(sender)
}

fn spawn(work: impl FnOnce() + Send + 'static) -> Result<JoinHandle<()>, QueryError> {
    thread::Builder::new()
        .name("avandar-query".into())
        .spawn(work)
        .map_err(|_| QueryError::EngineUnavailable)
}

/// A folder only this user can open, deleted with its session.
struct Scratch(PathBuf);

impl Scratch {
    fn create(path: PathBuf) -> Result<Self, QueryError> {
        #[cfg(unix)]
        let created = {
            use std::os::unix::fs::DirBuilderExt;
            fs::DirBuilder::new().mode(0o700).create(&path)
        };
        // Other users cannot open a folder inside this user's own profile.
        #[cfg(not(unix))]
        let created = fs::create_dir(&path);
        created.map_err(|_| QueryError::ScratchUnavailable)?;
        Ok(Self(path))
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        // The folder may already be gone. There is nobody to tell either way.
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// Counts what is in a folder that a helper may be changing.
struct Count {
    /// The folder that is open now, the only one.
    folder: Fuse<ReadDir>,
    /// Folders that were found and not opened yet.
    unopened: Vec<PathBuf>,
    /// Files and folders.
    entries: u64,
    /// What the files take.
    bytes: u64,
}

impl Count {
    fn start(folder: &Path) -> io::Result<Self> {
        Ok(Self {
            folder: fs::read_dir(folder)?.fuse(),
            unopened: Vec::new(),
            entries: 0,
            bytes: 0,
        })
    }

    /// Takes one turn, which ends early at the first entry above a limit.
    /// Returns whether everything is counted, or that the folder is full.
    fn go_on(&mut self, limits: &Limits) -> Result<bool, QueryError> {
        let started = Instant::now();
        for _ in 0..TURN_ENTRIES {
            if !self.advance().map_err(|_| QueryError::ScratchLimit)? {
                return Ok(true);
            }
            if self.bytes > limits.scratch_bytes || self.entries > limits.scratch_entries {
                return Err(QueryError::ScratchLimit);
            }
            if started.elapsed() >= TURN_TIME {
                break;
            }
        }
        Ok(false)
    }

    /// Adds at most one entry. Returns whether there can be more.
    fn advance(&mut self) -> io::Result<bool> {
        let added = if let Some(entry) = self.folder.next() {
            entry.and_then(|entry| self.add(&entry))
        } else if let Some(folder) = self.unopened.pop() {
            fs::read_dir(folder).map(|folder| self.folder = folder.fuse())
        } else {
            return Ok(false);
        };
        match added {
            // It was deleted in the meantime.
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(true),
            added => added.map(|()| true),
        }
    }

    fn add(&mut self, entry: &DirEntry) -> io::Result<()> {
        let metadata = entry.metadata()?;
        self.entries += 1;
        if metadata.is_dir() {
            self.unopened.push(entry.path());
        } else {
            self.bytes += size_of_file(&metadata);
        }
        Ok(())
    }
}

/// The space that a file takes, or its length when that is more.
#[cfg(unix)]
fn size_of_file(metadata: &Metadata) -> u64 {
    use std::os::unix::fs::MetadataExt;
    // The system counts in blocks of this size on every disk.
    const BLOCK_BYTES: u64 = 512;
    metadata.len().max(metadata.blocks() * BLOCK_BYTES)
}

/// The length of a file.
#[cfg(not(unix))]
fn size_of_file(metadata: &Metadata) -> u64 {
    metadata.len()
}

/// Deletes the scratch folders in `scratch_root`, which are the ones named
/// after a session.
fn delete_leftovers(scratch_root: &Path) -> io::Result<()> {
    for entry in fs::read_dir(scratch_root)? {
        let entry = entry?;
        let name = entry.file_name();
        let is_session = name
            .to_str()
            .is_some_and(|name| Uuid::try_parse(name).is_ok_and(|id| id.to_string() == name));
        if is_session && entry.file_type()?.is_dir() {
            // A folder that cannot be deleted now does not stop new sessions.
            // The next broker tries again.
            let _ = fs::remove_dir_all(entry.path());
        }
    }
    Ok(())
}

/// Resolves links and checks the file against its record.
fn verified_path(file: &ApprovedFile) -> Result<PathBuf, QueryError> {
    if !file.path.is_absolute() {
        return Err(QueryError::FileUnavailable);
    }
    let path = fs::canonicalize(&file.path).map_err(|_| QueryError::FileUnavailable)?;
    let mut contents = File::open(&path).map_err(|_| QueryError::FileUnavailable)?;
    let metadata = contents
        .metadata()
        .map_err(|_| QueryError::FileUnavailable)?;
    if !metadata.is_file() {
        return Err(QueryError::FileUnavailable);
    }
    if metadata.len() != file.length {
        return Err(QueryError::FileChanged);
    }
    let digest = digest_of(&mut contents).map_err(|_| QueryError::FileUnavailable)?;
    if digest == file.digest {
        Ok(path)
    } else {
        Err(QueryError::FileChanged)
    }
}

fn digest_of(contents: &mut impl Read) -> io::Result<[u8; 32]> {
    let mut hasher = Sha256::new();
    let mut buffer = vec![0; HASH_BUFFER_BYTES];
    loop {
        let count = contents.read(&mut buffer)?;
        if count == 0 {
            return Ok(hasher.finalize().into());
        }
        hasher.update(&buffer[..count]);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_helper_that_does_not_reply_in_time_is_unavailable() {
        let (_helper, events) = mpsc::sync_channel(0);

        let waited = wait_until_ready(&events, Duration::from_millis(1));

        assert_eq!(waited, Err(QueryError::EngineUnavailable));
    }

    #[test]
    fn a_helper_that_ends_or_breaks_the_format_before_it_is_ready_is_not_confined() {
        for first in [
            Err(ErrorKind::UnexpectedEof.into()),
            Err(ErrorKind::InvalidData.into()),
            Ok(Reply::Done {
                run: 1,
                result: Ok(()),
            }),
        ] {
            let (helper, events) = mpsc::sync_channel(1);
            helper.send(Event::Reply(first)).unwrap();

            let waited = wait_until_ready(&events, START_LIMIT);

            assert_eq!(waited, Err(QueryError::ConfinementFailed));
        }
    }

    fn active_run() -> Active {
        let run = Run {
            number: 1,
            sql: String::new(),
            askers: VecDeque::new(),
        };
        Active::new(run, Limits::default().run_time)
    }

    #[test]
    fn a_run_does_not_succeed_when_its_session_closes_first() {
        let folder = tempfile::tempdir().unwrap();
        let (asker, answer) = mpsc::sync_channel(1);
        let mut active = active_run();
        active.run.askers.push_back(asker);
        active.accept_end(Ok(()));
        let (_callers, events) = mpsc::sync_channel(0);
        let mut driver = Driver {
            scope: Scope {
                project: String::new(),
                person: String::new(),
                workspace: String::new(),
                public_revision: None,
            },
            limits: Limits::default(),
            events,
            helper: None,
            run_count: 1,
            waiting: VecDeque::new(),
            active: Some(active),
            unread: Unread::default(),
            scratch: Scratch::create(folder.path().join("scratch")).unwrap(),
        };

        driver.handle(Event::Close);
        driver.enforce_limits();
        drop(driver);

        assert!(answer.recv().is_err(), "the caller got a result");
    }

    #[test]
    fn a_result_is_held_until_scratch_is_counted_from_the_start() {
        let folder = tempfile::tempdir().unwrap();
        for file in 0..TURN_ENTRIES {
            File::create(folder.path().join(file.to_string())).unwrap();
        }
        let mut count = Count::start(folder.path()).unwrap();
        assert_eq!(count.go_on(&Limits::default()), Ok(false));
        assert!(count.entries > 0);
        let mut active = active_run();
        active.count = Some(count);

        active.accept_end(Ok(()));

        assert_eq!(active.ended, Some(Ok(())));
        assert!(active.count.is_none(), "the old count went on");
        assert!(active.measure_at <= Instant::now());
    }

    #[test]
    fn a_folder_is_counted_in_parts_up_to_the_first_entry_above_a_limit() {
        let folder = tempfile::tempdir().unwrap();
        for file in 0..TURN_ENTRIES {
            File::create(folder.path().join(file.to_string())).unwrap();
        }
        let counted_with = |scratch_entries| {
            let limits = Limits {
                scratch_entries,
                ..Limits::default()
            };
            let mut count = Count::start(folder.path()).unwrap();
            let mut turns = 1;
            let mut result = count.go_on(&limits);
            while result == Ok(false) {
                turns += 1;
                result = count.go_on(&limits);
            }
            (result, count.entries, turns)
        };

        let all = TURN_ENTRIES as u64;
        let (result, entries, turns) = counted_with(all);
        assert_eq!((result, entries), (Ok(true), all));
        assert!(turns > 1);

        let (result, entries, _) = counted_with(10);
        assert_eq!((result, entries), (Err(QueryError::ScratchLimit), 11));
    }
}

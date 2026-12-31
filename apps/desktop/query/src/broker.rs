//! Opens sessions and hands their results to callers one page at a time.
//!
//! A thread per session, its driver, owns the session's helper and is the only
//! one that decides anything about it. Callers and the helper's pipes send it
//! events, and it never waits for either, so it can always cancel a run or end
//! a helper that passes a limit.

use std::{
    collections::{HashMap, VecDeque},
    fmt,
    fs::{self, File},
    io::{self, ErrorKind, Read},
    mem,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        mpsc::{self, Receiver, RecvTimeoutError, Sender, SyncSender},
    },
    thread,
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
#[derive(Debug)]
pub struct Broker {
    helper: HelperProgram,
    scratch_root: PathBuf,
    sessions: Mutex<HashMap<SessionId, Arc<Session>>>,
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
        if limits.helper_memory_bytes <= limits.memory_bytes {
            return Err(QueryError::InvalidLimits);
        }
        let files = files
            .iter()
            .map(verified_path)
            .collect::<Result<Vec<_>, _>>()?;
        let id = SessionId(Uuid::new_v4());
        let session = Session::open(
            scope,
            Launcher {
                program: self.helper.clone(),
                scratch_root: self.scratch_root.clone(),
                files,
                limits,
            },
        )?;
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
    /// The session stays open unless [`QueryError`] says otherwise. When a
    /// helper stops or passes a limit, the next query gets a new one with an
    /// empty database, without the tables that earlier queries created.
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
    Close(Answer<()>),
    /// Holds the number of the helper that replied, or an error when the helper
    /// ended or broke the message format.
    Reply(u64, io::Result<Reply>),
}

/// How runs ended that nobody was waiting for at that moment.
type Unread = Arc<Mutex<HashMap<u64, Result<(), QueryError>>>>;

/// The way to a session's driver, which has stopped once the session is closed.
struct Session {
    events: SyncSender<Event>,
    unread: Unread,
}

impl fmt::Debug for Session {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Session").finish_non_exhaustive()
    }
}

impl Session {
    /// Returns once the engine is ready or could not start.
    fn open(scope: Scope, launcher: Launcher) -> Result<Self, QueryError> {
        // Without room for events, a helper cannot fill the broker's memory
        // with replies that nobody asked for.
        let (sender, events) = mpsc::sync_channel(0);
        let (opened, result) = mpsc::sync_channel(1);
        let unread = Unread::default();
        let driver = Driver {
            scope,
            launcher,
            events,
            sender: sender.clone(),
            opened: Some(opened),
            is_open: true,
            helper: None,
            helper_count: 0,
            run_count: 0,
            waiting: VecDeque::new(),
            active: None,
            unread: Arc::clone(&unread),
        };
        spawn(move || driver.drive())?;
        result
            .recv()
            .unwrap_or(Err(QueryError::EngineUnavailable))?;
        Ok(Self {
            events: sender,
            unread,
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

    fn close(&self) {
        // Fails only when the session is already closed.
        let _ = self.ask(Event::Close);
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        self.close();
    }
}

/// Everything a session's next helper needs.
struct Launcher {
    program: HelperProgram,
    scratch_root: PathBuf,
    files: Vec<PathBuf>,
    limits: Limits,
}

/// A running helper and the folder it may write to. Fields drop in order, so
/// the helper is gone before its scratch folder is deleted.
struct Helper {
    number: u64,
    requests: Sender<Request>,
    process: Process,
    scratch: Scratch,
    is_ready: bool,
    /// When the broker gives up on what the helper is doing now.
    due: Option<Instant>,
    /// When to measure the helper and its scratch folder again.
    measure_at: Instant,
}

impl Helper {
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
}

/// Owns one session. It lives on a thread of its own until the session closes.
struct Driver {
    scope: Scope,
    launcher: Launcher,
    events: Receiver<Event>,
    /// Copied for the threads that read helpers' replies.
    sender: SyncSender<Event>,
    /// Who waits for the session to open.
    opened: Option<Answer<()>>,
    is_open: bool,
    /// Empty after a helper stopped, until the next query needs one.
    helper: Option<Helper>,
    helper_count: u64,
    run_count: u64,
    waiting: VecDeque<Run>,
    active: Option<Active>,
    unread: Unread,
}

impl Driver {
    fn drive(mut self) {
        if let Err(error) = self.launch() {
            self.fail_start(error);
        }
        while self.is_open {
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
        let due = self.helper.as_ref().and_then(|helper| {
            let measure_at = self.active.is_some().then_some(helper.measure_at);
            helper.due.into_iter().chain(measure_at).min()
        });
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
            Event::Close(answer) => {
                self.helper = None;
                self.is_open = false;
                reply(&answer, Ok(()));
            }
            Event::Reply(helper, reply) => self.handle_reply(helper, reply),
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
            active.is_awaited = true;
            active.page = None;
            let askers = mem::take(&mut active.run.askers);
            self.settle(run, askers, Err(QueryError::Cancelled));
            if let Some(helper) = &mut self.helper {
                let limit = Instant::now() + CANCEL_LIMIT;
                helper.due = Some(helper.due.map_or(limit, |due| due.min(limit)));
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
        if !active.run.askers.is_empty() && !active.is_awaited {
            active.is_awaited = true;
            if let Some(helper) = &self.helper {
                helper.send(Request::Next {
                    run: active.run.number,
                });
            }
        }
    }

    fn handle_reply(&mut self, number: u64, reply: io::Result<Reply>) {
        // A helper that was replaced can have had a reply on its way.
        let Some(helper) = &mut self.helper else {
            return;
        };
        if helper.number != number {
            return;
        }
        let is_awaited = |run: u64| {
            self.active
                .as_ref()
                .is_some_and(|active| active.run.number == run && active.is_awaited)
        };
        match reply {
            Ok(Reply::Ready) if !helper.is_ready => {
                helper.is_ready = true;
                helper.due = None;
                if let Some(opened) = self.opened.take() {
                    self::reply(&opened, Ok(()));
                }
            }
            // Another helper for this session would refuse as well.
            Ok(Reply::Refused(error)) if !helper.is_ready => {
                self.fail_start(error);
                self.is_open = false;
            }
            Ok(Reply::Page { run, page }) if is_awaited(run) => self.accept_page(page),
            Ok(Reply::Done { run, result }) if is_awaited(run) => {
                if let Some(error) = self.passed_limit() {
                    self.stop_helper(error);
                } else {
                    self.finish(result);
                }
            }
            Ok(Reply::Ended { run, error }) if is_awaited(run) => {
                self.stop_helper(error);
                self.is_open = false;
            }
            Err(error) if error.kind() != ErrorKind::InvalidData => {
                self.stop_helper(QueryError::HelperStopped);
            }
            // Nothing that this helper says can be trusted any more.
            _ => {
                self.stop_helper(QueryError::HelperStopped);
                self.is_open = false;
            }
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
        if active.received_bytes > self.launcher.limits.result_bytes {
            self.stop_helper(QueryError::ResultLimit);
            return;
        }
        active.page = Some(ArrowPage(page));
        self.hand_over();
    }

    fn enforce_limits(&mut self) {
        let now = Instant::now();
        let Some(helper) = &mut self.helper else {
            return;
        };
        if helper.due.is_some_and(|due| due <= now) {
            self.stop_helper(QueryError::TimeLimit);
        } else if self.active.is_some() && helper.measure_at <= now {
            if let Some(error) = self.passed_limit() {
                self.stop_helper(error);
            } else if let Some(helper) = &mut self.helper {
                helper.measure_at = Instant::now() + MEASURE_INTERVAL;
            }
        }
    }

    /// Measures the whole scratch folder and the whole helper, and returns the
    /// limit that one of them is above.
    fn passed_limit(&self) -> Option<QueryError> {
        let helper = self.helper.as_ref()?;
        // A folder that cannot be measured is as good as full.
        let is_full = size_of_folder(&helper.scratch.0)
            .map_or(true, |bytes| bytes > self.launcher.limits.scratch_bytes);
        if is_full {
            return Some(QueryError::ScratchLimit);
        }
        match helper.process.exceeds_memory_limit() {
            Ok(false) => None,
            Ok(true) => Some(QueryError::MemoryLimit),
            Err(_) => Some(QueryError::EngineUnavailable),
        }
    }

    fn start_next_run(&mut self) {
        while self.is_open && self.active.is_none() && !self.waiting.is_empty() {
            let Some(helper) = &mut self.helper else {
                if let Err(error) = self.launch() {
                    self.fail_start(error);
                }
                continue;
            };
            if !helper.is_ready {
                return;
            }
            let Some(mut run) = self.waiting.pop_front() else {
                return;
            };
            let now = Instant::now();
            helper.due = Some(now + self.launcher.limits.run_time);
            helper.measure_at = now + MEASURE_INTERVAL;
            helper.send(Request::Start {
                run: run.number,
                sql: mem::take(&mut run.sql),
            });
            self.active = Some(Active {
                run,
                is_awaited: true,
                is_cancelled: false,
                page: None,
                received_bytes: 0,
            });
        }
    }

    /// Starts a helper. Its first reply says whether its engine is ready.
    fn launch(&mut self) -> Result<(), QueryError> {
        let Launcher {
            program,
            scratch_root,
            files,
            limits,
        } = &self.launcher;
        let scratch = Scratch::create(scratch_root.join(Uuid::new_v4().to_string()))?;
        let access = Access {
            files: files.clone(),
            scratch: scratch.0.clone(),
        };
        let Confined { pipes, process } =
            sandbox::launch(program, &[], &access, limits.helper_memory_bytes)
                .map_err(|_| QueryError::ConfinementFailed)?;
        self.helper_count += 1;
        let now = Instant::now();
        let helper = Helper {
            number: self.helper_count,
            requests: connect(pipes, self.helper_count, self.sender.clone())?,
            process,
            scratch,
            is_ready: false,
            due: Some(now + START_LIMIT),
            measure_at: now,
        };
        helper.send(Request::Open {
            files: access.files,
            scratch: access.scratch,
            limits: *limits,
            time_zone: iana_time_zone::get_timezone().ok(),
        });
        self.helper = Some(helper);
        Ok(())
    }

    /// Ends the helper, waits until it is gone, and ends whatever waited for
    /// it.
    fn stop_helper(&mut self, error: QueryError) {
        let was_starting = self.helper.as_ref().is_some_and(|helper| !helper.is_ready);
        if was_starting {
            self.fail_start(QueryError::ConfinementFailed);
        } else {
            self.helper = None;
            self.finish(Err(error));
        }
    }

    /// Reports that no helper could start, either to the caller that opens the
    /// session, which then stays closed, or to the first query in line.
    fn fail_start(&mut self, error: QueryError) {
        self.helper = None;
        if let Some(opened) = self.opened.take() {
            self.is_open = false;
            reply(&opened, Err(error));
        } else if let Some(run) = self.waiting.pop_front() {
            self.settle(run.number, run.askers, Err(error));
        }
    }

    fn finish(&mut self, result: Result<(), QueryError>) {
        if let Some(helper) = &mut self.helper {
            helper.due = None;
        }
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
fn connect(
    pipes: Pipes,
    helper: u64,
    events: SyncSender<Event>,
) -> Result<Sender<Request>, QueryError> {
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
            if events.send(Event::Reply(helper, reply)).is_err() || is_last {
                return;
            }
        }
    })?;
    Ok(sender)
}

fn spawn(work: impl FnOnce() + Send + 'static) -> Result<(), QueryError> {
    thread::Builder::new()
        .name("avandar-query".into())
        .spawn(work)
        .map(drop)
        .map_err(|_| QueryError::EngineUnavailable)
}

/// A folder only this user can open, deleted with its helper.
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

/// Adds up the files in a folder that a helper may be changing.
fn size_of_folder(folder: &Path) -> io::Result<u64> {
    let mut bytes = 0;
    for entry in fs::read_dir(folder)? {
        let entry = entry?;
        let size = entry.metadata().and_then(|metadata| {
            if metadata.is_dir() {
                size_of_folder(&entry.path())
            } else {
                Ok(metadata.len())
            }
        });
        bytes += match size {
            Err(error) if error.kind() == ErrorKind::NotFound => 0,
            size => size?,
        };
    }
    Ok(bytes)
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

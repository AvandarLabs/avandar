//! Opens sessions and hands their results to callers one page at a time.
//!
//! A thread per session, its driver, owns the session's helper and is the only
//! one that decides anything about it. Callers and the helper's pipes send it
//! events, and it never waits for either, so it can always cancel a run or end
//! a helper that passes a limit.

mod active;
mod approved_file;
#[cfg(unix)]
mod deletion;
mod driver;
mod helper;
mod scratch;
mod session;

use std::{
    collections::HashMap,
    fmt, fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

use uuid::Uuid;

use self::{
    approved_file::verified_path,
    helper::Purpose,
    scratch::{delete_leftovers, plain_name_of},
    session::{Event, Opening, Session},
};
pub use self::{scratch::Scratch, session::Closer};
use crate::{
    ApprovedFile, ArrowPage, HelperProgram, Limits, QueryError, QueryRequest, Scope,
    import::{ImportError, ImportJob},
    lock,
    wire::{ImportTask, Imported, STAGED_FILE},
};

/// Queries of one session that can wait for their turn at once.
pub const MAX_WAITING: usize = 16;

/// The engine writes every block larger than this to a file of its own.
const LARGEST_SHARED_BLOCK_BYTES: u64 = 256 * 1024;

/// Opaque name of one open session. It is random, so holding one session's ID
/// does not help to guess another.
#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)]
pub struct SessionId(Uuid);

/// Opaque name of one query in one session. [`Broker::start`] returns it, and a
/// caller passes it to [`Broker::next`] to read the result or to
/// [`Broker::cancel`] to give it up.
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
    /// same time. What is already there under the name of a session belongs to
    /// one that was never closed, and is deleted. On Unix that includes files
    /// and links with such a name. Anything else stays.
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
    /// match its record, the session's scratch folder cannot be created, the
    /// helper is not fully confined, or the engine does not start.
    pub fn open(
        &self,
        scope: Scope,
        files: &[ApprovedFile],
        limits: Limits,
    ) -> Result<SessionId, QueryError> {
        check(limits)?;
        let files = files
            .iter()
            .map(verified_path)
            .collect::<Result<Vec<_>, _>>()?;
        let opening = Opening::new(&self.scratch_root)?;
        let session = opening.start(scope, &self.helper, files, limits, Purpose::Queries)?;
        Ok(self.register(session))
    }

    /// Starts a confined helper that can read the chosen file at `source` and
    /// nothing else. Returns the session and the name by which its helper
    /// opens the file. A cancel of `job` closes the session at any time.
    ///
    /// The caller checks that the file is the one that was chosen.
    pub(crate) fn open_import(
        &self,
        scope: Scope,
        source: &Path,
        limits: Limits,
        job: &ImportJob,
    ) -> Result<(SessionId, PathBuf), ImportError> {
        check(limits)?;
        let opening = Opening::new(&self.scratch_root)?;
        let name = plain_name_of(source, &opening.scratch)?;
        job.follow(opening.closer(), opening.scratch.path().join(STAGED_FILE))?;
        let files = vec![source.to_path_buf()];
        let session = opening.start(scope, &self.helper, files, limits, Purpose::Import)?;
        Ok((self.register(session), name))
    }

    /// Reads a chosen file in the session that [`Broker::open_import`] opened
    /// for it, and returns when that is over.
    pub(crate) fn import(&self, id: SessionId, task: ImportTask) -> Result<Imported, ImportError> {
        self.session(id)?
            .ask(|answer| Event::Import { task, answer })?
    }

    /// Closes a session, but returns its scratch folder instead of deleting it.
    /// The helper is gone by then, so nothing changes the folder any more.
    pub(crate) fn hand_over_scratch(&self, id: SessionId) -> Result<Scratch, QueryError> {
        let session = lock(&self.sessions).remove(&id);
        session
            .ok_or(QueryError::SessionClosed)?
            .ask(Event::HandOver)
    }

    fn register(&self, session: Session) -> SessionId {
        let id = SessionId(Uuid::new_v4());
        lock(&self.sessions).insert(id, Arc::new(session));
        id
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

/// Checks that the limits fit together.
const fn check(limits: Limits) -> Result<(), QueryError> {
    if limits.helper_memory_bytes <= limits.memory_bytes
        || limits.scratch_entries < limits.scratch_bytes / LARGEST_SHARED_BLOCK_BYTES
    {
        return Err(QueryError::InvalidLimits);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_broker_needs_a_folder_for_its_scratch() {
        let file = tempfile::NamedTempFile::new().unwrap();
        let helper = HelperProgram::new(file.path()).unwrap();

        let broker = Broker::new(helper, &file.path().join("scratch"));

        assert_eq!(broker.map(drop), Err(QueryError::ScratchUnavailable));
    }
}

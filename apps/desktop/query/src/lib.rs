//! Broker for native queries that run in a confined helper process.
//!
//! Each session owns one helper. The helper can read the files approved for
//! that session and the operating system's own files, write to that session's
//! scratch folder, and do nothing else.

pub mod sandbox;

use std::{
    collections::HashMap,
    fs::{self, File},
    io::{self, BufRead, Read, Write},
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard, PoisonError},
};

use serde::{Deserialize, Serialize, de::DeserializeOwned};
use sha2::{Digest, Sha256};
use thiserror::Error;
use uuid::Uuid;

use sandbox::{Access, Confined, Pipes, Process};

/// Longest message either side accepts from the other.
pub const MAX_MESSAGE_BYTES: u64 = 1024 * 1024;

/// Longest statement or value in a message. JSON can write one byte as six, and
/// a message holds more than its text.
pub const MAX_TEXT_BYTES: usize = 128 * 1024;

const HASH_BUFFER_BYTES: usize = 64 * 1024;

/// Why a session or statement did not succeed.
///
/// No variant carries a path, a statement or text from the engine, so a caller
/// can pass one on without exposing them.
#[derive(Clone, Copy, Debug, Deserialize, Eq, Error, PartialEq, Serialize)]
pub enum QueryError {
    /// The helper program is missing or its path is not absolute.
    #[error("the query helper is missing")]
    HelperMissing,
    /// The scratch folder cannot be created or resolved.
    #[error("the scratch folder is unavailable")]
    ScratchUnavailable,
    /// An approved file is missing, unreadable or not a regular file.
    #[error("an approved file is unavailable")]
    FileUnavailable,
    /// An approved file no longer has its recorded length or digest.
    #[error("an approved file has changed")]
    FileChanged,
    /// The helper did not start with every restriction in place.
    #[error("the query helper could not be confined")]
    ConfinementFailed,
    /// The engine did not start with the settings a session needs, or could not
    /// list them after a run. The session is closed.
    #[error("the query engine is unavailable")]
    EngineUnavailable,
    /// The session is closed or never existed.
    #[error("the session is not open")]
    SessionClosed,
    /// The helper ended or broke the message format. The session is closed.
    #[error("the query helper stopped")]
    HelperStopped,
    /// The engine rejected or could not complete the statement.
    #[error("the statement failed")]
    StatementFailed,
    /// The run changed a setting, which ended its session.
    #[error("the query changed a setting")]
    SettingsChanged,
    /// The statement is longer than [`MAX_TEXT_BYTES`]. It did not run.
    #[error("the statement is too long")]
    StatementTooLong,
    /// The value is longer than [`MAX_TEXT_BYTES`].
    #[error("the value is too large")]
    ValueTooLarge,
}

/// Absolute location of the helper executable.
#[derive(Clone, Debug)]
pub struct HelperProgram(PathBuf);

impl HelperProgram {
    /// Accepts the absolute path of an existing helper executable.
    ///
    /// # Errors
    ///
    /// Returns [`QueryError::HelperMissing`] for a relative path or a path that
    /// is not a regular file.
    pub fn new(path: impl AsRef<Path>) -> Result<Self, QueryError> {
        let path = path.as_ref();
        if !path.is_absolute() {
            return Err(QueryError::HelperMissing);
        }
        let resolved = fs::canonicalize(path).map_err(|_| QueryError::HelperMissing)?;
        if resolved.is_file() {
            Ok(Self(resolved))
        } else {
            Err(QueryError::HelperMissing)
        }
    }

    /// Returns the location with every link resolved.
    #[must_use]
    pub fn path(&self) -> &Path {
        &self.0
    }
}

/// Whose data a session reads.
#[derive(Clone, Debug, Eq, Hash, PartialEq)]
pub struct Scope {
    pub project: String,
    pub person: String,
    pub workspace: String,
    /// Set when the session reads one published revision instead of the
    /// person's own copy of the workspace.
    pub public_revision: Option<String>,
}

/// A local file that a trusted native caller resolved for a session.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ApprovedFile {
    /// Absolute location. A statement names the file by this path with its
    /// links resolved, as [`fs::canonicalize`] returns it.
    pub path: PathBuf,
    pub length: u64,
    pub digest: [u8; 32],
}

/// Engine budgets that are fixed for the life of a session.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct Limits {
    pub memory_bytes: u64,
    pub threads: u32,
    pub scratch_bytes: u64,
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            memory_bytes: 512 * 1024 * 1024,
            threads: 2,
            scratch_bytes: 2 * 1024 * 1024 * 1024,
        }
    }
}

/// Opaque name of one open session. It is random, so holding one session's ID
/// does not help to guess another.
#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)]
pub struct SessionId(Uuid);

/// What the broker asks the helper to do.
#[derive(Debug, Deserialize, Serialize)]
pub enum Request {
    /// Starts the engine. This is the first and only request of its kind.
    Open {
        files: Vec<PathBuf>,
        scratch: PathBuf,
        limits: Limits,
    },
    /// Runs SQL to completion.
    Run { sql: String },
}

/// What the helper answers.
#[derive(Debug, Deserialize, Serialize)]
pub enum Reply {
    /// The engine is running and its access and limits are locked.
    Ready,
    /// The SQL finished. Holds the first value of its first row when that value
    /// is text.
    Finished(Option<String>),
    Failed(QueryError),
    /// The run ended with this error, and the helper stops.
    Ended(QueryError),
}

/// Writes one message.
///
/// # Errors
///
/// Returns an error when the message cannot be encoded or written.
pub fn send(output: &mut impl Write, message: &impl Serialize) -> io::Result<()> {
    let mut line = serde_json::to_vec(message)?;
    line.push(b'\n');
    output.write_all(&line)?;
    output.flush()
}

/// Reads one message.
///
/// # Errors
///
/// Returns an error when the other side has gone, or when the message is
/// malformed or longer than [`MAX_MESSAGE_BYTES`].
pub fn receive<T: DeserializeOwned>(input: &mut impl BufRead) -> io::Result<T> {
    let mut line = Vec::new();
    input
        .by_ref()
        .take(MAX_MESSAGE_BYTES)
        .read_until(b'\n', &mut line)?;
    if line.last() != Some(&b'\n') {
        return Err(io::ErrorKind::UnexpectedEof.into());
    }
    Ok(serde_json::from_slice(&line)?)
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
    /// `files` and nothing else.
    ///
    /// # Errors
    ///
    /// Returns an error when a file does not match its record, the helper is
    /// not fully confined, or the engine does not start.
    pub fn open(
        &self,
        scope: Scope,
        files: &[ApprovedFile],
        limits: Limits,
    ) -> Result<SessionId, QueryError> {
        let files = files
            .iter()
            .map(verified_path)
            .collect::<Result<Vec<_>, _>>()?;
        let id = SessionId(Uuid::new_v4());
        let scratch = Scratch::create(self.scratch_root.join(id.0.to_string()))?;
        let session = Session::start(&self.helper, scope, files, scratch, limits)?;
        lock(&self.sessions).insert(id, Arc::new(session));
        Ok(id)
    }

    /// Returns whose data an open session reads.
    ///
    /// # Errors
    ///
    /// Returns [`QueryError::SessionClosed`] when the session is not open.
    pub fn scope(&self, id: SessionId) -> Result<Scope, QueryError> {
        Ok(self.session(id)?.scope.clone())
    }

    /// Runs SQL to completion and returns the first value of its first row when
    /// that value is text. With several statements, the row is the last one's.
    ///
    /// # Errors
    ///
    /// Returns an error when the session is closed or the statement fails. The
    /// session closes when its helper stops, which it also does after a run that
    /// changed one of the engine's listed settings. A run that is cut short by
    /// [`Broker::close`] returns [`QueryError::SessionClosed`].
    pub fn run(&self, id: SessionId, sql: &str) -> Result<Option<String>, QueryError> {
        let session = self.session(id)?;
        let result = session.run(sql);
        if session.has_ended() {
            self.close(id);
        }
        result
    }

    /// Ends a session's helper, even during a run, and deletes its scratch
    /// folder. Closing a session that is not open does nothing.
    pub fn close(&self, id: SessionId) {
        let session = lock(&self.sessions).remove(&id);
        if let Some(session) = session {
            session.end();
        }
    }

    fn session(&self, id: SessionId) -> Result<Arc<Session>, QueryError> {
        lock(&self.sessions)
            .get(&id)
            .cloned()
            .ok_or(QueryError::SessionClosed)
    }
}

/// Whose data one helper reads, and the means to use and to end it.
#[derive(Debug)]
struct Session {
    scope: Scope,
    /// Locked for the whole of a run, so runs take turns.
    pipes: Mutex<Pipes>,
    /// Empty once the session has ended. Its lock is separate, so the session
    /// can end during a run.
    helper: Mutex<Option<Helper>>,
}

/// A running helper and the folder it may write to. Fields drop in order, so
/// the helper is gone before its scratch folder is deleted.
#[derive(Debug)]
struct Helper {
    _process: Process,
    _scratch: Scratch,
}

impl Session {
    fn start(
        program: &HelperProgram,
        scope: Scope,
        files: Vec<PathBuf>,
        scratch: Scratch,
        limits: Limits,
    ) -> Result<Self, QueryError> {
        let access = Access {
            files,
            scratch: scratch.0.clone(),
        };
        let Confined { mut pipes, process } =
            sandbox::launch(program, &[], &access).map_err(|_| QueryError::ConfinementFailed)?;
        let helper = Helper {
            _process: process,
            _scratch: scratch,
        };
        let opened = pipes.exchange(&Request::Open {
            files: access.files,
            scratch: access.scratch,
            limits,
        });
        match opened {
            Ok(Reply::Ready) => Ok(Self {
                scope,
                pipes: Mutex::new(pipes),
                helper: Mutex::new(Some(helper)),
            }),
            Ok(Reply::Failed(error) | Reply::Ended(error)) => Err(error),
            Ok(Reply::Finished(_)) => Err(QueryError::HelperStopped),
            Err(_) => Err(QueryError::ConfinementFailed),
        }
    }

    fn run(&self, sql: &str) -> Result<Option<String>, QueryError> {
        let mut pipes = lock(&self.pipes);
        // The session may have ended while this run waited for another.
        if self.has_ended() {
            return Err(QueryError::SessionClosed);
        }
        if sql.len() > MAX_TEXT_BYTES {
            return Err(QueryError::StatementTooLong);
        }
        let request = Request::Run {
            sql: sql.to_owned(),
        };
        match pipes.exchange(&request) {
            Ok(Reply::Finished(value)) => Ok(value),
            Ok(Reply::Failed(error)) => Err(error),
            Ok(Reply::Ended(error)) => {
                self.end();
                Err(error)
            }
            // Closing the session also stops its helper.
            Ok(Reply::Ready) | Err(_) => Err(if self.end() {
                QueryError::HelperStopped
            } else {
                QueryError::SessionClosed
            }),
        }
    }

    /// Ends the helper and deletes its scratch folder. Returns whether the
    /// session was still open.
    fn end(&self) -> bool {
        let mut helper = lock(&self.helper);
        let was_open = helper.is_some();
        // The lock is held until both are gone, so nobody finds the session
        // ended before that.
        *helper = None;
        was_open
    }

    fn has_ended(&self) -> bool {
        lock(&self.helper).is_none()
    }
}

/// A folder only this user can open, deleted with the session.
#[derive(Debug)]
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

/// Locks a value whose invariants hold between statements, so a panic in
/// another thread does not make it unusable.
fn lock<T>(value: &Mutex<T>) -> MutexGuard<'_, T> {
    value.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Pipes {
    /// Sends one request to a helper and waits for its reply.
    fn exchange(&mut self, request: &Request) -> io::Result<Reply> {
        send(&mut self.input, request)?;
        receive(&mut self.output)
    }
}

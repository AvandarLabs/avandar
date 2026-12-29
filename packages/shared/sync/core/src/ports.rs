//! Boundary port traits and test doubles for the sync core.

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use thiserror::Error;
use uuid::Uuid;

use crate::store::{ChangeEvent, Operation, OperationRecord, Read, Receipt, Row, SyncError};

/// Target remote route for sync transport requests.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Route {
    /// Applies one queued operation envelope on the server.
    Apply,
    /// Pulls a consistent server snapshot for the workspace.
    Pull,
}

/// Transport delivery failure distinguishing unsent requests from unknown outcomes.
#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum DeliveryError {
    /// The request failed before any bytes could leave the local process.
    #[error("request never sent: {detail}")]
    NeverSent {
        /// Structured reason describing why dispatch did not happen.
        detail: String,
    },
    /// The request may have reached the server and committed; retry the exact bytes.
    #[error("delivery outcome unknown: {detail}")]
    Unknown {
        /// Structured reason describing the uncertain delivery boundary.
        detail: String,
    },
}

impl DeliveryError {
    /// Constructs a `NeverSent` delivery error.
    #[must_use]
    pub fn never_sent(detail: impl Into<String>) -> Self {
        Self::NeverSent {
            detail: detail.into(),
        }
    }

    /// Constructs an `Unknown` delivery error.
    #[must_use]
    pub fn unknown(detail: impl Into<String>) -> Self {
        Self::Unknown {
            detail: detail.into(),
        }
    }
}

/// Raw authenticated request transport used by `send` and `pull`.
pub trait Transport {
    /// Sends immutable request bytes to a sync route and returns the raw response bytes.
    ///
    /// # Errors
    ///
    /// Returns [`DeliveryError::NeverSent`] if no bytes left the host, or
    /// [`DeliveryError::Unknown`] if the server may have received the request.
    fn request(&self, route: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError>;
}

/// Summary of the local core's queue and sync progress.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostStatus {
    /// Number of operations currently waiting to be sent.
    pub waiting_count: usize,
    /// Number of operations whose delivery outcome is unknown.
    pub sending_count: usize,
    /// Number of accepted operations waiting for the next pull to retire them.
    pub accepted_count: usize,
    /// Number of refused operations kept for inspection.
    pub refused_count: usize,
    /// Number of operations blocked behind a refused dependency.
    pub blocked_count: usize,
    /// Monotonic local change sequence number.
    pub change_seq: u64,
    /// Whether at least one complete pull has been installed.
    pub last_pull_complete: bool,
}

/// Host port exposing typed reads, submissions, change sequence, and status.
pub trait Host {
    /// Executes a catalog-validated typed read.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if the query fails validation or storage fails.
    fn read(&self, query: Read) -> Result<Vec<Row>, SyncError>;

    /// Commits a local operation atomically with its visible row updates.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if validation or the local commit fails.
    fn submit(&mut self, op: Operation) -> Result<Receipt, SyncError>;

    /// Returns the latest monotonic local change sequence number.
    fn change_seq(&self) -> u64;

    /// Returns recorded change events strictly after `seq`.
    fn changes_since(&self, seq: u64) -> Vec<ChangeEvent>;

    /// Returns the current queue and sync status summary.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if reading persisted state fails.
    fn status(&self) -> Result<HostStatus, SyncError>;

    /// Lists persisted operations in local queue order.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError`] if reading persisted operations fails.
    fn list_operations(&self) -> Result<Vec<OperationRecord>, SyncError>;
}

/// Authentication state reported by the host session port.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum SessionState {
    /// No authenticated person is active.
    SignedOut,
    /// A session refresh is in progress.
    Refreshing,
    /// Session is verified online for this person.
    Online {
        /// Authenticated person identifier.
        person_id: Uuid,
    },
    /// Offline, with a previously verified person identity.
    OfflineKnownPerson {
        /// Known person identifier.
        person_id: Uuid,
    },
    /// Server explicitly rejected the session; the profile must lock.
    Rejected,
}

/// Errors returned while refreshing a host session.
#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum SessionError {
    /// The server rejected the session credentials.
    #[error("session rejected: {detail}")]
    Rejected {
        /// Machine-readable rejection reason.
        detail: String,
    },
    /// Network or upstream unavailability prevented refreshing the session.
    #[error("session refresh unavailable: {detail}")]
    Unavailable {
        /// Diagnostic detail without credentials.
        detail: String,
    },
}

/// Per-person authenticated session port.
pub trait Session {
    /// Returns the current session state.
    fn state(&self) -> SessionState;

    /// Returns the active person identifier, if known.
    fn person_id(&self) -> Option<Uuid>;

    /// Refreshes the session against the server.
    ///
    /// # Errors
    ///
    /// Returns [`SessionError::Rejected`] when the server revokes access or
    /// [`SessionError::Unavailable`] when offline.
    fn refresh(&mut self) -> Result<SessionState, SessionError>;

    /// Executes an authenticated sync request for the active person.
    ///
    /// # Errors
    ///
    /// Returns [`DeliveryError`] indicating whether the request left the host.
    fn request(&self, route: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError>;
}

/// Adapter exposing any [`Session`] implementation as a [`Transport`].
pub struct SessionTransport<'session, S: Session + ?Sized> {
    session: &'session S,
}

impl<'session, S: Session + ?Sized> SessionTransport<'session, S> {
    /// Wraps a [`Session`] reference as a [`Transport`].
    #[must_use]
    pub const fn new(session: &'session S) -> Self {
        Self { session }
    }
}

impl<S: Session + ?Sized> Transport for SessionTransport<'_, S> {
    fn request(&self, route: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        self.session.request(route, bytes)
    }
}

/// Errors returned by filesystem, profile, and local data engine ports.
#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum PortError {
    /// The requested profile directory is already locked by another owner.
    #[error("profile already locked for project {project_id} and person {person_id}")]
    AlreadyLocked {
        /// Project identifier.
        project_id: String,
        /// Person identifier.
        person_id: Uuid,
    },
    /// The requested profile or handle is not currently open.
    #[error("resource not found: {detail}")]
    NotFound {
        /// Missing resource description.
        detail: String,
    },
    /// Published file content failed integrity verification.
    #[error("file digest mismatch: expected {expected}, got {actual}")]
    DigestMismatch {
        /// Expected hex digest.
        expected: String,
        /// Observed hex digest.
        actual: String,
    },
    /// General port I/O or availability error.
    #[error("port error: {detail}")]
    Unavailable {
        /// Error detail.
        detail: String,
    },
}

/// Exclusive per-project, per-person profile folder handle.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileLocation {
    /// Remote project identifier.
    pub project_id: String,
    /// Authenticated person identifier.
    pub person_id: Uuid,
    /// Exclusive local profile directory path.
    pub root_dir: PathBuf,
}

/// Profile port owning exclusive per-project, per-person local directories.
pub trait Profile {
    /// Opens and exclusively locks the profile directory for `(project_id, person_id)`.
    ///
    /// # Errors
    ///
    /// Returns [`PortError::AlreadyLocked`] if another process or handle holds the lock.
    fn open_exclusive(
        &mut self,
        project_id: &str,
        person_id: Uuid,
    ) -> Result<ProfileLocation, PortError>;

    /// Releases the exclusive lock on an open profile directory.
    ///
    /// # Errors
    ///
    /// Returns [`PortError::NotFound`] if the profile is not open.
    fn close(&mut self, location: &ProfileLocation) -> Result<(), PortError>;

    /// Deletes a closed profile directory and all local workspace data inside it.
    ///
    /// # Errors
    ///
    /// Returns [`PortError`] if the profile cannot be deleted.
    fn delete(&mut self, location: &ProfileLocation) -> Result<(), PortError>;
}

/// Verified immutable local file published under a permanent reference.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompleteFileRef {
    /// Stable file identifier.
    pub file_id: Uuid,
    /// Hex-encoded SHA-256 digest verified before publication.
    pub digest_sha256: String,
    /// Exact verified byte length.
    pub byte_len: u64,
    /// Relative path inside the private profile folder.
    pub relative_path: String,
}

/// Files port publishing verified immutable local files and reporting free space.
pub trait Files {
    /// Verifies and atomically publishes a complete file under a permanent reference.
    ///
    /// # Errors
    ///
    /// Returns [`PortError::DigestMismatch`] or [`PortError::Unavailable`] on failure.
    fn publish_complete(
        &mut self,
        file_id: Uuid,
        bytes: &[u8],
        expected_digest_sha256: &str,
    ) -> Result<CompleteFileRef, PortError>;

    /// Looks up a previously published complete file by ID.
    ///
    /// # Errors
    ///
    /// Returns [`PortError`] if the store cannot be inspected.
    fn locate_complete(&self, file_id: Uuid) -> Result<Option<CompleteFileRef>, PortError>;

    /// Reports available local disk space in bytes.
    ///
    /// # Errors
    ///
    /// Returns [`PortError`] if free space cannot be determined.
    fn free_space_bytes(&self) -> Result<u64, PortError>;
}

/// Host lifecycle signals delivered to the sync core.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SignalKind {
    /// Application startup.
    #[serde(rename = "start")]
    Start,
    /// Main window returned to the foreground.
    #[serde(rename = "foreground")]
    Foreground,
    /// Machine resumed from sleep or suspend.
    #[serde(rename = "wake")]
    Wake,
    /// Network connectivity changed.
    #[serde(rename = "network")]
    Network,
    /// Application is preparing to close.
    #[serde(rename = "beforeClose")]
    BeforeClose,
    /// Application is preparing to apply an update.
    #[serde(rename = "beforeUpdate")]
    BeforeUpdate,
}

/// Lifecycle signals port supplying ordered host events to the core.
pub trait Signals {
    /// Returns the next pending lifecycle signal, if any.
    fn next_signal(&mut self) -> Option<SignalKind>;

    /// Drains all currently pending lifecycle signals in order.
    fn drain_signals(&mut self) -> Vec<SignalKind> {
        let mut drained = Vec::new();
        while let Some(signal) = self.next_signal() {
            drained.push(signal);
        }
        drained
    }
}

/// Observes all pending signals from a [`Signals`] port in exact delivery order.
pub fn observe_signals(signals: &mut dyn Signals) -> Vec<SignalKind> {
    signals.drain_signals()
}

/// Controllable [`Signals`] double that injects ordered events and records observed kinds.
#[derive(Debug, Default, Clone)]
pub struct SignalControl {
    pending: VecDeque<SignalKind>,
    observed: Vec<SignalKind>,
}

impl SignalControl {
    /// Creates an empty signal controller.
    #[must_use]
    pub const fn new() -> Self {
        Self {
            pending: VecDeque::new(),
            observed: Vec::new(),
        }
    }

    /// Creates a signal controller pre-loaded with an ordered list of events.
    #[must_use]
    pub fn from_events(events: impl IntoIterator<Item = SignalKind>) -> Self {
        Self {
            pending: events.into_iter().collect(),
            observed: Vec::new(),
        }
    }

    /// Enqueues additional lifecycle events in order.
    pub fn inject(&mut self, events: impl IntoIterator<Item = SignalKind>) {
        self.pending.extend(events);
    }

    /// Returns all lifecycle signals observed through the [`Signals`] port so far.
    #[must_use]
    pub fn observed(&self) -> &[SignalKind] {
        &self.observed
    }
}

impl Signals for SignalControl {
    fn next_signal(&mut self) -> Option<SignalKind> {
        let signal = self.pending.pop_front()?;
        self.observed.push(signal);
        Some(signal)
    }
}

/// Handle to a completed local analytical file import.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportHandle {
    /// Unique identifier for the import job.
    pub import_id: Uuid,
    /// Published output file reference.
    pub output_file: CompleteFileRef,
}

/// Handle to an open analytical query scoped to approved complete files.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryHandle {
    /// Unique identifier for the query handle.
    pub query_id: Uuid,
    /// Complete local files permitted for this query.
    pub allowed_files: Vec<CompleteFileRef>,
}

/// Local analytical engine port owning file import and query handles.
pub trait LocalDataEngine {
    /// Imports a local source handle into a complete local analytical file.
    ///
    /// # Errors
    ///
    /// Returns [`PortError`] if the import fails.
    fn import_file(
        &mut self,
        file_id: Uuid,
        source_handle: &str,
    ) -> Result<ImportHandle, PortError>;

    /// Opens a query handle restricted to the given complete files.
    ///
    /// # Errors
    ///
    /// Returns [`PortError`] if the query cannot be opened.
    fn open_query(&mut self, allowed_files: &[CompleteFileRef]) -> Result<QueryHandle, PortError>;

    /// Closes an open query handle.
    ///
    /// # Errors
    ///
    /// Returns [`PortError::NotFound`] if the handle is not open.
    fn close_query(&mut self, handle: &QueryHandle) -> Result<(), PortError>;
}

/// In-memory [`Session`] double for tests and unused host environments.
#[derive(Debug, Clone)]
pub struct StubSession {
    state: SessionState,
}

impl StubSession {
    /// Creates an online stub session for `person_id`.
    #[must_use]
    pub const fn online(person_id: Uuid) -> Self {
        Self {
            state: SessionState::Online { person_id },
        }
    }

    /// Creates an offline stub session for a previously verified `person_id`.
    #[must_use]
    pub const fn offline_known_person(person_id: Uuid) -> Self {
        Self {
            state: SessionState::OfflineKnownPerson { person_id },
        }
    }

    /// Creates a signed-out stub session.
    #[must_use]
    pub const fn signed_out() -> Self {
        Self {
            state: SessionState::SignedOut,
        }
    }
}

impl Session for StubSession {
    fn state(&self) -> SessionState {
        self.state
    }

    fn person_id(&self) -> Option<Uuid> {
        match self.state {
            SessionState::Online { person_id } | SessionState::OfflineKnownPerson { person_id } => {
                Some(person_id)
            }
            SessionState::SignedOut | SessionState::Refreshing | SessionState::Rejected => None,
        }
    }

    fn refresh(&mut self) -> Result<SessionState, SessionError> {
        match self.state {
            SessionState::Rejected => Err(SessionError::Rejected {
                detail: "stub session rejected".to_owned(),
            }),
            SessionState::SignedOut
            | SessionState::Refreshing
            | SessionState::Online { .. }
            | SessionState::OfflineKnownPerson { .. } => Ok(self.state),
        }
    }

    fn request(&self, _route: Route, _bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        Err(DeliveryError::never_sent("stub session has no upstream"))
    }
}

/// In-memory [`Profile`] double enforcing exclusive profile locking.
#[derive(Debug, Default, Clone)]
pub struct StubProfile {
    base_dir: PathBuf,
    locked: BTreeSet<(String, Uuid)>,
    existing: BTreeSet<(String, Uuid)>,
}

impl StubProfile {
    /// Creates a stub profile manager rooted under `base_dir`.
    #[must_use]
    pub fn new(base_dir: impl Into<PathBuf>) -> Self {
        Self {
            base_dir: base_dir.into(),
            locked: BTreeSet::new(),
            existing: BTreeSet::new(),
        }
    }
}

impl Profile for StubProfile {
    fn open_exclusive(
        &mut self,
        project_id: &str,
        person_id: Uuid,
    ) -> Result<ProfileLocation, PortError> {
        let key = (project_id.to_owned(), person_id);
        if !self.locked.insert(key.clone()) {
            return Err(PortError::AlreadyLocked {
                project_id: project_id.to_owned(),
                person_id,
            });
        }
        self.existing.insert(key);
        let root_dir = self.base_dir.join(project_id).join(person_id.to_string());
        Ok(ProfileLocation {
            project_id: project_id.to_owned(),
            person_id,
            root_dir,
        })
    }

    fn close(&mut self, location: &ProfileLocation) -> Result<(), PortError> {
        let key = (location.project_id.clone(), location.person_id);
        if !self.locked.remove(&key) {
            return Err(PortError::NotFound {
                detail: format!(
                    "profile not open: {}/{}",
                    location.project_id, location.person_id
                ),
            });
        }
        Ok(())
    }

    fn delete(&mut self, location: &ProfileLocation) -> Result<(), PortError> {
        let key = (location.project_id.clone(), location.person_id);
        if self.locked.contains(&key) {
            return Err(PortError::AlreadyLocked {
                project_id: location.project_id.clone(),
                person_id: location.person_id,
            });
        }
        if !self.existing.remove(&key) {
            return Err(PortError::NotFound {
                detail: format!(
                    "profile does not exist: {}/{}",
                    location.project_id, location.person_id
                ),
            });
        }
        Ok(())
    }
}

/// In-memory [`Files`] double for tests and unused host environments.
#[derive(Debug, Default, Clone)]
pub struct StubFiles {
    files: BTreeMap<Uuid, CompleteFileRef>,
    free_space: u64,
}

impl StubFiles {
    /// Creates a stub file store reporting `free_space` bytes available.
    #[must_use]
    pub const fn new(free_space: u64) -> Self {
        Self {
            files: BTreeMap::new(),
            free_space,
        }
    }
}

impl Files for StubFiles {
    fn publish_complete(
        &mut self,
        file_id: Uuid,
        bytes: &[u8],
        expected_digest_sha256: &str,
    ) -> Result<CompleteFileRef, PortError> {
        let byte_len = u64::try_from(bytes.len()).map_err(|_| PortError::Unavailable {
            detail: "file size exceeds u64".to_owned(),
        })?;
        let file_ref = CompleteFileRef {
            file_id,
            digest_sha256: expected_digest_sha256.to_owned(),
            byte_len,
            relative_path: format!("files/{file_id}"),
        };
        self.files.insert(file_id, file_ref.clone());
        Ok(file_ref)
    }

    fn locate_complete(&self, file_id: Uuid) -> Result<Option<CompleteFileRef>, PortError> {
        Ok(self.files.get(&file_id).cloned())
    }

    fn free_space_bytes(&self) -> Result<u64, PortError> {
        Ok(self.free_space)
    }
}

/// In-memory [`LocalDataEngine`] double tracking open query handles.
#[derive(Debug, Default, Clone)]
pub struct StubLocalDataEngine {
    open_queries: BTreeSet<Uuid>,
}

impl StubLocalDataEngine {
    /// Creates an empty stub local data engine.
    #[must_use]
    pub const fn new() -> Self {
        Self {
            open_queries: BTreeSet::new(),
        }
    }
}

impl LocalDataEngine for StubLocalDataEngine {
    fn import_file(
        &mut self,
        file_id: Uuid,
        source_handle: &str,
    ) -> Result<ImportHandle, PortError> {
        if source_handle.trim().is_empty() {
            return Err(PortError::NotFound {
                detail: "source handle must be non-empty".to_owned(),
            });
        }
        Ok(ImportHandle {
            import_id: Uuid::new_v4(),
            output_file: CompleteFileRef {
                file_id,
                digest_sha256: format!("stub-{file_id}"),
                byte_len: 0,
                relative_path: format!("imports/{file_id}.parquet"),
            },
        })
    }

    fn open_query(&mut self, allowed_files: &[CompleteFileRef]) -> Result<QueryHandle, PortError> {
        let query_id = Uuid::new_v4();
        self.open_queries.insert(query_id);
        Ok(QueryHandle {
            query_id,
            allowed_files: allowed_files.to_vec(),
        })
    }

    fn close_query(&mut self, handle: &QueryHandle) -> Result<(), PortError> {
        if !self.open_queries.remove(&handle.query_id) {
            return Err(PortError::NotFound {
                detail: format!("query handle not open: {}", handle.query_id),
            });
        }
        Ok(())
    }
}

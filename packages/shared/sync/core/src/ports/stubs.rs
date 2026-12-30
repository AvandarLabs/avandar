//! In-memory doubles for the core host ports.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;

use uuid::Uuid;

use super::{
    CompleteFileRef, DeliveryError, Files, ImportHandle, LocalDataEngine, PortError, Profile,
    ProfileLocation, QueryHandle, Route, Session, SessionError, SessionState,
};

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

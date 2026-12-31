// This module is embedded only in a staged WebDriver build. An isolated macOS
// home has no default Keychain, so that build keeps its credential here.
mod file_session_store {
    use crate::session::{SessionError, SessionStore, StoredSession};
    use std::fs;
    use std::io::ErrorKind;
    use std::path::{Path, PathBuf};

    // The release guard refuses a binary that contains this text.
    const HEADER: &str = "avandar-driver: file credential store\n";

    /// Credential file in one driver run's own folder. It survives an app
    /// restart and disappears with the run.
    pub struct FileSessionStore {
        path: PathBuf,
    }

    impl FileSessionStore {
        pub fn in_run_folder(home: &Path) -> Self {
            Self {
                path: home.join("driver-session"),
            }
        }
    }

    impl SessionStore for FileSessionStore {
        fn load(&self) -> Result<Option<StoredSession>, SessionError> {
            match fs::read(&self.path) {
                Ok(bytes) => Ok(bytes
                    .strip_prefix(HEADER.as_bytes())
                    .and_then(StoredSession::from_entry)),
                Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
                Err(_) => Err(SessionError::StoreUnavailable),
            }
        }

        fn save(&self, session: &StoredSession) -> Result<(), SessionError> {
            let bytes = [HEADER.as_bytes(), &session.to_entry()].concat();
            let pending = self.path.with_extension("pending");
            fs::write(&pending, bytes)
                .and_then(|()| fs::rename(&pending, &self.path))
                .map_err(|_| SessionError::StoreUnavailable)
        }

        fn clear(&self) -> Result<(), SessionError> {
            match fs::remove_file(&self.path) {
                Err(error) if error.kind() != ErrorKind::NotFound => {
                    Err(SessionError::StoreUnavailable)
                }
                _ => Ok(()),
            }
        }
    }
}

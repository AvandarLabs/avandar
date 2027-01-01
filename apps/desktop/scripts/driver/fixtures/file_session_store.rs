// This module is embedded only in a staged WebDriver build. An isolated macOS
// home has no default Keychain, so that build keeps its credentials here.
mod file_session_store {
    use crate::session::{LoginAttempt, SessionError, SessionStore, StoredSession};
    use std::fs;
    use std::io::ErrorKind;
    use std::path::{Path, PathBuf};

    // The release guard refuses a binary that contains this text.
    const HEADER: &str = "avandar-driver: file credential store\n";

    /// Credential files in one driver run's own folder. They survive an app
    /// restart and disappear with the run.
    pub struct FileSessionStore {
        session: PathBuf,
        attempt: PathBuf,
    }

    impl FileSessionStore {
        pub fn in_run_folder(home: &Path) -> Self {
            Self {
                session: home.join("driver-session"),
                attempt: home.join("driver-sign-in"),
            }
        }
    }

    impl SessionStore for FileSessionStore {
        fn load(&self) -> Result<Option<StoredSession>, SessionError> {
            let entry = read(&self.session)?;
            Ok(entry.as_deref().and_then(StoredSession::from_entry))
        }

        fn save(&self, session: &StoredSession) -> Result<(), SessionError> {
            write(&self.session, &session.to_entry())
        }

        fn clear(&self) -> Result<(), SessionError> {
            remove(&self.session)
        }

        fn load_attempt(&self) -> Result<Option<LoginAttempt>, SessionError> {
            let entry = read(&self.attempt)?;
            Ok(entry.as_deref().and_then(LoginAttempt::from_entry))
        }

        fn save_attempt(&self, attempt: &LoginAttempt) -> Result<(), SessionError> {
            write(&self.attempt, &attempt.to_entry())
        }

        fn clear_attempt(&self) -> Result<(), SessionError> {
            remove(&self.attempt)
        }
    }

    /// Reads one entry. A file without the header holds none.
    fn read(path: &Path) -> Result<Option<Vec<u8>>, SessionError> {
        match fs::read(path) {
            Ok(bytes) => Ok(bytes.strip_prefix(HEADER.as_bytes()).map(<[u8]>::to_vec)),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
            Err(_) => Err(SessionError::StoreUnavailable),
        }
    }

    fn write(path: &Path, entry: &[u8]) -> Result<(), SessionError> {
        let pending = path.with_extension("pending");
        fs::write(&pending, [HEADER.as_bytes(), entry].concat())
            .and_then(|()| fs::rename(&pending, path))
            .map_err(|_| SessionError::StoreUnavailable)
    }

    fn remove(path: &Path) -> Result<(), SessionError> {
        match fs::remove_file(path) {
            Err(error) if error.kind() != ErrorKind::NotFound => {
                Err(SessionError::StoreUnavailable)
            }
            _ => Ok(()),
        }
    }
}

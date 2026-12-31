//! The file that remembers a sign-out until the stored session is gone.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use crate::host::HostError;
use crate::profile::{
    checked_metadata, ensure_private_directory, storage_error, sync_directory, write_marker,
};

const FILE_NAME: &str = ".signed-out";

/// What is known about the file without asking the disk.
#[derive(Clone, Copy, Eq, PartialEq)]
enum LastSeen {
    Unknown,
    Missing,
    /// The file is there, and a crash cannot take it away.
    Safe,
}

/// An empty private file beside the project folders. It does not say who
/// signed out. Every method can wait for the disk.
pub(super) struct SignOutRecord {
    folder: Result<PathBuf, HostError>,
    last_seen: LastSeen,
}

impl SignOutRecord {
    /// Names the file in the parent of every person's local storage. Nothing is
    /// read yet.
    pub(super) const fn new(folder: Result<PathBuf, HostError>) -> Self {
        Self {
            folder,
            last_seen: LastSeen::Unknown,
        }
    }

    /// # Errors
    /// Returns a failure when nobody can tell, also when something else has
    /// the name of the file.
    pub(super) fn exists(&mut self) -> Result<bool, HostError> {
        self.last_seen = LastSeen::Unknown;
        match checked_metadata(&self.folder()?.join(FILE_NAME))? {
            Some(metadata) if metadata.is_file() => Ok(true),
            Some(_) => Err(HostError::invalid_payload()),
            None => {
                self.last_seen = LastSeen::Missing;
                Ok(false)
            }
        }
    }

    /// Returns when the file is safe from a crash.
    pub(super) fn write(&mut self) -> Result<(), HostError> {
        if self.last_seen == LastSeen::Safe {
            return Ok(());
        }
        self.last_seen = LastSeen::Unknown;
        let folder = self.folder()?;
        // Making a folder private can start another program, which takes long.
        if checked_metadata(folder)?.is_none() {
            ensure_private_directory(folder)?;
        }
        write_marker(&folder.join(FILE_NAME), folder)?;
        self.last_seen = LastSeen::Safe;
        Ok(())
    }

    /// Removing a missing file succeeds.
    pub(super) fn remove(&mut self) -> Result<(), HostError> {
        // Otherwise every saved renewal would have to ask the disk.
        if self.last_seen == LastSeen::Missing {
            return Ok(());
        }
        self.last_seen = LastSeen::Unknown;
        let folder = self.folder()?;
        match fs::remove_file(folder.join(FILE_NAME)) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => {
                return Err(storage_error(error));
            }
            // An earlier removal may not have reached the disk.
            Ok(()) | Err(_) => sync_directory(folder)?,
        }
        self.last_seen = LastSeen::Missing;
        Ok(())
    }

    fn folder(&self) -> Result<&Path, HostError> {
        self.folder.as_deref().map_err(Clone::clone)
    }
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;

    fn profiles() -> (TempDir, PathBuf) {
        let folder = TempDir::new().expect("folder");
        let path = folder.path().canonicalize().expect("path").join("profiles");
        (folder, path)
    }

    #[test]
    fn a_record_that_is_safe_costs_no_second_write() {
        let (_folder, profiles) = profiles();
        let file = profiles.join(FILE_NAME);
        let mut record = SignOutRecord::new(Ok(profiles));
        record.write().expect("the first write");
        assert!(file.is_file());
        fs::remove_file(&file).expect("the record");
        record.write().expect("nothing to write");
        assert!(!file.exists());

        record.remove().expect("removed record");
        record.write().expect("another sign-out");
        assert!(file.is_file());
    }

    #[cfg(unix)]
    #[test]
    fn a_folder_that_exists_is_not_prepared_again() {
        use std::os::unix::fs::PermissionsExt;

        let (_folder, profiles) = profiles();
        fs::create_dir(&profiles).expect("profiles");
        let mode = |mode| fs::Permissions::from_mode(mode);
        fs::set_permissions(&profiles, mode(0o750)).expect("other permissions");
        SignOutRecord::new(Ok(profiles.clone()))
            .write()
            .expect("the record");
        let is_mode = |path: &Path| {
            let permissions = fs::metadata(path).expect("metadata").permissions();
            permissions.mode() & 0o777
        };
        assert_eq!(is_mode(&profiles), 0o750);
        assert_eq!(is_mode(&profiles.join(FILE_NAME)), 0o600);
    }
}

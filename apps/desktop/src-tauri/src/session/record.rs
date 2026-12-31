//! The file that remembers a sign-out until the stored session is gone.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use crate::host::HostError;
use crate::profile::{
    checked_metadata, ensure_private_directory, storage_error, sync_directory, write_marker,
};

const FILE_NAME: &str = ".signed-out";

/// An empty private file beside the project folders. It does not say who
/// signed out. Every method can wait for the disk.
pub(super) struct SignOutRecord {
    folder: Result<PathBuf, HostError>,
    /// Whether the file can be there. Without it, every saved renewal would
    /// have to ask the disk.
    may_exist: bool,
}

impl SignOutRecord {
    /// Names the file in the parent of every person's local storage. Nothing is
    /// read yet.
    pub(super) const fn new(folder: Result<PathBuf, HostError>) -> Self {
        Self {
            folder,
            may_exist: true,
        }
    }

    /// # Errors
    /// Returns a failure when nobody can tell, also when something else has
    /// the name of the file.
    pub(super) fn exists(&mut self) -> Result<bool, HostError> {
        self.may_exist = match checked_metadata(&self.folder()?.join(FILE_NAME))? {
            Some(metadata) if metadata.is_file() => true,
            Some(_) => return Err(HostError::invalid_payload()),
            None => false,
        };
        Ok(self.may_exist)
    }

    /// Returns when the file is safe from a crash.
    pub(super) fn write(&mut self) -> Result<(), HostError> {
        self.may_exist = true;
        let folder = self.folder()?;
        ensure_private_directory(folder)?;
        write_marker(&folder.join(FILE_NAME), folder)
    }

    /// Removing a missing file succeeds.
    pub(super) fn remove(&mut self) -> Result<(), HostError> {
        if !self.may_exist {
            return Ok(());
        }
        let folder = self.folder()?;
        match fs::remove_file(folder.join(FILE_NAME)) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => {
                return Err(storage_error(error));
            }
            // An earlier removal may not have reached the disk.
            Ok(()) | Err(_) => sync_directory(folder)?,
        }
        self.may_exist = false;
        Ok(())
    }

    fn folder(&self) -> Result<&Path, HostError> {
        self.folder.as_deref().map_err(Clone::clone)
    }
}

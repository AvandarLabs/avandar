//! Completes interrupted profile removals while ownership is retained.

use std::fs;
use std::path::Path;

use same_file::Handle;

use super::{checked_metadata, storage_error, sync_directory, validate_path};
use crate::host::{HostError, HostErrorCode};

pub(super) fn has_deletion_marker(marker: &Path) -> Result<bool, HostError> {
    match checked_metadata(marker)? {
        Some(metadata) if !metadata.is_file() || metadata.len() != 0 => {
            Err(HostError::invalid_payload())
        }
        Some(_) => Ok(true),
        None => Ok(false),
    }
}

pub(super) fn finish_deletion(
    root: &Path,
    marker: &Path,
    parent: &Path,
    deletion_target: Option<Handle>,
    verify_ownership: impl FnOnce() -> Result<(), HostError>,
) -> Result<(), HostError> {
    if !has_deletion_marker(marker)? {
        return Err(HostError::invalid_payload());
    }
    // An absent target permits only marker cleanup, even if a new directory now
    // exists.
    if let Some(expected) = deletion_target {
        validate_path(root)?;
        let current = checked_metadata(root)?
            .map(|_| Handle::from_path(root))
            .transpose()
            .map_err(storage_error)?;
        verify_ownership()?;
        if current.as_ref() != Some(&expected) {
            return Err(HostError::simple(HostErrorCode::ProfileLeaseLost, false));
        }
        drop(current);
        drop(expected);
        fs::remove_dir_all(root).map_err(storage_error)?;
        sync_directory(parent)?;
    }
    fs::remove_file(marker).map_err(storage_error)?;
    sync_directory(parent)
}

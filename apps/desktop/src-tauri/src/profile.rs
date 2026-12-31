//! Native, per-person storage ownership and interrupted-removal recovery.

use std::fs::File;
use std::io;
use std::path::{Path, PathBuf};

use fs2::FileExt;
use same_file::Handle;
use tauri::Manager;
use uuid::Uuid;

use crate::host::{HostError, HostErrorCode};

#[cfg(unix)]
pub(crate) use filesystem::open_directory;
pub(crate) use filesystem::{
    checked_metadata, file_identity, open_existing_private_file, private_file, sync_directory,
    validate_path,
};
use filesystem::{ensure_private_directory, exclude_from_backups};
use recovery::{finish_deletion, has_deletion_marker};

mod filesystem;
mod recovery;

#[cfg(all(test, unix))]
mod recovery_tests;
#[cfg(any(windows, test))]
mod windows;

/// Opens the local storage belonging to a verified project and person.
pub struct Profile;

/// Native profile parent retained by startup for later authenticated storage.
/// Resolving this path does not create directories or open a person's profile.
pub struct ProfileRoot {
    path: Result<PathBuf, HostError>,
}

impl ProfileRoot {
    /// Resolves the configured application's profile parent beneath OS local
    /// app data.
    /// Startup retains resolution failures for the storage owner to report
    /// later.
    #[must_use]
    pub fn from_app<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Self {
        Self {
            path: app
                .path()
                .local_data_dir()
                .map(|local_data| Profile::app_root(&local_data, app.config()))
                .map_err(|_| HostError::simple(HostErrorCode::StorageUnavailable, true)),
        }
    }

    /// Native-only root to pass to `Profile::open` after identity verification.
    ///
    /// # Errors
    /// Returns a typed storage error when the OS local data directory is
    /// unavailable.
    pub fn path(&self) -> Result<&Path, HostError> {
        self.path.as_deref().map_err(Clone::clone)
    }
}

/// Exclusive lifetime of one person's local storage.
///
/// Native storage services must drop their open files before consuming the
/// lease.
/// Paths are deliberately excluded from Debug and all IPC errors.
pub struct Lease {
    root: PathBuf,
    project_root: PathBuf,
    marker: PathBuf,
    lock_path: PathBuf,
    lock: ProfileLock,
    root_identity: Option<Handle>,
    #[cfg(unix)]
    directory_lock: ProfileLock,
    #[cfg(unix)]
    _control_lock: ProfileLock,
}

struct ProfileLock(File);

impl ProfileLock {
    fn identity(&self) -> Result<Handle, HostError> {
        file_identity(&self.0)
    }

    fn ensure_owned(&self, path: &Path) -> Result<(), HostError> {
        let matches = || -> Result<bool, HostError> {
            validate_path(path)?;
            Ok(self.identity()? == Handle::from_path(path).map_err(storage_error)?)
        };
        if matches().unwrap_or(false) {
            Ok(())
        } else {
            Err(HostError::simple(HostErrorCode::ProfileLeaseLost, false))
        }
    }
}

impl Drop for ProfileLock {
    fn drop(&mut self) {
        // Explicit unlock also releases ownership during an unrelated child
        // fork.
        let _ = FileExt::unlock(&self.0);
    }
}

fn acquire_lock(file: File) -> Result<ProfileLock, HostError> {
    FileExt::try_lock_exclusive(&file).map_err(|error| {
        if error.raw_os_error() == fs2::lock_contended_error().raw_os_error() {
            HostError::simple(HostErrorCode::ProfileInUse, true)
        } else {
            storage_error(error)
        }
    })?;
    Ok(ProfileLock(file))
}

#[cfg(unix)]
fn lock_directory(path: &Path) -> Result<ProfileLock, HostError> {
    acquire_lock(open_directory(path)?)
}

impl Profile {
    /// Selects the profile parent under the configured app-local identity.
    /// Storage fixtures may supply their own local-data base without opening a
    /// profile.
    #[must_use]
    pub fn app_root(local_data: &Path, config: &tauri::Config) -> PathBuf {
        let root = local_data.join(&config.identifier);
        // Spotlight excludes descendants of a .noindex directory. A marker file
        // inside an ordinary subdirectory does not provide that exclusion.
        #[cfg(target_os = "macos")]
        let root = root.join("profiles.noindex");
        root
    }

    /// Opens storage after taking its process lock and finishing any pending
    /// removal.
    /// Only validated UUIDs can select a project or person directory.
    ///
    /// # Errors
    /// Returns typed contention, storage, space, or invalid-path errors.
    pub fn open(root: &Path, project: Uuid, person: Uuid) -> Result<Lease, HostError> {
        Self::open_with_recovery(root, project, person, || {}, || {})
    }

    fn open_with_recovery(
        root: &Path,
        project: Uuid,
        person: Uuid,
        after_marker_validated: impl FnOnce(),
        after_identity_captured: impl FnOnce(),
    ) -> Result<Lease, HostError> {
        if project.is_nil() || person.is_nil() {
            return Err(HostError::invalid_payload());
        }
        ensure_private_directory(root)?;
        let project_root = root.join(project.to_string());
        ensure_private_directory(&project_root)?;
        let lock_path = project_root.join(format!(".{person}.lock"));
        let lock = acquire_lock(private_file(&lock_path, false)?)?;
        let profile_root = project_root.join(person.to_string());
        let marker = project_root.join(format!(".{person}.delete"));
        let observed_root = checked_metadata(&profile_root)?;
        #[cfg(unix)]
        let mut directory_lock = observed_root
            .map(|_| lock_directory(&profile_root))
            .transpose()?;
        let pending_deletion = has_deletion_marker(&marker)?;
        if pending_deletion {
            after_marker_validated();
        }
        // Unix allows both unlinking a locked file and moving a locked data
        // directory.
        // This private sibling stays in place across deletion and recreation.
        // Every
        // opener must own it from target verification through release of the
        // lease.
        #[cfg(unix)]
        let control_lock = {
            let control = project_root.join(format!(".{person}.control"));
            ensure_private_directory(&control)?;
            lock.ensure_owned(&lock_path)?;
            lock_directory(&control)?
        };
        if pending_deletion {
            #[cfg(unix)]
            let deletion_target = directory_lock
                .as_ref()
                .map(ProfileLock::identity)
                .transpose()?;
            #[cfg(windows)]
            let deletion_target = observed_root
                .map(|_| Handle::from_path(&profile_root))
                .transpose()
                .map_err(storage_error)?;
            finish_deletion(
                &profile_root,
                &marker,
                &project_root,
                deletion_target,
                || {
                    after_identity_captured();
                    lock.ensure_owned(&lock_path)
                },
            )?;
            #[cfg(unix)]
            drop(directory_lock.take());
        }
        ensure_private_directory(&profile_root)?;
        #[cfg(unix)]
        let directory_lock = match directory_lock {
            Some(lock) => lock,
            None => lock_directory(&profile_root)?,
        };
        ensure_private_directory(&profile_root.join("workspaces"))?;
        exclude_from_backups(&profile_root)?;
        let root_identity = Handle::from_path(&profile_root).map_err(storage_error)?;
        Ok(Lease {
            root: profile_root,
            project_root,
            marker,
            lock_path,
            lock,
            root_identity: Some(root_identity),
            #[cfg(unix)]
            directory_lock,
            #[cfg(unix)]
            _control_lock: control_lock,
        })
    }
}

impl Lease {
    /// Native-only path for storage services. Never send this over IPC.
    #[must_use]
    pub fn root(&self) -> &Path {
        &self.root
    }

    /// Canonical account database location. The core owns its contents and
    /// schema.
    ///
    /// # Errors
    /// Returns an error if ownership was lost or the location is a link.
    pub fn account_path(&self) -> Result<PathBuf, HostError> {
        self.ensure_active()?;
        let path = self.root.join("account.sqlite");
        checked_metadata(&path)?;
        Ok(path)
    }

    /// Prepares a private workspace directory and returns its database
    /// location.
    ///
    /// # Errors
    /// Returns an error if ownership was lost, the id is invalid, or storage is
    /// unavailable.
    pub fn workspace_path(&self, workspace: Uuid) -> Result<PathBuf, HostError> {
        self.ensure_active()?;
        if workspace.is_nil() {
            return Err(HostError::invalid_payload());
        }
        let directory = self.root.join("workspaces").join(workspace.to_string());
        ensure_private_directory(&directory)?;
        let path = directory.join("data.sqlite");
        checked_metadata(&path)?;
        Ok(path)
    }

    /// Refuses operations if the locked file or profile directory was replaced.
    ///
    /// # Errors
    /// Returns non-retryable `ProfileLeaseLost` without changing any stored
    /// data.
    pub fn ensure_active(&self) -> Result<(), HostError> {
        self.lock.ensure_owned(&self.lock_path)?;
        let matches = || -> Result<bool, HostError> {
            validate_path(&self.root)?;
            #[cfg(unix)]
            if self.directory_lock.identity()?
                != Handle::from_path(&self.root).map_err(storage_error)?
            {
                return Ok(false);
            }
            Ok(self.root_identity.as_ref()
                == Some(&Handle::from_path(&self.root).map_err(storage_error)?))
        };
        if matches().unwrap_or(false) {
            Ok(())
        } else {
            Err(HostError::simple(HostErrorCode::ProfileLeaseLost, false))
        }
    }

    /// Releases storage ownership after its users have released their handles.
    pub fn close(self) {
        drop(self);
    }

    /// Durably records removal intent outside the profile before deleting any
    /// bytes.
    ///
    /// # Errors
    /// Returns an ownership or storage error. Interrupted deletion retains its
    /// marker.
    pub fn request_delete(mut self) -> Result<(), HostError> {
        self.ensure_active()?;
        let marker = private_file(&self.marker, false)?;
        marker.sync_all().map_err(storage_error)?;
        drop(marker);
        sync_directory(&self.project_root)?;
        let deletion_target = self.root_identity.take();
        finish_deletion(
            &self.root,
            &self.marker,
            &self.project_root,
            deletion_target,
            || self.lock.ensure_owned(&self.lock_path),
        )
    }
}

pub(crate) fn storage_error(error: io::Error) -> HostError {
    let no_space = error.kind() == io::ErrorKind::StorageFull
        || matches!(error.raw_os_error(), Some(28 | 112));
    drop(error);
    HostError::simple(
        if no_space {
            HostErrorCode::InsufficientSpace
        } else {
            HostErrorCode::StorageUnavailable
        },
        true,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_space_is_distinct_from_unavailable_storage_without_private_details() {
        let full = storage_error(io::Error::from(io::ErrorKind::StorageFull));
        let unavailable = storage_error(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "private location and identity",
        ));
        assert_eq!(full.code, HostErrorCode::InsufficientSpace);
        assert_eq!(unavailable.code, HostErrorCode::StorageUnavailable);
        assert!(full.details.is_empty() && unavailable.details.is_empty());
        assert!(
            !serde_json::to_string(&unavailable)
                .expect("safe error")
                .contains("private")
        );
    }
}

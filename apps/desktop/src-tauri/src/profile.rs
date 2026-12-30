//! Native, per-person storage ownership and interrupted-removal recovery.

use std::fs::{self, File};
use std::io;
use std::path::{Component, Path, PathBuf};

use fs2::FileExt;
use same_file::Handle;
use tauri::Manager;
use uuid::Uuid;

use crate::host::{HostError, HostErrorCode};

#[cfg(all(test, unix))]
mod recovery_tests;

/// Opens the local storage belonging to a verified project and person.
pub struct Profile;

/// Native application root retained by startup for later authenticated storage.
/// Resolving this path does not create directories or open a person's profile.
pub struct ProfileRoot {
    path: Result<PathBuf, HostError>,
}

impl ProfileRoot {
    /// Resolves the application's configured identity beneath OS local app data.
    /// Startup retains resolution failures for the storage owner to report later.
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
    /// Returns a typed storage error when the OS local data directory is unavailable.
    pub fn path(&self) -> Result<&Path, HostError> {
        self.path.as_deref().map_err(Clone::clone)
    }
}

/// Exclusive lifetime of one person's local storage.
///
/// Native storage services must drop their open files before consuming the lease.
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
        Handle::from_file(self.0.try_clone().map_err(storage_error)?).map_err(storage_error)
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
        // Explicit unlock also releases ownership during an unrelated child fork.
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
    use rustix::fs::{Mode, OFlags, open};
    validate_path(path)?;
    let file = File::from(
        open(
            path,
            OFlags::RDONLY | OFlags::DIRECTORY | OFlags::NOFOLLOW | OFlags::CLOEXEC,
            Mode::empty(),
        )
        .map_err(io::Error::from)
        .map_err(storage_error)?,
    );
    acquire_lock(file)
}

impl Profile {
    /// Matches Tauri's app-local directory for the effective runtime configuration.
    /// Storage fixtures may supply their own local-data base without opening a profile.
    #[must_use]
    pub fn app_root(local_data: &Path, config: &tauri::Config) -> PathBuf {
        local_data.join(&config.identifier)
    }

    /// Opens storage after taking its process lock and finishing any pending removal.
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
        // Unix allows both unlinking a locked file and moving a locked data directory.
        // This private sibling stays in place across deletion and recreation. Every
        // opener must own it from target verification through release of the lease.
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
        exclude_from_search_and_backups(&profile_root)?;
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

    /// Canonical account database location. The core owns its contents and schema.
    ///
    /// # Errors
    /// Returns an error if ownership was lost or the location is a link.
    pub fn account_path(&self) -> Result<PathBuf, HostError> {
        self.ensure_active()?;
        let path = self.root.join("account.sqlite");
        checked_metadata(&path)?;
        Ok(path)
    }

    /// Prepares a private workspace directory and returns its database location.
    ///
    /// # Errors
    /// Returns an error if ownership was lost, the id is invalid, or storage is unavailable.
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
    /// Returns non-retryable `ProfileLeaseLost` without changing any stored data.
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

    /// Durably records removal intent outside the profile before deleting any bytes.
    ///
    /// # Errors
    /// Returns an ownership or storage error. Interrupted deletion retains its marker.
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

fn has_deletion_marker(marker: &Path) -> Result<bool, HostError> {
    match checked_metadata(marker)? {
        Some(metadata) if !metadata.is_file() || metadata.len() != 0 => {
            Err(HostError::invalid_payload())
        }
        Some(_) => Ok(true),
        None => Ok(false),
    }
}

fn finish_deletion(
    root: &Path,
    marker: &Path,
    parent: &Path,
    deletion_target: Option<Handle>,
    verify_ownership: impl FnOnce() -> Result<(), HostError>,
) -> Result<(), HostError> {
    if !has_deletion_marker(marker)? {
        return Err(HostError::invalid_payload());
    }
    // An absent target permits only marker cleanup, even if a new directory now exists.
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

pub(crate) fn validate_path(path: &Path) -> Result<(), HostError> {
    if !path.is_absolute()
        || path
            .components()
            .any(|part| matches!(part, Component::ParentDir | Component::CurDir))
    {
        return Err(HostError::invalid_payload());
    }
    let mut current = PathBuf::new();
    for component in path.components() {
        current.push(component);
        checked_metadata(&current)?;
    }
    Ok(())
}

pub(crate) fn checked_metadata(path: &Path) -> Result<Option<fs::Metadata>, HostError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => {
            if metadata.file_type().is_symlink() || is_reparse_point(&metadata) {
                return Err(HostError::invalid_payload());
            }
            Ok(Some(metadata))
        }
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(storage_error(error)),
    }
}

#[cfg(windows)]
fn is_reparse_point(metadata: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    metadata.file_attributes() & 0x400 != 0
}
#[cfg(not(windows))]
const fn is_reparse_point(_: &fs::Metadata) -> bool {
    false
}

fn ensure_private_directory(path: &Path) -> Result<(), HostError> {
    validate_path(path)?;
    if checked_metadata(path)?.is_none() {
        if let Some(parent) = path.parent() {
            if !parent.exists() {
                ensure_private_directory(parent)?;
            }
        }
        #[cfg(unix)]
        let mut builder = fs::DirBuilder::new();
        #[cfg(windows)]
        let builder = fs::DirBuilder::new();
        #[cfg(unix)]
        {
            use std::os::unix::fs::DirBuilderExt;
            builder.mode(0o700);
        }
        match builder.create(path) {
            Ok(()) => {}
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
            Err(error) => return Err(storage_error(error)),
        }
    }
    let metadata = checked_metadata(path)?
        .ok_or_else(|| HostError::simple(HostErrorCode::StorageUnavailable, true))?;
    if !metadata.is_dir() {
        return Err(HostError::invalid_payload());
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::{MetadataExt, PermissionsExt};
        if metadata.uid() != rustix::process::geteuid().as_raw() {
            return Err(HostError::simple(HostErrorCode::StorageUnavailable, false));
        }
        #[cfg(target_os = "macos")]
        {
            use std::process::{Command, Stdio};
            if !Command::new("/bin/chmod")
                .arg("-N")
                .arg(path)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .map_err(storage_error)?
                .success()
            {
                return Err(HostError::simple(HostErrorCode::StorageUnavailable, false));
            }
        }
        fs::set_permissions(path, fs::Permissions::from_mode(0o700)).map_err(storage_error)?;
    }
    #[cfg(windows)]
    restrict_windows_directory(path)?;
    Ok(())
}

pub(crate) fn private_file(path: &Path, create_new: bool) -> Result<File, HostError> {
    validate_path(path)?;
    if let Some(metadata) = checked_metadata(path)? {
        if !metadata.is_file() {
            return Err(HostError::invalid_payload());
        }
    }
    #[cfg(unix)]
    {
        use rustix::fs::{Mode, OFlags, open};
        use std::os::unix::fs::PermissionsExt;
        let flags = OFlags::RDWR
            | OFlags::CREATE
            | OFlags::NOFOLLOW
            | OFlags::CLOEXEC
            | if create_new {
                OFlags::EXCL
            } else {
                OFlags::empty()
            };
        let file = File::from(
            open(path, flags, Mode::RUSR | Mode::WUSR)
                .map_err(io::Error::from)
                .map_err(storage_error)?,
        );
        file.set_permissions(fs::Permissions::from_mode(0o600))
            .map_err(storage_error)?;
        Ok(file)
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        fs::OpenOptions::new()
            .read(true)
            .write(true)
            .create(!create_new)
            .create_new(create_new)
            // Deny replacement of private files while a native owner holds the handle.
            .share_mode(0x1 | 0x2)
            .custom_flags(0x0020_0000)
            .open(path)
            .map_err(storage_error)
    }
}

pub(crate) fn sync_directory(path: &Path) -> Result<(), HostError> {
    #[cfg(unix)]
    {
        File::open(path)
            .and_then(|file| file.sync_all())
            .map_err(storage_error)?;
    }
    #[cfg(windows)]
    {
        let _ = path;
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn exclude_from_search_and_backups(root: &Path) -> Result<(), HostError> {
    let marker = private_file(&root.join(".metadata_never_index"), false)?;
    marker.sync_all().map_err(storage_error)?;
    // The Time Machine exclusion value is a binary plist containing one string.
    let value = b"bplist00_\x10\x11com.apple.backupd\x08\0\0\0\0\0\0\x01\x01\0\0\0\0\0\0\0\x01\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\x1c";
    xattr::set(
        root,
        "com.apple.metadata:com_apple_backup_excludeItem",
        value,
    )
    .map_err(storage_error)?;
    sync_directory(root)
}
#[cfg(not(target_os = "macos"))]
fn exclude_from_search_and_backups(_: &Path) -> Result<(), HostError> {
    Ok(())
}

#[cfg(windows)]
fn restrict_windows_directory(path: &Path) -> Result<(), HostError> {
    use std::io::Write;
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};
    // A fixed script receives the path as data and creates a protected DACL
    // containing only the current account. No localized account-name parsing.
    let script = r#"try {
$ErrorActionPreference = 'Stop'
$p = $env:AVANDAR_PRIVATE_DIRECTORY
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$acl = New-Object System.Security.AccessControl.DirectorySecurity
$acl.SetOwner($sid)
$acl.SetAccessRuleProtection($true, $false)
$rule = New-Object System.Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
$acl.AddAccessRule($rule)
Set-Acl -LiteralPath $p -AclObject $acl
[System.IO.File]::SetAttributes($p, ([System.IO.File]::GetAttributes($p) -bor [System.IO.FileAttributes]::NotContentIndexed))
exit 0
} catch { exit 1 }
"#;
    let mut child = Command::new("powershell.exe")
        .creation_flags(0x0800_0000)
        .args(["-NoProfile", "-NonInteractive", "-Command", "-"])
        .env("AVANDAR_PRIVATE_DIRECTORY", path)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(storage_error)?;
    child
        .stdin
        .take()
        .ok_or_else(HostError::internal)?
        .write_all(script.as_bytes())
        .map_err(storage_error)?;
    if child.wait().map_err(storage_error)?.success() {
        Ok(())
    } else {
        Err(HostError::simple(HostErrorCode::StorageUnavailable, false))
    }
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
